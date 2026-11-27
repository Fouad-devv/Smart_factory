package ma.ensa.coldchain.core.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import ma.ensa.coldchain.core.model.Alert;
import ma.ensa.coldchain.core.model.Reading;
import ma.ensa.coldchain.core.model.Sensor;
import ma.ensa.coldchain.core.repository.AlertRepository;
import ma.ensa.coldchain.core.repository.ReadingRepository;
import ma.ensa.coldchain.core.repository.SensorRepository;
import ma.ensa.coldchain.core.websocket.StompEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class SensorWatchdogService {

    private final SensorRepository sensorRepository;
    private final ReadingRepository readingRepository;
    private final AlertRepository alertRepository;
    private final StompEventPublisher stompEventPublisher;

    /**
     * Every 5 minutes, check if any sensor hasn't sent data in the last 10 minutes.
     * If so, create a SENSOR_OFFLINE alert.
     */
    @Scheduled(fixedDelay = 300_000)
    public void checkSensorHealth() {
        List<Sensor> sensors = sensorRepository.findAll();
        Instant threshold = Instant.now().minus(10, ChronoUnit.MINUTES);

        for (Sensor sensor : sensors) {
            try {
                List<Reading> recent = readingRepository.findLatestBySensorId(
                        sensor.getId(), PageRequest.of(0, 1)).getContent();

                boolean offline = recent.isEmpty() || recent.get(0).getId().getTs().isBefore(threshold);

                if (offline && sensor.getUnit() != null) {
                    Long unitId = sensor.getUnit().getId();
                    log.warn("Sensor {} appears offline (no recent readings). unitId={}", sensor.getSensorCode(), unitId);

                    Alert alert = Alert.builder()
                            .unitId(unitId)
                            .alertType("SENSOR_OFFLINE")
                            .severity("HIGH")
                            .message("Sensor " + sensor.getSensorCode() + " has not reported in 10+ minutes")
                            .ts(Instant.now())
                            .acknowledged(false)
                            .build();
                    alertRepository.save(alert);
                    stompEventPublisher.publishAlert(alert);
                    stompEventPublisher.publishUnitStatus(unitId, "sensor_offline");
                }
            } catch (Exception e) {
                log.error("Error checking sensor health for sensorId={}: {}", sensor.getId(), e.getMessage(), e);
            }
        }
    }
}
