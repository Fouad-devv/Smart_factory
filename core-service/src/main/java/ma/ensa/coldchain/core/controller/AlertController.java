package ma.ensa.coldchain.core.controller;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.config.UnitAccess;
import ma.ensa.coldchain.core.model.Alert;
import ma.ensa.coldchain.core.repository.AlertRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import ma.ensa.coldchain.core.service.AuditLogService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/alerts")
@RequiredArgsConstructor
public class AlertController {

    private final AlertRepository     alertRepository;
    private final JdbcTemplate db;
    private final AuditLogService     audit;

    @GetMapping
    public ResponseEntity<List<Alert>> listAlerts(
            @RequestParam(value = "acknowledged", required = false) Boolean acknowledged, HttpServletRequest request) {
        var rows = Boolean.TRUE.equals(acknowledged) ? alertRepository.findByAcknowledgedTrueOrderByTsDesc()
                : alertRepository.findByAcknowledgedFalseOrderByTsDesc();
        if (UnitAccess.isUnitScoped(request)) {
            return ResponseEntity.ok(rows.stream().filter(a -> UnitAccess.units(request).contains(a.getUnitCode())).toList());
        }
        return ResponseEntity.ok(rows);
    }

    @GetMapping("/unit/{unitId}")
    public ResponseEntity<List<Alert>> getAlertsForUnit(@PathVariable Long unitId) {
        return ResponseEntity.ok(alertRepository.findByUnitIdOrderByTsDesc(unitId));
    }

    @Transactional
    @PostMapping("/{id}/acknowledge")
    public ResponseEntity<Alert> acknowledgeAlert(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest request) {
        return alertRepository.findById(id).map(alert -> {
            if (alert.getExcursionId() != null) {
                db.update("UPDATE excursion SET status='acknowledged' WHERE id=? AND status='open'", alert.getExcursionId());
            }
            alert.setAcknowledged(true);
            if (body != null && body.containsKey("actionTaken")) {
                alert.setActionTaken(body.get("actionTaken"));
            }
            Alert saved = alertRepository.save(alert);
            audit.log("ALERT_ACKNOWLEDGED", "ALERT", String.valueOf(id),
                audit.extractUsername(request),
                "Unit: " + alert.getUnitCode() + " — " + alert.getMessage());
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/push-tokens")
    public ResponseEntity<Void> registerPushToken(@RequestBody Map<String, String> body, HttpServletRequest request) {
        String userId = request.getHeader("X-User-Id");
        String token = body.get("token");
        if (userId == null || token == null || token.isBlank()) return ResponseEntity.badRequest().build();
        String roles = request.getHeader("X-User-Roles");
        String assigned = request.getHeader("X-Assigned-Units");
        db.update("""
            INSERT INTO push_token(user_id,token,quality_manager,assigned_units)
            VALUES(?,?,?,ARRAY(SELECT unit_code FROM cold_unit WHERE deleted_at IS NULL AND unit_code=ANY(string_to_array(?,','))))
            ON CONFLICT(token) DO UPDATE SET user_id=excluded.user_id,
            quality_manager=excluded.quality_manager, assigned_units=excluded.assigned_units
            """, userId, token, roles != null && List.of(roles.split(",")).contains("QUALITY_MANAGER"),
                assigned == null ? "" : assigned);
        return ResponseEntity.noContent().build();
    }
}
