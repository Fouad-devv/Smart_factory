package ma.ensa.coldchain.core.controller;

import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.service.ReferenceCacheService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * Public read-only endpoints for stock lots and threshold profiles from the Odoo cache.
 */
@RestController
@RequestMapping("/api/v1/lots")
@RequiredArgsConstructor
public class LotController {

    private final ReferenceCacheService referenceCacheService;

    /**
     * GET /api/v1/lots — all lots from the Odoo cache.
     * Optional ?quality_status=in_review to filter quarantined lots.
     */
    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> listLots(
            @RequestParam(required = false) String quality_status) {
        List<Map<String, Object>> lots = referenceCacheService.getLots();
        if (quality_status != null && !quality_status.isBlank()) {
            final String filter = quality_status;
            lots = lots.stream()
                    .filter(l -> filter.equals(l.get("quality_status")))
                    .toList();
        }
        return ResponseEntity.ok(lots);
    }

    /**
     * GET /api/v1/lots/stats — aggregate counts for dashboard KPIs.
     */
    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> stats() {
        List<Map<String, Object>> lots = referenceCacheService.getLots();
        long total       = lots.size();
        long quarantined = lots.stream().filter(l -> "in_review".equals(l.get("quality_status"))).count();
        long released    = lots.stream().filter(l -> "released".equals(l.get("quality_status"))).count();
        long rejected    = lots.stream().filter(l -> "rejected".equals(l.get("quality_status"))).count();
        return ResponseEntity.ok(Map.of(
                "total",       total,
                "quarantined", quarantined,
                "released",    released,
                "rejected",    rejected
        ));
    }
}
