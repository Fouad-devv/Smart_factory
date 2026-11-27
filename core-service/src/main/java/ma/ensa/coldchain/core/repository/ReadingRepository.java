package ma.ensa.coldchain.core.repository;

import ma.ensa.coldchain.core.model.Reading;
import ma.ensa.coldchain.core.model.ReadingId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface ReadingRepository extends JpaRepository<Reading, ReadingId> {

    @Query("SELECT r FROM Reading r WHERE r.id.sensorId = :sensorId ORDER BY r.id.ts DESC")
    Page<Reading> findLatestBySensorId(@Param("sensorId") Long sensorId, Pageable pageable);

    @Query("SELECT r FROM Reading r WHERE r.id.sensorId IN :sensorIds AND r.id.ts >= :since ORDER BY r.id.ts DESC")
    List<Reading> findRecentBySensorIds(@Param("sensorIds") List<Long> sensorIds, @Param("since") Instant since);
}
