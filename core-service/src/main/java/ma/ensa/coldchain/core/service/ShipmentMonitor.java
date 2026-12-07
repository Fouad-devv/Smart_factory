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

@Service
@RequiredArgsConstructor
public class ShipmentMonitor {
    private final JdbcTemplate db;
    private final ObjectMapper mapper;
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
            WHERE jsonb_exists(CAST(? AS jsonb),u.unit_code)
               OR EXISTS(SELECT 1 FROM shipment_monitor m WHERE m.unit_id=u.id)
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

    public boolean evaluate(ColdUnit unit, Reading reading, boolean fault) {
        long id = unit.getId();
        var rows = db.queryForList("""
            SELECT *, coalesce(exposure_cargo,cargo)::text AS manifest FROM shipment_monitor
            WHERE unit_id=? FOR UPDATE
            """, id);
        if (rows.isEmpty()) return false;
        var row = rows.get(0);
        var cargo = parse((String) row.get("manifest"));
        if (cargo.size() != 1) return false;
        var lot = cargo.get(0);
        double temp = reading.getTemperature();
        Instant now = reading.getId().getTs();
        Timestamp last = (Timestamp) row.get("last_ts");
        if (last != null && !now.isAfter(last.toInstant())) return true;
        Timestamp time = Timestamp.from(now);
        db.update("UPDATE shipment_monitor SET last_ts=? WHERE unit_id=?", time, id);
        Timestamp since = (Timestamp) row.get("outside_since");
        Long excursionId = (Long) row.get("excursion_id");
        if (temp < lot.path("min_temp").asDouble() || temp > lot.path("max_temp").asDouble()) {
            if (since == null) since = time;
            double peak = row.get("peak") == null ? temp : Math.max(temp, (double) row.get("peak"));
            double trough = row.get("trough") == null ? temp : Math.min(temp, (double) row.get("trough"));
            db.update("""
                UPDATE shipment_monitor SET exposure_cargo=coalesce(exposure_cargo,cargo),
                outside_since=?,peak=?,trough=?,compressor_fault=compressor_fault OR ? WHERE unit_id=?
                """, since, peak, trough, fault, id);
            if (excursionId == null && Duration.between(since.toInstant(), now).toMinutes() >= lot.get("tolerance").asInt()) {
                Excursion exc = excursions.save(Excursion.builder().unitId(id).status("open")
                        .startTs(since.toInstant()).maxTemp(peak).minTemp(trough).build());
                excursionId = exc.getId();
                db.update("UPDATE shipment_monitor SET excursion_id=? WHERE unit_id=?", excursionId, id);
                alert(unit, "TEMPERATURE_EXCURSION", "Shipment outside product limits", now, excursionId);
            }
            if (excursionId != null) {
                db.update("UPDATE excursion SET max_temp=?, min_temp=? WHERE id=?", peak, trough, excursionId);
            }
            status(unit, excursionId == null ? "AT_RISK" : "EXCURSION");
        } else {
            if (excursionId != null) {
                db.update("UPDATE excursion SET status='closed',end_ts=?,duration_min=? WHERE id=?",
                        time, Duration.between(since.toInstant(), now).toMinutes(), excursionId);
                // Capture the affected stock and exposure curve in the same transaction as closure.
                db.update("""
                    INSERT INTO pending_odoo_action(action_type,status,payload)
                    SELECT 'SHIPMENT_EXPOSURE','PENDING',jsonb_build_object(
                        'excursion_id',e.id,'unit_code',u.unit_code,'cargo',m.exposure_cargo,
                        'start',to_char(e.start_ts AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS'),
                        'end',to_char(e.end_ts AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS'),
                        'max_temp',e.max_temp,'compressor_fault',m.compressor_fault,
                        'history',(SELECT jsonb_agg(jsonb_build_object('ts',ts,'temperature',temperature,
                            'duration_minutes',extract(epoch FROM (next_ts-ts))/60) ORDER BY ts)
                            FROM (SELECT ts,temperature,lead(ts,1,e.end_ts) OVER (ORDER BY ts) next_ts
                                  FROM reading WHERE sensor_id=? AND ts BETWEEN e.start_ts AND e.end_ts) samples
                            WHERE next_ts>ts))
                    FROM excursion e JOIN cold_unit u ON u.id=e.unit_id
                    JOIN shipment_monitor m ON m.unit_id=u.id WHERE e.id=?
                    """, reading.getId().getSensorId(), excursionId);
            }
            if (since != null) {
                db.update("""
                    UPDATE shipment_monitor SET exposure_cargo=NULL,outside_since=NULL,peak=NULL,trough=NULL,
                    compressor_fault=false,excursion_id=NULL,predictive_alert=false WHERE unit_id=?
                    """, id);
            }
            status(unit, "ok");
        }
        return true;
    }

    @Transactional
    public void warn(ColdUnit unit, Instant sample, String eta) {
        int changed = db.update("""
            UPDATE shipment_monitor SET predictive_alert=true WHERE unit_id=? AND NOT predictive_alert
            AND outside_since IS NULL AND last_ts>=? AND jsonb_array_length(cargo)=1
            """, unit.getId(), Timestamp.from(sample));
        if (changed == 1) alert(unit, "PREDICTIVE", "Predicted threshold crossing at " + eta, sample, null);
    }

    private void status(ColdUnit unit, String status) {
        if (status.equals(unit.getStatus())) return;
        unit.setStatus(status);
        units.save(unit);
        publisher.publishUnitStatus(unit.getId(), status);
    }

    private void alert(ColdUnit unit, String type, String message, Instant time, Long excursionId) {
        Alert alert = alerts.save(Alert.builder().unitId(unit.getId()).unitCode(unit.getUnitCode())
                .alertType(type).severity("HIGH").message(unit.getUnitCode() + ": " + message)
                .ts(time).excursionId(excursionId).acknowledged(false).build());
        db.update("""
            INSERT INTO alert_delivery(alert_id,token_id)
            SELECT ?,id FROM push_token WHERE quality_manager OR ?=ANY(assigned_units)
            ON CONFLICT DO NOTHING
            """, alert.getId(), unit.getUnitCode());
        publisher.publishAlert(alert);
    }
}

