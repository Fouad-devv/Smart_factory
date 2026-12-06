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
@Table(name = "excursion")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Excursion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "unit_id")
    private Long unitId;

    @Column(name = "start_ts", columnDefinition = "TIMESTAMPTZ")
    private Instant startTs;

    @Column(name = "end_ts", columnDefinition = "TIMESTAMPTZ")
    private Instant endTs;

    @Column(name = "min_temp")
    private Double minTemp;

    @Column(name = "max_temp")
    private Double maxTemp;

    @Column(name = "duration_min")
    private Integer durationMin;

    @Builder.Default
    private String status = "open";

    @Column(name = "action_taken")
    private String actionTaken;

    @Column(name = "odoo_excursion_id")
    private Integer odooExcursionId;
}
