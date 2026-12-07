package ma.ensa.coldchain.core.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Entity
@Table(name = "prediction")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Prediction {

    private Double breachProbability;
    private Instant etaBreach;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "unit_id")
    private Long unitId;

    @Column(name = "predicted_at", columnDefinition = "TIMESTAMPTZ")
    private Instant predictedAt;

    private Integer horizon;

    @Column(name = "predicted_temp")
    private Double predictedTemp;

    private Double confidence;
}
