package ma.ensa.coldchain.core.repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class UnitSampleRepository {
    private final JdbcTemplate db;
    public record Sample(Instant ts, double temperature, double humidity, int validSensors,
                         Boolean compressorOn, Boolean doorOpen, Double ambientTemp) {}

    public List<Sample> recent(long unitId, Instant since, int limit) {
        return db.query("""
            SELECT ts,temperature,humidity,valid_sensors,compressor_on,door_open,ambient_temp FROM unit_sample
            WHERE unit_id=? AND ts>=? ORDER BY ts DESC LIMIT ?
            """, (rs, i) -> new Sample(rs.getTimestamp(1).toInstant(), rs.getDouble(2),
                        rs.getDouble(3), rs.getInt(4), (Boolean) rs.getObject(5),
                        (Boolean) rs.getObject(6), (Double) rs.getObject(7)), unitId, Timestamp.from(since), limit);
    }
}
