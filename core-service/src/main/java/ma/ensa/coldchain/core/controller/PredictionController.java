package ma.ensa.coldchain.core.controller;

import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.model.Prediction;
import ma.ensa.coldchain.core.repository.PredictionRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/predictions")
@RequiredArgsConstructor
public class PredictionController {

    private final PredictionRepository predictionRepository;

    /**
     * GET /api/v1/predictions/unit/{unitId} — latest predictions for a unit.
     */
    @GetMapping("/unit/{unitId}")
    public ResponseEntity<List<Prediction>> getPredictionsForUnit(@PathVariable Long unitId) {
        return ResponseEntity.ok(predictionRepository.findByUnitIdOrderByPredictedAtDesc(unitId));
    }
}
