package ma.ensa.coldchain.core.repository;

import ma.ensa.coldchain.core.model.Excursion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ExcursionRepository extends JpaRepository<Excursion, Long> {

    List<Excursion> findByUnitIdAndStatus(Long unitId, String status);

    Optional<Excursion> findFirstByUnitIdAndStatusOrderByStartTsDesc(Long unitId, String status);
}
