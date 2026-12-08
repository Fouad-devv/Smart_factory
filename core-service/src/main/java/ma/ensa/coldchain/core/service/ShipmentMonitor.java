package ma.ensa.coldchain.core.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.model.*;
import ma.ensa.coldchain.core.repository.*;
import ma.ensa.coldchain.core.websocket.StompEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Comparator;

@Service
@RequiredArgsConstructor
public class ShipmentMonitor {
    private final JdbcTemplate db;
    private final ObjectMapper mapper;
    private final SensorRepository sensors;
    private final AlertRepository alerts;
    private final ExcursionRepository excursions;
    private final ColdUnitRepository units;
    private final StompEventPublisher publisher;

    @Transactional
    public void refresh(JsonNode manifest) {
        if (!manifest.isObject()) throw new IllegalArgumentException("Expected a shipment manifest");
        // Keep the last successful manifest during an ERP outage. In-flight exposures
        // retain their own snapshot even if stock moves before telemetry recovers.
        db.update("""
            INSERT INTO shipment_monitor(unit_id,cargo)
            SELECT u.id,coalesce(CAST(? AS jsonb)->u.unit_code,'[]'::jsonb) FROM cold_unit u
            WHERE u.deleted_at IS NULL AND (jsonb_exists(CAST(? AS jsonb),u.unit_code)
               OR EXISTS(SELECT 1 FROM shipment_monitor m WHERE m.unit_id=u.id))
            ON CONFLICT(unit_id) DO UPDATE SET cargo=excluded.cargo
            """, manifest.toString(), manifest.toString());
    }

    private JsonNode parse(String value) {
        try { return mapper.readTree(value); }
        catch (Exception e) { throw new IllegalStateException("Invalid persisted cargo", e); }
    }

    public JsonNode cargo(long unitId) {
        var values = db.queryForList("SELECT coalesce(exposure_cargo,cargo)::text FROM shipment_monitor WHERE unit_id=?",
                String.class, unitId);
        return values.isEmpty() ? mapper.createArrayNode() : parse(values.get(0));
    }

    public record EquipmentState(boolean running, boolean doorOpen, Double ambientTemp) {}

    public void evaluate(ColdUnit unit, Sensor sample, Instant eventTime, Instant receipt, boolean compressorFault,
                         EquipmentState equipment) {
        long id = unit.getId();
        db.update("INSERT INTO shipment_monitor(unit_id) VALUES (?) ON CONFLICT DO NOTHING", id);
        var row = db.queryForMap("""
            SELECT *,coalesce(exposure_cargo,cargo)::text AS manifest
            FROM shipment_monitor WHERE unit_id=? FOR UPDATE
            """, id);
        JsonNode cargo = parse((String) row.get("manifest"));
        var last = (Timestamp) row.get("last_ts");
        Instant now = last != null && last.toInstant().isAfter(eventTime) ? last.toInstant() : eventTime;
        Timestamp time = Timestamp.from(now);
        db.update("UPDATE shipment_monitor SET last_ts=? WHERE unit_id=?", time, id);

        double target = unit.getTargetTemp() == null ? 4 : unit.getTargetTemp();
        double low = unit.getProfileMin() == null ? target - 2 : unit.getProfileMin();
        double high = unit.getProfileMax() == null ? target + 2 : unit.getProfileMax();
        int tolerance = unit.getToleranceMinutes();
        if (!cargo.isEmpty()) {
            var range = CargoRange.of(cargo);
            low = range.low();
            high = range.high();
        }

        var probes = sensors.findByUnit_Id(id);
        for (Sensor probe : probes) {
            boolean silent = !probe.getReceivedAt().plus(SensorReliability.SILENCE).isAfter(receipt)
                    || (probe.getLastEvent() != null && !probe.getLastEvent().plus(SensorReliability.SILENCE).isAfter(now));
            if (silent && !"OFFLINE".equals(probe.getHealth())) {
                SensorReliability.invalidate(probe, "OFFLINE");
                sensorAlert(unit, probe, "SENSOR_OFFLINE", now);
            }
        }
        if (sample != null && "VALID".equals(sample.getHealth())) trackBreach(sample, low, high);
        List<Sensor> valid = probes.stream().filter(p -> "VALID".equals(p.getHealth())
                && p.getAcceptedAt().plus(SensorReliability.SILENCE).isAfter(now)).toList();
        if (valid.isEmpty()) {
            status(unit, "OFFLINE");
            return; // Absence of evidence cannot close an active excursion.
        }

        double mean = valid.stream().mapToDouble(Sensor::getLastTemp).average().orElseThrow();
        double humidity = valid.stream().mapToDouble(Sensor::getLastHumidity).average().orElseThrow();
        if (sample == null || !now.equals(eventTime)) equipment = null;
        db.update("""
            INSERT INTO unit_sample(unit_id,ts,temperature,humidity,valid_sensors,compressor_on,door_open,ambient_temp)
            VALUES(?,?,?,?,?,?,?,?)
            ON CONFLICT(unit_id,ts) DO UPDATE SET temperature=excluded.temperature,
            humidity=excluded.humidity,valid_sensors=excluded.valid_sensors,
            compressor_on=coalesce(excluded.compressor_on,unit_sample.compressor_on),
            door_open=coalesce(excluded.door_open,unit_sample.door_open),
            ambient_temp=coalesce(excluded.ambient_temp,unit_sample.ambient_temp)
            """, id, time, mean, humidity, valid.size(), equipment == null ? null : equipment.running(),
                equipment == null ? null : equipment.doorOpen(), equipment == null ? null : equipment.ambientTemp());

        Long active = (Long) row.get("excursion_id");
        var outside = valid.stream().filter(p -> p.getOutsideSince() != null).toList();
        if (outside.isEmpty()) {
            if (active != null) close(id, active, time);
            if (row.get("outside_since") != null || active != null) {
                db.update("""
                    UPDATE shipment_monitor SET exposure_cargo=NULL,outside_since=NULL,peak=NULL,trough=NULL,
                    compressor_fault=false,excursion_id=NULL,predictive_alert=false WHERE unit_id=?
                    """, id);
            }
            status(unit, mean < low + 1 || mean > high - 1 ? "AT_RISK" : "ok");
            return;
        }

        Instant since = outside.stream().map(Sensor::getOutsideSince).min(Comparator.naturalOrder()).orElseThrow();
        double peak = outside.stream().mapToDouble(Sensor::getOutsideMax).max().orElseThrow();
        double trough = outside.stream().mapToDouble(Sensor::getOutsideMin).min().orElseThrow();
        db.update("""
            UPDATE shipment_monitor SET exposure_cargo=coalesce(exposure_cargo,cargo), outside_since=?,
            peak=?,trough=?,compressor_fault=compressor_fault OR ? WHERE unit_id=?
            """, Timestamp.from(since), peak, trough, compressorFault && sample != null, id);

        // Qualify using this probe's accepted timestamp, never a peer's clock or another lot's timer.
        var qualified = sample != null && valid.contains(sample) && sample.getOutsideSince() != null
                ? qualifiedLots(sample, cargo, tolerance) : List.<Qualification>of();
        var first = qualified.stream().map(Qualification::since).min(Comparator.naturalOrder());
        if (active == null && first.isPresent()) {
            var exc = excursions.save(Excursion.builder().unitId(id).status("open").startTs(first.get())
                    .maxTemp(peak).minTemp(trough).build());
            active = exc.getId();
            db.update("UPDATE shipment_monitor SET excursion_id=? WHERE unit_id=?", active, id);
            alert(unit, "TEMPERATURE_EXCURSION", "Temperature outside limits on " + sample.getSensorCode(),
                    now, active, sample.getId());
        }
        if (active != null) {
            for (var lot : qualified) {
                if (lot.id() != null) db.update("""
                    INSERT INTO excursion_lot(excursion_id,lot_id) VALUES(?,?) ON CONFLICT DO NOTHING
                    """, active, lot.id());
            }
            db.update("""
                UPDATE excursion SET max_temp=greatest(max_temp,?),min_temp=least(min_temp,?),
                start_ts=least(start_ts,?) WHERE id=?
                """, peak, trough, first.map(Timestamp::from).orElse(null), active);
        }
        status(unit, active == null ? "AT_RISK" : "EXCURSION");
    }

    private record Qualification(Long id, Instant since) {}

    private List<Qualification> qualifiedLots(Sensor sensor, JsonNode cargo, int defaultTolerance) {
        Instant time = sensor.getAcceptedAt();
        if (cargo.isEmpty()) {
            Instant start = sensor.getOutsideSince();
            return time.isBefore(start.plus(Duration.ofMinutes(defaultTolerance)))
                    ? List.of() : List.of(new Qualification(null, start));
        }
        var qualified = new java.util.ArrayList<Qualification>();
        for (var item : cargo) {
            String key = item.get("lot_id").asText();
            double temp = sensor.getLastTemp();
            if (temp >= item.get("min_temp").asDouble() && temp <= item.get("max_temp").asDouble()) {
                sensor.getLotBreachStarts().remove(key);
                continue;
            }
            // The single-lot timer also preserves episodes started before the V8 migration.
            Instant since = cargo.size() == 1 ? sensor.getOutsideSince() : Instant.parse(
                    sensor.getLotBreachStarts().computeIfAbsent(key, ignored -> time.toString()));
            if (!time.isBefore(since.plus(Duration.ofMinutes(item.get("tolerance").asInt())))) {
                qualified.add(new Qualification(item.get("lot_id").asLong(), since));
            }
        }
        return qualified;
    }

    private void trackBreach(Sensor probe, double low, double high) {
        double temp = probe.getLastTemp();
        if (temp >= low && temp <= high) {
            probe.clearBreach();
        } else if (probe.getOutsideSince() == null) {
            probe.setOutsideSince(probe.getAcceptedAt());
            probe.setOutsideMin(temp);
            probe.setOutsideMax(temp);
        } else {
            probe.setOutsideMin(Math.min(probe.getOutsideMin(), temp));
            probe.setOutsideMax(Math.max(probe.getOutsideMax(), temp));
        }
    }

    private void close(long unitId, long excursionId, Timestamp end) {
        db.update("""
            UPDATE excursion SET status='closed',end_ts=?,duration_min=floor(extract(epoch FROM
            (CAST(? AS timestamptz)-start_ts))/60)::int WHERE id=?
            """, end, end, excursionId);
        db.update("""
            INSERT INTO pending_odoo_action(action_type,status,payload)
            SELECT 'SHIPMENT_EXPOSURE','PENDING',jsonb_build_object(
                'excursion_id',e.id,'unit_code',u.unit_code,'cargo',affected.cargo,
                'start',to_char(e.start_ts AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS'),
                'end',to_char(e.end_ts AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS'),
                'max_temp',e.max_temp,'compressor_fault',m.compressor_fault,
                'history',(SELECT jsonb_agg(jsonb_build_object('ts',ts,'temperature',temperature,
                    'duration_minutes',extract(epoch FROM (next_ts-ts))/60) ORDER BY ts)
                    FROM (SELECT ts,temperature,lead(ts,1,e.end_ts) OVER (ORDER BY ts) next_ts
                          FROM unit_sample WHERE unit_id=? AND ts BETWEEN e.start_ts AND e.end_ts) samples
                    WHERE next_ts>ts))
            FROM excursion e JOIN cold_unit u ON u.id=e.unit_id
            JOIN shipment_monitor m ON m.unit_id=u.id
            CROSS JOIN LATERAL (
                SELECT jsonb_agg(item) AS cargo FROM jsonb_array_elements(m.exposure_cargo) item
                JOIN excursion_lot l ON l.excursion_id=e.id AND l.lot_id=(item->>'lot_id')::bigint
            ) affected WHERE e.id=? AND affected.cargo IS NOT NULL
            """, unitId, excursionId);
    }

    public void sensorAlert(ColdUnit unit, Sensor sensor, String type, Instant time) {
        alert(unit, type, sensor.getSensorCode() + " is " + sensor.getHealth(), time, null, sensor.getId());
    }

    @Transactional
    public void warn(ColdUnit unit, Instant sample, String eta) {
        int changed = db.update("""
            UPDATE shipment_monitor SET predictive_alert=true WHERE unit_id=? AND NOT predictive_alert
            AND outside_since IS NULL AND last_ts>=? AND jsonb_array_length(cargo)>0
            """, unit.getId(), Timestamp.from(sample));
        if (changed == 1) alert(unit, "PREDICTIVE", "Predicted threshold crossing at " + eta, sample, null, null);
    }

    @Transactional
    public void assessCompressor(ColdUnit unit, Instant sample, boolean degraded, double temp) {
        if (units.findLockedById(unit.getId()).isEmpty()) return;
        // The timestamp guard handles repeated or delayed AI responses. An unknown assessment
        // never changes the latch. Only a window of effective cooling can rearm it.
        var rows = db.queryForList("""
            SELECT compressor_alert_active FROM shipment_monitor WHERE unit_id=?
            AND (compressor_assessed_at IS NULL OR compressor_assessed_at<?) FOR UPDATE
            """, Boolean.class, unit.getId(), Timestamp.from(sample));
        if (rows.isEmpty()) return;
        db.update("UPDATE shipment_monitor SET compressor_assessed_at=?, compressor_alert_active=? WHERE unit_id=?",
                Timestamp.from(sample), degraded, unit.getId());
        if (!degraded || rows.getFirst()) return;
        long alertId = alert(unit, "ANOMALY", "Compressor degradation detected at " + temp + " °C",
                sample, null, null);
        db.update("""
            INSERT INTO pending_odoo_action(action_type,status,payload)
            VALUES('PREVENTIVE_MAINTENANCE','PENDING',jsonb_build_object('alert_id',?::bigint,'unit_code',?::text))
            """, alertId, unit.getUnitCode());
    }

    private void status(ColdUnit unit, String status) {
        if (status.equals(unit.getStatus())) return;
        unit.setStatus(status);
        units.save(unit);
        publisher.publishUnitStatus(unit.getId(), status);
    }

    private long alert(ColdUnit unit, String type, String message, Instant time, Long excursionId, Long sensorId) {
        Alert alert = alerts.save(Alert.builder().unitId(unit.getId()).unitCode(unit.getUnitCode())
                .alertType(type).severity("HIGH").message(unit.getUnitCode() + ": " + message)
                .ts(time).sensorId(sensorId).excursionId(excursionId).acknowledged(false).build());
        db.update("""
            INSERT INTO alert_delivery(alert_id,token_id)
            SELECT ?,id FROM push_token WHERE quality_manager OR ?=ANY(assigned_units)
            ON CONFLICT DO NOTHING
            """, alert.getId(), unit.getUnitCode());
        publisher.publishAlert(alert);
        return alert.getId();
    }
}

