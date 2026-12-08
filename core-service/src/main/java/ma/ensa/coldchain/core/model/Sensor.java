package ma.ensa.coldchain.core.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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

@Entity
@Table(name = "sensor")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Sensor {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "sensor_code", nullable = false, unique = true)
    private String sensorCode;

    @Column(name = "sensor_type")
    private String sensorType;

    private boolean simulatorManaged;
    private double calibrationOffset;
    @Builder.Default
    private String health = "UNKNOWN";
    @Builder.Default
    private java.time.Instant receivedAt = java.time.Instant.now();
    private java.time.Instant lastEvent;
    private java.time.Instant acceptedAt;
    private Double lastTemp;
    private Double lastHumidity;

    @com.fasterxml.jackson.annotation.JsonIgnore
    private Double candidateTemp;
    @com.fasterxml.jackson.annotation.JsonIgnore
    private java.time.Instant outsideSince;
    @com.fasterxml.jackson.annotation.JsonIgnore
    private Double outsideMin;
    @com.fasterxml.jackson.annotation.JsonIgnore
    private Double outsideMax;

    @Builder.Default
    @com.fasterxml.jackson.annotation.JsonIgnore
    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    private java.util.Map<String, String> lotBreachStarts = new java.util.HashMap<>();

    public void clearBreach() {
        lotBreachStarts.clear();
        outsideSince = null;
        outsideMin = null;
        outsideMax = null;
    }

    @ManyToOne
    @JoinColumn(name = "unit_id")
    private ColdUnit unit;
}
