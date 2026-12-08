package ma.ensa.coldchain.odoosync.controller;

import ma.ensa.coldchain.odoosync.service.OdooSyncService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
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

    private final OdooSyncService syncService;
    private final JdbcTemplate    db;

    public SyncController(OdooSyncService syncService, JdbcTemplate db) {
        this.syncService = syncService;
        this.db = db;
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

    public record Decision(@Positive int lot_id,
                           @NotNull
                           @Pattern(regexp = "released|rejected") String decision,
                           @NotBlank String comment) {}

    @PostMapping({"/api/v1/quality/decision", "/internal/odoo/quality-decision"})
    public ResponseEntity<Void> qualityDecision(
            @Valid @RequestBody Decision body,
            @AuthenticationPrincipal Jwt reviewer) {
        String subject = reviewer.getSubject();
        if (subject == null || subject.isBlank()) return ResponseEntity.status(403).build();
        String name = reviewer.getClaimAsString("preferred_username");
        String username = name == null || name.isBlank() ? subject : name;
        syncService.applyQualityDecision(body.lot_id(), body.decision(), body.comment().strip(),
                subject, username);
        String action = "released".equals(body.decision()) ? "QUALITY_RELEASED" : "QUALITY_REJECTED";
        try {
            db.update(
                "INSERT INTO audit_log(action, entity_type, entity_id, performed_by, details, created_at) VALUES(?,?,?,?,?,NOW())",
                action, "LOT", String.valueOf(body.lot_id()), username,
                body.decision() + ": " + body.comment().strip()
            );
        } catch (Exception ignored) {}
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

    @PatchMapping("/internal/odoo/lots/{lotId}/expiration")
    public ResponseEntity<Void> updateExpiration(
            @PathVariable int lotId,
            @RequestBody Map<String, String> payload) {
        syncService.updateExpirationDate(lotId, payload.get("new_expiration_date"));
        return ResponseEntity.noContent().build();
    }
}
