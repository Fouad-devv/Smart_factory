package ma.ensa.coldchain.core.controller;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.model.Alert;
import ma.ensa.coldchain.core.model.PushToken;
import ma.ensa.coldchain.core.repository.AlertRepository;
import ma.ensa.coldchain.core.repository.PushTokenRepository;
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
    private final PushTokenRepository pushTokenRepository;
    private final AuditLogService     audit;

    @GetMapping
    public ResponseEntity<List<Alert>> listAlerts(
            @RequestParam(value = "acknowledged", required = false) Boolean acknowledged) {
        if (Boolean.TRUE.equals(acknowledged)) {
            return ResponseEntity.ok(alertRepository.findByAcknowledgedTrueOrderByTsDesc());
        }
        return ResponseEntity.ok(alertRepository.findByAcknowledgedFalseOrderByTsDesc());
    }

    @GetMapping("/unit/{unitId}")
    public ResponseEntity<List<Alert>> getAlertsForUnit(@PathVariable Long unitId) {
        return ResponseEntity.ok(alertRepository.findByUnitIdOrderByTsDesc(unitId));
    }

    @PostMapping("/{id}/acknowledge")
    public ResponseEntity<Alert> acknowledgeAlert(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest request) {
        return alertRepository.findById(id).map(alert -> {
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
    public ResponseEntity<PushToken> registerPushToken(@RequestBody Map<String, String> body) {
        String userId = body.get("user_id");
        String token  = body.get("token");
        if (userId == null || token == null) return ResponseEntity.badRequest().build();

        return pushTokenRepository.findByToken(token)
                .map(ResponseEntity::ok)
                .orElseGet(() -> {
                    PushToken pt = PushToken.builder()
                            .userId(userId).token(token).createdAt(Instant.now()).build();
                    return ResponseEntity.ok(pushTokenRepository.save(pt));
                });
    }
}
