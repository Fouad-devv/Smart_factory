package ma.ensa.coldchain.core.service;

import java.time.Instant;
import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.repository.ColdUnitRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class SensorWatchdogService {
    private final JdbcTemplate db;
    private final ColdUnitRepository units;
    private final ShipmentMonitor monitor;

    @Scheduled(fixedDelay = 5000)
    @Transactional
    public void checkSensorHealth() {
        var overdue = db.queryForList("""
            SELECT DISTINCT u.unit_code FROM sensor s JOIN cold_unit u ON u.id=s.unit_id
            WHERE u.deleted_at IS NULL AND s.health <> 'OFFLINE' AND s.received_at <= now() - interval '5 minutes'
            ORDER BY u.unit_code
            """, String.class);
        for (String code : overdue) {
            units.lockByCode(code).ifPresent(unit -> {
                Instant now = Instant.now();
                monitor.evaluate(unit, null, now, now, false, null);
            });
        }
    }
}
