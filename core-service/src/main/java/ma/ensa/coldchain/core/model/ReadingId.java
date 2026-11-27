package ma.ensa.coldchain.core.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;

@Embeddable
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ReadingId implements Serializable {

    private static final long serialVersionUID = 1L;

    @Column(name = "sensor_id")
    private Long sensorId;

    @Column(name = "ts", columnDefinition = "TIMESTAMPTZ")
    private Instant ts;

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof ReadingId)) return false;
        ReadingId that = (ReadingId) o;
        return Objects.equals(sensorId, that.sensorId) && Objects.equals(ts, that.ts);
    }

    @Override
    public int hashCode() {
        return Objects.hash(sensorId, ts);
    }
}
