package ma.ensa.coldchain.odoosync.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.JsonNode;
import ma.ensa.coldchain.odoosync.model.PendingOdooAction;
import ma.ensa.coldchain.odoosync.model.PendingOdooAction.Status;
import ma.ensa.coldchain.odoosync.repository.PendingOdooActionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

/**
 * Polls the outbox table every minute and applies pending Odoo actions.
 * Guarantees at-least-once delivery even when Odoo is temporarily down.
 */
@Service
public class OutboxProcessorService {

    private static final Logger log = LoggerFactory.getLogger(OutboxProcessorService.class);

    private final PendingOdooActionRepository repo;
    private final OdooSyncService             odooSyncService;
    private final ObjectMapper                mapper;

    @Value("${ai.url:http://ai:8000}")
    private String aiUrl;
    private final org.springframework.web.client.RestTemplate http = new org.springframework.web.client.RestTemplate();

    @Value("${outbox.processor.max-attempts:10}")
    private int maxAttempts;

    @Value("${outbox.processor.retry-unit-seconds:60}")
    private int retryUnitSeconds = 60;

    public OutboxProcessorService(
            PendingOdooActionRepository repo,
            OdooSyncService odooSyncService,
            ObjectMapper mapper) {
        this.repo            = repo;
        this.odooSyncService = odooSyncService;
        this.mapper          = mapper;
    }

    @Scheduled(fixedRateString = "${outbox.processor.fixed-rate-ms:60000}")
    @Transactional
    public void processOutbox() {
        List<PendingOdooAction> pending = repo.findPendingDue(Instant.now());
        if (pending.isEmpty()) return;

        log.info("Processing {} pending Odoo actions", pending.size());
        for (PendingOdooAction action : pending) {
            process(action);
        }
    }

    private void process(PendingOdooAction action) {
        action.setStatus(Status.PROCESSING);
        action.setAttempts(action.getAttempts() + 1);
        repo.save(action);

        try {
            Map<String, Object> payload = mapper.readValue(
                action.getPayload(), new TypeReference<>() {});

            switch (action.getType()) {
                case "PREVENTIVE_MAINTENANCE" -> odooSyncService.applyPreventiveMaintenance(payload);
                case "SHIPMENT_EXPOSURE" -> {
                    var cargo = mapper.valueToTree(payload.get("cargo")).get(0);
                    JsonNode estimate = http.postForObject(aiUrl + "/estimate/shelflife", Map.of(
                            "product_id", cargo.get("product_id").asText(),
                            "q10_factor", cargo.get("q10").asDouble(),
                            "nominal_temp", (cargo.get("min_temp").asDouble() + cargo.get("max_temp").asDouble()) / 2,
                            // Only lost life is used; it is independent of the nominal shelf life.
                            "nominal_shelf_life_days", 1,
                            "temperature_history", payload.get("history")), JsonNode.class);
                    payload.put("mkt", estimate.get("mkt_celsius").asDouble());
                    payload.put("lost_hours", estimate.get("shelf_life_lost_days").asDouble() * 24);
                    payload.remove("history");
                    int odooId = odooSyncService.applyShipmentExposure(payload);
                    repo.linkExcursion(((Number) payload.get("excursion_id")).longValue(), odooId);
                }
                case "RECORD_EXCURSION"     -> odooSyncService.recordExcursion(payload);
                case "QUARANTINE_LOTS"      -> {
                    @SuppressWarnings("unchecked")
                    List<Integer> ids = (List<Integer>) payload.get("lot_ids");
                    odooSyncService.quarantineLots(ids,
                        (String) payload.getOrDefault("reason", "Cold chain excursion"));
                }
                case "CREATE_MAINTENANCE"   -> odooSyncService.createMaintenanceRequest(payload);
                case "QUALITY_DECISION"     -> odooSyncService.applyQualityDecision(
                    ((Number) payload.get("lot_id")).intValue(),
                    (String) payload.get("decision"),
                    (String) payload.getOrDefault("comment", ""));
                case "UPDATE_EXPIRATION"    -> odooSyncService.updateExpirationDate(
                    ((Number) payload.get("lot_id")).intValue(),
                    (String) payload.get("new_expiration_date"));
                default -> throw new IllegalArgumentException("Unknown outbox action " + action.getType());
            }

            action.setStatus(Status.DONE);
            log.info("Outbox action {} ({}) processed successfully", action.getId(), action.getType());

        } catch (Exception e) {
            log.error("Outbox action {} failed (attempt {}): {}",
                action.getId(), action.getAttempts(), e.getMessage());

            if (!List.of("SHIPMENT_EXPOSURE", "PREVENTIVE_MAINTENANCE").contains(action.getType()) && action.getAttempts() >= maxAttempts) {
                action.setStatus(Status.FAILED);
                log.error("Action {} permanently failed after {} attempts", action.getId(), maxAttempts);
            } else {
                // Exponential back-off: retry in 2^attempt minutes, capped at 60 min
                long delayMinutes = Math.min((long) Math.pow(2, action.getAttempts()), 60);
                action.setStatus(Status.PENDING);
                action.setNextRetryAt(Instant.now().plusSeconds(delayMinutes * retryUnitSeconds));
            }
        }

        repo.save(action);
    }
}
