package ma.ensa.coldchain.core.controller;

import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.model.ColdUnit;
import ma.ensa.coldchain.core.model.Sensor;
import ma.ensa.coldchain.core.repository.ColdUnitRepository;
import ma.ensa.coldchain.core.repository.SensorRepository;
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

    /**
     * GET /api/v1/units — list all cold units.
     */
    @GetMapping
    public ResponseEntity<List<ColdUnit>> listUnits() {
        return ResponseEntity.ok(coldUnitRepository.findAll());
    }

    /**
     * GET /api/v1/units/{id} — get unit by id.
     */
    @GetMapping("/{id}")
    public ResponseEntity<ColdUnit> getUnit(@PathVariable Long id) {
        return coldUnitRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * GET /api/v1/units/{id}/sensors — list sensors for a unit.
     */
    @GetMapping("/{id}/sensors")
    public ResponseEntity<List<Sensor>> getSensors(@PathVariable Long id) {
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
}
