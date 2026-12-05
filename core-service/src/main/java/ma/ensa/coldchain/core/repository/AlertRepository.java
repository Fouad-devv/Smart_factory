package ma.ensa.coldchain.core.repository;

import ma.ensa.coldchain.core.model.Alert;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AlertRepository extends JpaRepository<Alert, Long> {

    List<Alert> findByUnitIdOrderByTsDesc(Long unitId);

    List<Alert> findByAcknowledgedFalseOrderByTsDesc();

    List<Alert> findByAcknowledgedTrueOrderByTsDesc();

    Page<Alert> findAllByOrderByTsDesc(Pageable pageable);

    List<Alert> findAllByOrderByTsDesc();
}
