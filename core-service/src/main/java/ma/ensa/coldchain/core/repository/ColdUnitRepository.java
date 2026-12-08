package ma.ensa.coldchain.core.repository;

import ma.ensa.coldchain.core.model.ColdUnit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface ColdUnitRepository extends JpaRepository<ColdUnit, Long> {

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("SELECT u FROM ColdUnit u WHERE u.unitCode=:code")
    Optional<ColdUnit> lockByCode(@org.springframework.data.repository.query.Param("code") String code);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<ColdUnit> findLockedById(Long id);

    Optional<ColdUnit> findByUnitCode(String unitCode);
}
