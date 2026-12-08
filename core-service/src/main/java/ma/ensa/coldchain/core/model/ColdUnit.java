package ma.ensa.coldchain.core.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Entity
@Table(name = "cold_unit")
@org.hibernate.annotations.SQLRestriction("deleted_at IS NULL")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ColdUnit {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "unit_code", nullable = false, unique = true)
    private String unitCode;

    @Column(nullable = false)
    private String name;

    @Column(name = "unit_type")
    private String unitType;

    @jakarta.persistence.Transient
    private Double minTemp;

    @jakarta.persistence.Transient
    private Double maxTemp;

    private Double profileMin;
    private Double profileMax;
    private int toleranceMinutes;

    @Column(name = "target_temp")
    private Double targetTemp;

    @Builder.Default
    private String status = "ok";

    @Column(name = "odoo_location_id")
    private Long odooLocationId;

    @Column(name = "odoo_equipment_id")
    private Long odooEquipmentId;

    @Column(name = "odoo_vehicle_id")
    private Long odooVehicleId;

    @ManyToOne
    @JoinColumn(name = "site_id")
    private Site site;

    @JsonIgnore
    @OneToMany(mappedBy = "unit")
    private List<Sensor> sensors;
}
