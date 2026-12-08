package ma.ensa.coldchain.core.controller;

import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/sensors")
@RequiredArgsConstructor
public class SensorCalibrationController {
    private final JdbcTemplate db;
    private final ma.ensa.coldchain.core.repository.ColdUnitRepository units;
    private final ma.ensa.coldchain.core.service.ShipmentMonitor monitor;

    public record Calibration(Double offsetC) {}

    @org.springframework.transaction.annotation.Transactional
    @PutMapping("/{code}/calibration")
    public ResponseEntity<?> calibrate(@PathVariable String code, @RequestBody Calibration calibration) {
        Double offset = calibration.offsetC();
        if (offset == null || !Double.isFinite(offset)) return ResponseEntity.badRequest().build();
        var codes = db.queryForList("SELECT u.unit_code FROM sensor s JOIN cold_unit u ON u.id=s.unit_id WHERE s.sensor_code=?",
                String.class, code);
        if (codes.isEmpty()) return ResponseEntity.notFound().build();
        var unit = units.lockByCode(codes.get(0)).orElse(null);
        if (unit == null) return ResponseEntity.notFound().build();
        // Invalidate the comparison baseline and dwell timer when calibration changes.
        // Old measurements keep the calibration that was applied at acquisition time.
        int rows = db.update("""
            UPDATE sensor SET health='UNKNOWN',calibration_offset=?,candidate_temp=NULL,accepted_at=NULL,
            last_temp=NULL,last_humidity=NULL,lot_breach_starts='{}',outside_since=NULL,outside_min=NULL,outside_max=NULL
            WHERE sensor_code=? AND calibration_offset IS DISTINCT FROM ?
            """, offset, code, offset);
        if (rows > 0) {
            var now = java.time.Instant.now();
            monitor.evaluate(unit, null, now, now, false, null);
        }
        return ResponseEntity.ok(Map.of("sensorCode", code, "offsetC", offset));
    }
}
