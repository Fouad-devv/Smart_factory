package ma.ensa.coldchain.core.repository;

import ma.ensa.coldchain.core.model.Sensor;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface SensorRepository extends JpaRepository<Sensor, Long> {

    Optional<Sensor> findBySensorCode(String sensorCode);

    List<Sensor> findByUnit_Id(Long unitId);
}
