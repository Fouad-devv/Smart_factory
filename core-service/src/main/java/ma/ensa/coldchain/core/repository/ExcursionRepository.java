package ma.ensa.coldchain.core.repository;

import ma.ensa.coldchain.core.model.Excursion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ExcursionRepository extends JpaRepository<Excursion, Long> {

    @org.springframework.data.jpa.repository.Query("""
            select e from Excursion e where e.unitId in
            (select u.id from ColdUnit u where u.unitCode in :codes)
            """)
    org.springframework.data.domain.Page<Excursion> findForUnits(
            @org.springframework.data.repository.query.Param("codes") List<String> codes,
            org.springframework.data.domain.Pageable pageable);

    List<Excursion> findByUnitIdAndStatus(Long unitId, String status);

    Optional<Excursion> findFirstByUnitIdAndStatusOrderByStartTsDesc(Long unitId, String status);
}
