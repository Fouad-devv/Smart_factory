package ma.ensa.coldchain.core.service;

import lombok.extern.slf4j.Slf4j;
import ma.ensa.coldchain.core.model.ColdUnit;
import ma.ensa.coldchain.core.model.Prediction;
import ma.ensa.coldchain.core.repository.ColdUnitRepository;
import ma.ensa.coldchain.core.repository.PredictionRepository;
import ma.ensa.coldchain.core.repository.UnitSampleRepository;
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

@Slf4j
@Service
public class AiClientService {

    private final org.springframework.transaction.support.TransactionTemplate transactions;
    private final ShipmentMonitor shipments;
    private final RestTemplate restTemplate;
    private final String aiBaseUrl;
    private final ColdUnitRepository unitRepo;
    private final UnitSampleRepository samples;
    private final PredictionRepository predictionRepo;

    public AiClientService(
            org.springframework.transaction.support.TransactionTemplate transactions,
            ShipmentMonitor shipments, RestTemplate restTemplate,
            @Value("${ai.base-url}") String aiBaseUrl,
            ColdUnitRepository unitRepo,
            UnitSampleRepository samples,
            PredictionRepository predictionRepo) {
        this.transactions = transactions;
        this.shipments = shipments;
        this.restTemplate = restTemplate;
        this.aiBaseUrl = aiBaseUrl;
        this.unitRepo = unitRepo;
        this.samples = samples;
        this.predictionRepo = predictionRepo;
    }

    private List<Map<String, Object>> observations(List<UnitSampleRepository.Sample> readings) {
        return readings.stream().map(sample -> {
            Map<String, Object> observation = new HashMap<>();
            observation.put("ts", sample.ts().toString());
            observation.put("temperature", sample.temperature());
            observation.put("humidity", sample.humidity());
            observation.put("compressor_on", sample.compressorOn());
            observation.put("door_open", sample.doorOpen());
            return observation;
        }).toList();
    }

    private void checkCompressor(ColdUnit unit, UnitSampleRepository.Sample latest, List<Map<String, Object>> observations) {
        if (latest.compressorOn() == null || latest.ts().isBefore(Instant.now().minusSeconds(300))) return;
        var result = restTemplate.postForObject(aiBaseUrl + "/detect/anomaly",
                Map.of("unit_id", unit.getId().toString(), "readings", observations),
                com.fasterxml.jackson.databind.JsonNode.class);
        if (result == null) return;
        String diagnosis = result.path("diagnosis").asText();
        if ("compressor_degradation".equals(diagnosis) || "healthy".equals(diagnosis)) {
            shipments.assessCompressor(unit, latest.ts(), "compressor_degradation".equals(diagnosis),
                    latest.temperature());
        }
    }

    @Scheduled(fixedDelayString = "${forecast.interval-ms:60000}")
    public void runPredictions() {
        List<ColdUnit> units = unitRepo.findAll();
        for (ColdUnit unit : units) {
            try {
                Instant since = Instant.now().minus(30, ChronoUnit.MINUTES);
                var readings = new ArrayList<>(samples.recent(unit.getId(), since, 60));
                if (readings.isEmpty()) continue;
                Collections.reverse(readings);
                var observations = observations(readings);
                try {
                    checkCompressor(unit, readings.getLast(), observations);
                } catch (Exception e) {
                    log.warn("Compressor assessment failed for {}: {}", unit.getUnitCode(), e.getMessage());
                }
                Map<String, Object> request = new HashMap<>(Map.of(
                        "unit_id", String.valueOf(unit.getId()),
                        "unit_code", unit.getUnitCode(),
                        "readings", observations,
                        "horizon_minutes", 30
                ));
                request.put("setpoint", unit.getTargetTemp());
                var cargo = shipments.cargo(unit.getId());
                var range = CargoRange.of(cargo);
                if (!cargo.isEmpty() && range.low() < range.high()) {
                    request.put("min_temp", range.low());
                    request.put("max_temp", range.high());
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
                    transactions.executeWithoutResult(tx -> unitRepo.findLockedById(unit.getId()).ifPresent(active -> {
                        predictionRepo.save(prediction);
                        if (eta != null && probability.doubleValue() > 0.7) {
                            shipments.warn(active, readings.getLast().ts(), eta);
                        }
                    }));
                    log.debug("Prediction saved for unit={} predictedTemp={}", unit.getUnitCode(),
                            prediction.getPredictedTemp());
                }
            } catch (Exception e) {
                log.warn("AI prediction failed for unit {}: {}", unit.getUnitCode(), e.getMessage());
            }
        }
    }
}
