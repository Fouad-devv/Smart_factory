package ma.ensa.coldchain.core.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Entity
@Table(name = "alert")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Alert {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "unit_id")
    private Long unitId;

    @Column(name = "alert_type")
    private String alertType;

    @Column(name = "excursion_id")
    private Long excursionId;

    private Long sensorId;

    private String severity;

    private String message;

    @Column(name = "unit_code")
    private String unitCode;

    @Column(name = "ts", columnDefinition = "TIMESTAMPTZ")
    private Instant ts;

    @Builder.Default
    private Boolean acknowledged = false;

    @Column(name = "action_taken")
    private String actionTaken;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "unit_id", insertable = false, updatable = false)
    private ColdUnit unit;
}
