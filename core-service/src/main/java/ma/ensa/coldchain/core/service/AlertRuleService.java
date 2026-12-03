package ma.ensa.coldchain.core.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import ma.ensa.coldchain.core.model.Alert;
import ma.ensa.coldchain.core.model.ColdUnit;
import ma.ensa.coldchain.core.model.Excursion;
import ma.ensa.coldchain.core.model.Reading;
import ma.ensa.coldchain.core.repository.AlertRepository;
import ma.ensa.coldchain.core.repository.ColdUnitRepository;
import ma.ensa.coldchain.core.repository.ExcursionRepository;
import ma.ensa.coldchain.core.websocket.StompEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class AlertRuleService {

    private final AlertRepository alertRepo;
    private final ExcursionRepository excursionRepo;
    private final ColdUnitRepository unitRepo;
    private final StompEventPublisher stompPublisher;
    private final ReferenceCacheService referenceCacheService;

    @Transactional
    public void evaluate(ColdUnit unit, Reading reading) {
        double temp = reading.getTemperature();

        double tMin;
        double tMax;

        // Try to get thresholds from cache; fall back to unit target temp +/- 2
        Double targetTemp = unit.getTargetTemp();
        if (targetTemp == null) {
            targetTemp = 4.0; // generic cold chain default
        }

        tMin = targetTemp - 2.0;
        tMax = targetTemp + 2.0;

        // Optionally override with product-level threshold from Odoo cache
        // (unit does not carry a product_id directly, but we can search if needed)
        // For now we use the unit's target_temp-based bounds as the primary rule.

        boolean excursion = temp < tMin || temp > tMax;
        boolean atRisk    = !excursion && (temp < tMin + 1.0 || temp > tMax - 1.0);
        String newStatus  = excursion ? "EXCURSION" : atRisk ? "AT_RISK" : "ok";
        log.debug("AlertRuleService.evaluate unit={} temp={} range=[{},{}] excursion={} status={}",
                unit.getUnitCode(), temp, tMin, tMax, excursion, newStatus);

        if (!newStatus.equals(unit.getStatus())) {
            unit.setStatus(newStatus);
            unitRepo.save(unit);
            stompPublisher.publishUnitStatus(unit.getId(), newStatus);
        }

        if (excursion) {
            Optional<Excursion> open = excursionRepo
                    .findFirstByUnitIdAndStatusOrderByStartTsDesc(unit.getId(), "open");

            if (open.isEmpty()) {
                // Start a new excursion
                Excursion exc = Excursion.builder()
                        .unitId(unit.getId())
                        .startTs(reading.getId().getTs())
                        .minTemp(temp)
                        .maxTemp(temp)
                        .status("open")
                        .build();
                excursionRepo.save(exc);

                // Determine severity: > 3°C beyond boundary → HIGH, else MEDIUM
                double boundary = temp < tMin ? tMin : tMax;
                String severity = Math.abs(temp - boundary) > 3.0 ? "HIGH" : "MEDIUM";

                Alert alert = Alert.builder()
                        .unitId(unit.getId())
                        .unitCode(unit.getUnitCode())
                        .alertType("TEMPERATURE_EXCURSION")
                        .severity(severity)
                        .message("Temperature excursion: " + temp + "°C on unit " + unit.getUnitCode())
                        .ts(reading.getId().getTs())
                        .acknowledged(false)
                        .build();
                alertRepo.save(alert);
                stompPublisher.publishAlert(alert);

                log.warn("New excursion opened for unit {} at temp={} severity={}", unit.getUnitCode(), temp, severity);
            } else {
                // Update min/max of existing open excursion
                Excursion exc = open.get();
                exc.setMinTemp(Math.min(exc.getMinTemp(), temp));
                exc.setMaxTemp(Math.max(exc.getMaxTemp(), temp));
                excursionRepo.save(exc);
            }
        } else {
            // Temperature back in range — close any open excursion
            excursionRepo
                    .findFirstByUnitIdAndStatusOrderByStartTsDesc(unit.getId(), "open")
                    .ifPresent(exc -> {
                        exc.setStatus("closed");
                        exc.setEndTs(reading.getId().getTs());
                        long mins = Duration.between(exc.getStartTs(), exc.getEndTs()).toMinutes();
                        exc.setDurationMin((int) mins);
                        excursionRepo.save(exc);
                        log.info("Excursion closed for unit {} duration={}min", unit.getUnitCode(), mins);
                    });
        }
    }
}
