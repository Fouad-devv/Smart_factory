package ma.ensa.coldchain.core.controller;

import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.model.Alert;
import ma.ensa.coldchain.core.model.PushToken;
import ma.ensa.coldchain.core.repository.AlertRepository;
import ma.ensa.coldchain.core.repository.PushTokenRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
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

    private final AlertRepository alertRepository;
    private final PushTokenRepository pushTokenRepository;

    /**
     * GET /api/v1/alerts — paginated list of unacknowledged alerts (or all if acknowledged=true).
     */
    @GetMapping
    public ResponseEntity<Page<Alert>> listAlerts(
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size,
            @RequestParam(value = "acknowledged", required = false) Boolean acknowledged) {

        Pageable pageable = PageRequest.of(page, size);
        return ResponseEntity.ok(alertRepository.findAllByOrderByTsDesc(pageable));
    }

    /**
     * GET /api/v1/alerts/unit/{unitId} — alerts for a specific unit.
     */
    @GetMapping("/unit/{unitId}")
    public ResponseEntity<List<Alert>> getAlertsForUnit(@PathVariable Long unitId) {
        return ResponseEntity.ok(alertRepository.findByUnitIdOrderByTsDesc(unitId));
    }

    /**
     * POST /api/v1/alerts/{id}/acknowledge — mark an alert as acknowledged.
     */
    @PostMapping("/{id}/acknowledge")
    public ResponseEntity<Alert> acknowledgeAlert(@PathVariable Long id) {
        return alertRepository.findById(id).map(alert -> {
            alert.setAcknowledged(true);
            return ResponseEntity.ok(alertRepository.save(alert));
        }).orElse(ResponseEntity.notFound().build());
    }

    /**
     * POST /api/v1/alerts/push-tokens — register a push token for the mobile app.
     * Body: { "user_id": "...", "token": "..." }
     */
    @PostMapping("/push-tokens")
    public ResponseEntity<PushToken> registerPushToken(@RequestBody Map<String, String> body) {
        String userId = body.get("user_id");
        String token = body.get("token");

        if (userId == null || token == null) {
            return ResponseEntity.badRequest().build();
        }

        // Upsert: if token already exists, return existing; else create
        return pushTokenRepository.findByToken(token)
                .map(ResponseEntity::ok)
                .orElseGet(() -> {
                    PushToken pushToken = PushToken.builder()
                            .userId(userId)
                            .token(token)
                            .createdAt(Instant.now())
                            .build();
                    return ResponseEntity.ok(pushTokenRepository.save(pushToken));
                });
    }
}
