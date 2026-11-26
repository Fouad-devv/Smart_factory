package ma.ensa.coldchain.odoosync.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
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

    @Value("${outbox.processor.max-attempts:10}")
    private int maxAttempts;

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
                default -> log.warn("Unknown outbox action type: {}", action.getType());
            }

            action.setStatus(Status.DONE);
            action.setProcessedAt(Instant.now());
            log.info("Outbox action {} ({}) processed successfully", action.getId(), action.getType());

        } catch (Exception e) {
            log.error("Outbox action {} failed (attempt {}): {}",
                action.getId(), action.getAttempts(), e.getMessage());

            if (action.getAttempts() >= maxAttempts) {
                action.setStatus(Status.FAILED);
                log.error("Action {} permanently failed after {} attempts", action.getId(), maxAttempts);
            } else {
                // Exponential back-off: retry in 2^attempt minutes, capped at 60 min
                long delayMinutes = Math.min((long) Math.pow(2, action.getAttempts()), 60);
                action.setStatus(Status.PENDING);
                action.setNextRetryAt(Instant.now().plus(delayMinutes, ChronoUnit.MINUTES));
            }
        }

        repo.save(action);
    }
}
