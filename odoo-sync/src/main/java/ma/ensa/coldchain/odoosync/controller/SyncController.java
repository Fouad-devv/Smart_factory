package ma.ensa.coldchain.odoosync.controller;

import ma.ensa.coldchain.odoosync.service.OdooSyncService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Internal REST API consumed by the Core service only (not exposed through the Gateway).
 * Provides reference data reads and triggers Odoo write-backs.
 */
@RestController
@RequestMapping("/internal/odoo")
public class SyncController {

    private final OdooSyncService syncService;

    public SyncController(OdooSyncService syncService) {
        this.syncService = syncService;
    }

    // ── Reference data ────────────────────────────────────────

    @GetMapping("/thresholds")
    public ResponseEntity<List<Map<String, Object>>> getThresholdProfiles() {
        return ResponseEntity.ok(syncService.fetchThresholdProfiles());
    }

    @GetMapping("/lots")
    public ResponseEntity<List<Map<String, Object>>> getLots() {
        return ResponseEntity.ok(syncService.fetchLotsAtColdLocations());
    }

    @GetMapping("/locations")
    public ResponseEntity<List<Map<String, Object>>> getColdLocations() {
        return ResponseEntity.ok(syncService.fetchColdLocations());
    }

    // ── Write-back actions (called by Core via outbox consumer) ──

    @PostMapping("/excursions")
    public ResponseEntity<Map<String, Object>> recordExcursion(@RequestBody Map<String, Object> payload) {
        int id = syncService.recordExcursion(payload);
        return ResponseEntity.ok(Map.of("odoo_excursion_id", id));
    }

    @PostMapping("/quarantine")
    public ResponseEntity<Void> quarantine(@RequestBody Map<String, Object> payload) {
        @SuppressWarnings("unchecked")
        List<Integer> lotIds = (List<Integer>) payload.get("lot_ids");
        String reason = (String) payload.getOrDefault("reason", "Cold chain excursion");
        syncService.quarantineLots(lotIds, reason);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/maintenance")
    public ResponseEntity<Map<String, Object>> createMaintenance(@RequestBody Map<String, Object> payload) {
        int id = syncService.createMaintenanceRequest(payload);
        return ResponseEntity.ok(Map.of("maintenance_request_id", id));
    }

    @PostMapping("/quality-decision")
    public ResponseEntity<Void> qualityDecision(@RequestBody Map<String, Object> payload) {
        syncService.applyQualityDecision(
            ((Number) payload.get("lot_id")).intValue(),
            (String) payload.get("decision"),
            (String) payload.getOrDefault("comment", "")
        );
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/lots/{lotId}/expiration")
    public ResponseEntity<Void> updateExpiration(
            @PathVariable int lotId,
            @RequestBody Map<String, String> payload) {
        syncService.updateExpirationDate(lotId, payload.get("new_expiration_date"));
        return ResponseEntity.noContent().build();
    }
}
