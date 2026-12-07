package ma.ensa.coldchain.core.service;

import lombok.extern.slf4j.Slf4j;
import ma.ensa.coldchain.core.model.ColdUnit;
import ma.ensa.coldchain.core.model.Prediction;
import ma.ensa.coldchain.core.model.Reading;
import ma.ensa.coldchain.core.model.Sensor;
import ma.ensa.coldchain.core.repository.ColdUnitRepository;
import ma.ensa.coldchain.core.repository.PredictionRepository;
import ma.ensa.coldchain.core.repository.ReadingRepository;
import ma.ensa.coldchain.core.repository.SensorRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
public class AiClientService {

    private final ShipmentMonitor shipments;
    private final RestTemplate restTemplate;
    private final String aiBaseUrl;
    private final ColdUnitRepository unitRepo;
    private final SensorRepository sensorRepo;
    private final ReadingRepository readingRepo;
    private final PredictionRepository predictionRepo;

    public AiClientService(
            ShipmentMonitor shipments, RestTemplate restTemplate,
            @Value("${ai.base-url}") String aiBaseUrl,
            ColdUnitRepository unitRepo,
            SensorRepository sensorRepo,
            ReadingRepository readingRepo,
            PredictionRepository predictionRepo) {
        this.shipments = shipments;
        this.restTemplate = restTemplate;
        this.aiBaseUrl = aiBaseUrl;
        this.unitRepo = unitRepo;
        this.sensorRepo = sensorRepo;
        this.readingRepo = readingRepo;
        this.predictionRepo = predictionRepo;
    }

    @Scheduled(fixedDelayString = "${forecast.interval-ms:60000}")
    public void runPredictions() {
        List<ColdUnit> units = unitRepo.findAll();
        for (ColdUnit unit : units) {
            try {
                List<Sensor> sensors = sensorRepo.findByUnit_Id(unit.getId());
                if (sensors.isEmpty()) continue;

                Instant since = Instant.now().minus(30, ChronoUnit.MINUTES);
                List<Long> sensorIds = sensors.stream()
                        .map(Sensor::getId)
                        .collect(Collectors.toList());
                List<Reading> readings = readingRepo.findRecentBySensorIds(sensorIds, since);
                if (readings.isEmpty()) continue;

                readings = new ArrayList<>(readings.subList(0, Math.min(60, readings.size())));
                Collections.reverse(readings);
                Map<String, Object> request = new HashMap<>(Map.of(
                        "unit_id", String.valueOf(unit.getId()),
                        "unit_code", unit.getUnitCode(),
                        "readings", readings.stream().map(r -> Map.of(
                                "ts", r.getId().getTs().toString(),
                                "temperature", r.getTemperature(),
                                "humidity", r.getHumidity()
                        )).collect(Collectors.toList()),
                        "horizon_minutes", 30
                ));
                var cargo = shipments.cargo(unit.getId());
                if (cargo.size() == 1) {
                    request.put("min_temp", cargo.get(0).get("min_temp").asDouble());
                    request.put("max_temp", cargo.get(0).get("max_temp").asDouble());
                }

                @SuppressWarnings("rawtypes")
                Map response = restTemplate.postForObject(
                        aiBaseUrl + "/predict/temperature", request, Map.class);

                if (response != null) {
                    Prediction prediction = Prediction.builder()
                            .unitId(unit.getId())
                            .predictedAt(Instant.now())
                            .horizon(30)
                            .predictedTemp(((Number) response.get("predicted_temperature")).doubleValue())
                            .confidence(((Number) response.getOrDefault("confidence", 0.9)).doubleValue())
                            .build();
                    Number probability = (Number) response.get("breach_probability");
                    String eta = (String) response.get("eta_breach");
                    prediction.setBreachProbability(probability == null ? null : probability.doubleValue());
                    if (eta != null) prediction.setEtaBreach(Instant.parse(eta));
                    predictionRepo.save(prediction);
                    if (eta != null && probability.doubleValue() > 0.7) {
                        shipments.warn(unit, readings.get(readings.size()-1).getId().getTs(), eta);
                    }
                    log.debug("Prediction saved for unit={} predictedTemp={}", unit.getUnitCode(),
                            prediction.getPredictedTemp());
                }
            } catch (Exception e) {
                log.warn("AI prediction failed for unit {}: {}", unit.getUnitCode(), e.getMessage());
            }
        }
    }
}
