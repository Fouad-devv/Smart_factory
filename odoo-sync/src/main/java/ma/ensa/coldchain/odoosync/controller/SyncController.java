package ma.ensa.coldchain.odoosync.controller;

import ma.ensa.coldchain.odoosync.service.OdooSyncService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Two groups of endpoints:
 *  - /internal/odoo/* : consumed by Core service only (not through the Gateway)
 *  - /api/v1/lots/*   : consumed by the mobile app through the Gateway (lots-route)
 *  - /api/v1/quality/*: consumed by the mobile app through the Gateway (quality-route)
 */
@RestController
public class SyncController {

    private static final Logger log = LoggerFactory.getLogger(SyncController.class);

    private final OdooSyncService syncService;

    public SyncController(OdooSyncService syncService) {
        this.syncService = syncService;
    }

    // ══════════════════════════════════════════════════════════
    // Public API — routed through Gateway (JWT required)
    // ══════════════════════════════════════════════════════════

    /**
     * Look up a lot by its barcode / QR code value (= lot name in Odoo).
     * Called by the mobile Scan Lot screen.
     */
    @GetMapping("/api/v1/lots/by-barcode/{code}")
    public ResponseEntity<Map<String, Object>> getLotByBarcode(@PathVariable String code) {
        Map<String, Object> lot = syncService.fetchLotByName(code);
        if (lot == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(lot);
    }

    /**
     * Quality manager decision: release or reject a quarantined lot.
     * Body: { lot_id: int, decision: "released"|"rejected", comment: string }
     * X-User-Id header injected by the Gateway for auditability (BNF-08).
     */
    @PostMapping("/api/v1/quality/decision")
    public ResponseEntity<Void> qualityDecisionPublic(
            @RequestBody Map<String, Object> payload,
            @RequestHeader(value = "X-User-Id", required = false) String userId) {

        int lotId = ((Number) payload.get("lot_id")).intValue();
        String decision = (String) payload.get("decision");
        String comment  = (String) payload.getOrDefault("comment", "");

        log.info("Quality decision '{}' on lot {} by user={}", decision, lotId, userId);
        syncService.applyQualityDecision(lotId, decision, comment);
        return ResponseEntity.noContent().build();
    }

    // ══════════════════════════════════════════════════════════
    // Internal API — Core service only, not through Gateway
    // ══════════════════════════════════════════════════════════

    @GetMapping("/internal/odoo/thresholds")
    public ResponseEntity<List<Map<String, Object>>> getThresholdProfiles() {
        return ResponseEntity.ok(syncService.fetchThresholdProfiles());
    }

    @GetMapping("/internal/odoo/lots")
    public ResponseEntity<List<Map<String, Object>>> getLots() {
        return ResponseEntity.ok(syncService.fetchLotsAtColdLocations());
    }

    @GetMapping("/internal/odoo/locations")
    public ResponseEntity<List<Map<String, Object>>> getColdLocations() {
        return ResponseEntity.ok(syncService.fetchColdLocations());
    }

    @PostMapping("/internal/odoo/excursions")
    public ResponseEntity<Map<String, Object>> recordExcursion(@RequestBody Map<String, Object> payload) {
        int id = syncService.recordExcursion(payload);
        return ResponseEntity.ok(Map.of("odoo_excursion_id", id));
    }

    @PostMapping("/internal/odoo/quarantine")
    public ResponseEntity<Void> quarantine(@RequestBody Map<String, Object> payload) {
        @SuppressWarnings("unchecked")
        List<Integer> lotIds = (List<Integer>) payload.get("lot_ids");
        String reason = (String) payload.getOrDefault("reason", "Cold chain excursion");
        syncService.quarantineLots(lotIds, reason);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/internal/odoo/maintenance")
    public ResponseEntity<Map<String, Object>> createMaintenance(@RequestBody Map<String, Object> payload) {
        int id = syncService.createMaintenanceRequest(payload);
        return ResponseEntity.ok(Map.of("maintenance_request_id", id));
    }

    @PostMapping("/internal/odoo/quality-decision")
    public ResponseEntity<Void> qualityDecisionInternal(@RequestBody Map<String, Object> payload) {
        syncService.applyQualityDecision(
            ((Number) payload.get("lot_id")).intValue(),
            (String) payload.get("decision"),
            (String) payload.getOrDefault("comment", "")
        );
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/internal/odoo/lots/{lotId}/expiration")
    public ResponseEntity<Void> updateExpiration(
            @PathVariable int lotId,
            @RequestBody Map<String, String> payload) {
        syncService.updateExpirationDate(lotId, payload.get("new_expiration_date"));
        return ResponseEntity.noContent().build();
    }
}
