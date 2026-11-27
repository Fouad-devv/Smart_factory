package ma.ensa.coldchain.core.repository;

import ma.ensa.coldchain.core.model.Prediction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PredictionRepository extends JpaRepository<Prediction, Long> {

    List<Prediction> findByUnitIdOrderByPredictedAtDesc(Long unitId);
}
