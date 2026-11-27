package ma.ensa.coldchain.core.repository;

import ma.ensa.coldchain.core.model.ColdUnit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface ColdUnitRepository extends JpaRepository<ColdUnit, Long> {

    Optional<ColdUnit> findByUnitCode(String unitCode);
}
