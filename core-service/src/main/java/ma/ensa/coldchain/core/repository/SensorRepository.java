package ma.ensa.coldchain.core.repository;

import ma.ensa.coldchain.core.model.Sensor;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface SensorRepository extends JpaRepository<Sensor, Long> {

    interface SimulatorProbe {
        String getSensorCode();
        String getUnitCode();
        String getSite();
        double getTargetTemp();
    }

    @org.springframework.data.jpa.repository.Query("""
            select s.sensorCode as sensorCode, u.unitCode as unitCode, site.code as site, u.targetTemp as targetTemp
            from Sensor s join s.unit u join u.site site where s.simulatorManaged = true or s.sensorCode in :seedSensors
            """)
    List<SimulatorProbe> simulatorInventory(@org.springframework.data.repository.query.Param("seedSensors") List<String> seedSensors);

    Optional<Sensor> findBySensorCode(String sensorCode);

    List<Sensor> findByUnit_Id(Long unitId);
}
