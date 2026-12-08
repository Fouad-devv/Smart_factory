package ma.ensa.coldchain.core.controller;

import ma.ensa.coldchain.core.config.UnitAccess;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.model.Excursion;
import ma.ensa.coldchain.core.repository.ExcursionRepository;
import ma.ensa.coldchain.core.service.AuditLogService;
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

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/excursions")
@RequiredArgsConstructor
public class ExcursionController {

    private final ExcursionRepository excursionRepository;
    private final AuditLogService     audit;

    /**
     * GET /api/v1/excursions — all excursions, paginated.
     */
    @GetMapping
    public ResponseEntity<Page<Excursion>> listExcursions(
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size, HttpServletRequest request) {
        Pageable pageable = PageRequest.of(page, size);
        if (UnitAccess.isUnitScoped(request)) {
            return ResponseEntity.ok(excursionRepository.findForUnits(UnitAccess.units(request), pageable));
        }
        return ResponseEntity.ok(excursionRepository.findAll(pageable));
    }

    /**
     * GET /api/v1/excursions/unit/{unitId} — excursions for a unit.
     */
    @GetMapping("/unit/{unitId}")
    public ResponseEntity<List<Excursion>> getExcursionsByUnit(
            @PathVariable Long unitId,
            @RequestParam(value = "status", required = false) String status) {
        List<Excursion> result = status != null
                ? excursionRepository.findByUnitIdAndStatus(unitId, status)
                : excursionRepository.findByUnitIdAndStatus(unitId, "open");
        // Return all statuses when status param not given — reuse repo or return both
        if (status == null) {
            result = excursionRepository.findAll().stream()
                    .filter(e -> unitId.equals(e.getUnitId()))
                    .toList();
        }
        return ResponseEntity.ok(result);
    }

    /**
     * GET /api/v1/excursions/{id} — get a single excursion by id.
     */
    @GetMapping("/{id}")
    public ResponseEntity<Excursion> getExcursion(@PathVariable Long id) {
        return excursionRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * POST /api/v1/excursions/{id}/acknowledge — mark an excursion as acknowledged.
     */
    @PostMapping("/{id}/acknowledge")
    public ResponseEntity<Excursion> acknowledgeExcursion(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest request) {
        return excursionRepository.findById(id).map(ex -> {
            ex.setStatus("acknowledged");
            if (body != null && body.containsKey("actionTaken")) {
                ex.setActionTaken(body.get("actionTaken"));
            }
            Excursion saved = excursionRepository.save(ex);
            audit.log("EXCURSION_ACKNOWLEDGED", "EXCURSION", String.valueOf(id),
                audit.extractUsername(request),
                "Unit id=" + ex.getUnitId() + " maxTemp=" + ex.getMaxTemp());
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }
}
