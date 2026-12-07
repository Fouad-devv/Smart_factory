package ma.ensa.coldchain.core.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import ma.ensa.coldchain.core.model.ColdUnit;
import ma.ensa.coldchain.core.model.Reading;
import ma.ensa.coldchain.core.model.ReadingId;
import ma.ensa.coldchain.core.model.Sensor;
import ma.ensa.coldchain.core.repository.ColdUnitRepository;
import ma.ensa.coldchain.core.repository.ReadingRepository;
import ma.ensa.coldchain.core.repository.SensorRepository;
import ma.ensa.coldchain.core.websocket.StompEventPublisher;
import org.springframework.integration.mqtt.support.MqttHeaders;
import org.springframework.messaging.Message;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Slf4j
@Service
@RequiredArgsConstructor
public class TelemetryIngestionService {

    private final SensorRepository sensorRepository;
    private final ColdUnitRepository coldUnitRepository;
    private final ReadingRepository readingRepository;
    private final ShipmentMonitor shipments;
    private final AlertRuleService alertRuleService;
    private final StompEventPublisher stompEventPublisher;
    private final ObjectMapper objectMapper;

    @Transactional
    public void handle(Message<?> message) {
        String topic = (String) message.getHeaders().get(MqttHeaders.RECEIVED_TOPIC);
        String payload = message.getPayload().toString();

        log.debug("MQTT message received on topic={}", topic);

        try {
            // Topic format: coldchain/{site}/{unitCode}/telemetry
            if (topic == null || !topic.endsWith("/telemetry")) {
                log.debug("Ignoring non-telemetry topic: {}", topic);
                return;
            }

            String[] parts = topic.split("/");
            if (parts.length < 4) {
                log.warn("Unexpected topic format: {}", topic);
                return;
            }
            String unitCode = parts[2];

            // Parse JSON payload
            JsonNode json = objectMapper.readTree(payload);

            String sensorCode = json.path("sensor_id").asText();
            if (sensorCode.isBlank() || !json.path("temperature").isNumber()) {
                log.warn("Missing sensor or temperature on {}", topic);
                return;
            }
            double temperature = json.path("temperature").asDouble();
            double humidity = json.path("humidity").asDouble(0.0);

            Instant ts;
            JsonNode tsNode = json.path("timestamp");
            if (!tsNode.isMissingNode() && !tsNode.isNull()) {
                ts = Instant.parse(tsNode.asText());
            } else {
                ts = Instant.now();
            }

            // Find or create sensor
            Sensor sensor = sensorRepository.findBySensorCode(sensorCode)
                    .orElseGet(() -> {
                        // Find the cold unit to link the sensor
                        ColdUnit unit = coldUnitRepository.findByUnitCode(unitCode).orElse(null);
                        Sensor newSensor = Sensor.builder()
                                .sensorCode(sensorCode)
                                .sensorType("TEMPERATURE_HUMIDITY")
                                .unit(unit)
                                .build();
                        return sensorRepository.save(newSensor);
                    });

            // Find cold unit
            ColdUnit unit = coldUnitRepository.findByUnitCode(unitCode).orElse(null);
            if (unit == null) {
                log.warn("No ColdUnit found for unitCode={}; reading will still be persisted", unitCode);
            }

            // Persist reading
            ReadingId readingId = new ReadingId(sensor.getId(), ts);
            Reading reading = Reading.builder()
                    .id(readingId)
                    .temperature(temperature)
                    .humidity(humidity)
                    .build();
            if (readingRepository.existsById(readingId)) return;
            readingRepository.saveAndFlush(reading);
            log.debug("Persisted reading sensorId={} ts={} temp={} hum={}", sensor.getId(), ts, temperature, humidity);

            // Push reading via WebSocket
            if (unit != null) {
                stompEventPublisher.publishReading(unit.getId(), reading);
                // Evaluate alert rules
                if (!shipments.evaluate(unit, reading, json.path("compressor_fault").asBoolean(false))) {
                    alertRuleService.evaluate(unit, reading);
                }
            }

        } catch (com.fasterxml.jackson.core.JsonProcessingException | java.time.format.DateTimeParseException e) {
            log.error("Failed to process MQTT message on topic={}: {}", topic, e.getMessage(), e);
        }
    }
}
