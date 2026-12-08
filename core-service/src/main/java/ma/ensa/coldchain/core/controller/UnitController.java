package ma.ensa.coldchain.core.controller;

import jakarta.servlet.http.HttpServletRequest;
import ma.ensa.coldchain.core.service.CargoRange;
import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.config.UnitAccess;
import ma.ensa.coldchain.core.model.ColdUnit;
import ma.ensa.coldchain.core.model.Sensor;
import ma.ensa.coldchain.core.repository.ColdUnitRepository;
import ma.ensa.coldchain.core.repository.SensorRepository;
import ma.ensa.coldchain.core.service.ReferenceCacheService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/units")
@RequiredArgsConstructor
public class UnitController {

    private final ColdUnitRepository coldUnitRepository;
    private final SensorRepository sensorRepository;
    private final ma.ensa.coldchain.core.service.ShipmentMonitor shipments;

    private final ma.ensa.coldchain.core.repository.UnitSampleRepository samples;
    private final ReferenceCacheService referenceCacheService;

    @GetMapping("/{id}/samples")
    public List<ma.ensa.coldchain.core.repository.UnitSampleRepository.Sample> samples(@PathVariable long id,
            @org.springframework.web.bind.annotation.RequestParam(defaultValue="100") int limit,
            @org.springframework.web.bind.annotation.RequestParam(required=false) java.time.Instant since) {
        if (!coldUnitRepository.existsById(id)) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND);
        return samples.recent(id, since == null ? java.time.Instant.now().minusSeconds(21600) : since,
                Math.max(1, Math.min(limit, 5000)));
    }

    private ColdUnit withBounds(ColdUnit unit) {
        var cargo = shipments.cargo(unit.getId());
        unit.setMinTemp(unit.getProfileMin());
        unit.setMaxTemp(unit.getProfileMax());
        if (!cargo.isEmpty()) {
            var range = CargoRange.of(cargo);
            unit.setMinTemp(range.low());
            unit.setMaxTemp(range.high());
        }
        return unit;
    }

    /**
     * GET /api/v1/units — list all cold units.
     */
    @GetMapping
    public ResponseEntity<List<ColdUnit>> listUnits(HttpServletRequest request) {
        var all = coldUnitRepository.findAll();
        if (UnitAccess.isUnitScoped(request)) {
            all = all.stream().filter(u -> UnitAccess.units(request).contains(u.getUnitCode())).toList();
        }
        return ResponseEntity.ok(all.stream().map(this::withBounds).toList());
    }

    /**
     * GET /api/v1/units/{id} — get unit by id.
     */
    @GetMapping("/{id}")
    public ResponseEntity<ColdUnit> getUnit(@PathVariable Long id) {
        return coldUnitRepository.findById(id)
                .map(this::withBounds).map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * GET /api/v1/units/{id}/sensors — list sensors for a unit.
     */
    @GetMapping("/{id}/sensors")
    public ResponseEntity<List<Sensor>> getSensors(@PathVariable Long id) {
        if (!coldUnitRepository.existsById(id)) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(sensorRepository.findByUnit_Id(id));
    }

    /**
     * GET /api/v1/units/{id}/status — get current status of a unit.
     */
    @GetMapping("/{id}/status")
    public ResponseEntity<Map<String, String>> getStatus(@PathVariable Long id) {
        return coldUnitRepository.findById(id)
                .map(u -> ResponseEntity.ok(Map.of("unitId", u.getId().toString(), "status", u.getStatus())))
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * GET /api/v1/units/{id}/lots — stock lots currently at this cold unit (from Odoo cache).
     */
    @GetMapping("/{id}/lots")
    public ResponseEntity<List<Map<String, Object>>> getLots(@PathVariable Long id) {
        return coldUnitRepository.findById(id).map(unit -> {
            // Resolve the Odoo location ID: prefer the backfilled column, fall back to location cache.
            Long odooLocId = unit.getOdooLocationId();
            if (odooLocId == null) {
                odooLocId = referenceCacheService.getLocations().stream()
                        .filter(loc -> unit.getUnitCode().equals(loc.get("cold_unit_code")))
                        .map(loc -> ((Number) loc.get("id")).longValue())
                        .findFirst().orElse(-1L);
            }
            final long locId = odooLocId;
            List<Map<String, Object>> lots = referenceCacheService.getLots().stream()
                    .filter(lot -> {
                        Object locRaw = lot.get("location_id");
                        if (!(locRaw instanceof List<?> arr) || arr.isEmpty()) return false;
                        return locId == ((Number) arr.get(0)).longValue();
                    })
                    .toList();
            return ResponseEntity.ok(lots);
        }).orElse(ResponseEntity.notFound().build());
    }
}
