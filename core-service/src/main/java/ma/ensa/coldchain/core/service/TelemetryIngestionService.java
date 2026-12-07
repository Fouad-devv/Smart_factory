package ma.ensa.coldchain.core.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import ma.ensa.coldchain.core.model.*;
import ma.ensa.coldchain.core.repository.*;
import ma.ensa.coldchain.core.websocket.StompEventPublisher;
import org.springframework.integration.mqtt.support.MqttHeaders;
import org.springframework.messaging.Message;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.format.DateTimeParseException;

@Slf4j
@Service
@RequiredArgsConstructor
public class TelemetryIngestionService {
    private final SensorRepository sensors;
    private final ColdUnitRepository units;
    private final ReadingRepository readings;
    private final ShipmentMonitor monitor;
    private final StompEventPublisher publisher;
    private final ObjectMapper mapper;

    @Transactional
    public void handle(Message<?> message) {
        String topic = (String) message.getHeaders().get(MqttHeaders.RECEIVED_TOPIC);
        if (topic == null) return;
        String[] parts = topic.split("/");
        if (parts.length != 4 || !parts[0].equals("coldchain") || !parts[3].equals("telemetry")) return;
        try {
            JsonNode frame = mapper.readTree(message.getPayload().toString());
            String code = frame.path("sensor_id").asText();
            if (code.isBlank() || code.length() > 50) return;
            Instant receipt = Instant.now();
            Instant time = frame.hasNonNull("timestamp") ? Instant.parse(frame.get("timestamp").asText()) : receipt;
            // Match PostgreSQL timestamp precision for retransmissions.
            time = time.truncatedTo(java.time.temporal.ChronoUnit.MICROS);
            ColdUnit unit = units.lockByCode(parts[2]).orElse(null);
            if (unit == null) return;
            Sensor sensor = sensors.findBySensorCode(code).orElseGet(() -> sensors.save(
                    Sensor.builder().sensorCode(code).sensorType("TEMPERATURE_HUMIDITY").unit(unit).build()));
            if (sensor.getUnit() == null || !unit.getId().equals(sensor.getUnit().getId())) return;
            String before = sensor.getHealth();
            double raw = frame.path("temperature").isNumber() ? frame.get("temperature").asDouble() : Double.NaN;
            double humidity = !frame.has("humidity") ? 0 : frame.path("humidity").asDouble(Double.NaN);
            var result = SensorReliability.observe(sensor, time, receipt, raw, humidity,
                    frame.path("sensor_fault").asBoolean(false));
            if (result == SensorReliability.Result.DUPLICATE_OR_LATE || result == SensorReliability.Result.SUSPECT) return;
            if (result == SensorReliability.Result.FAULT && !before.equals("FAULTY")) {
                monitor.sensorAlert(unit, sensor, "SENSOR_FAULT", time);
            }
            if (result == SensorReliability.Result.ACCEPT) {
                Reading reading = readings.save(Reading.builder().id(new ReadingId(sensor.getId(), time))
                        .temperature(sensor.getLastTemp()).humidity(sensor.getLastHumidity()).build());
                publisher.publishReading(unit.getId(), reading);
            }
            ShipmentMonitor.EquipmentState equipment = null;
            if (frame.path("compressor_on").isBoolean() && frame.path("door_open").isBoolean()) {
                equipment = new ShipmentMonitor.EquipmentState(frame.get("compressor_on").asBoolean(),
                        frame.get("door_open").asBoolean(),
                        frame.path("ambient_temp").isNumber() ? frame.get("ambient_temp").asDouble() : null);
            }
            monitor.evaluate(unit, result == SensorReliability.Result.ACCEPT ? sensor : null, time, receipt,
                    frame.path("compressor_fault").asBoolean(false), equipment);
        } catch (JsonProcessingException | DateTimeParseException e) {
            log.warn("Invalid telemetry on {}: {}", topic, e.getMessage());
        }
    }
}
