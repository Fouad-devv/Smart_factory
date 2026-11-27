package ma.ensa.coldchain.core.controller;

import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.model.Reading;
import ma.ensa.coldchain.core.model.Sensor;
import ma.ensa.coldchain.core.repository.ReadingRepository;
import ma.ensa.coldchain.core.repository.SensorRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/readings")
@RequiredArgsConstructor
public class ReadingController {

    private final ReadingRepository readingRepository;
    private final SensorRepository sensorRepository;

    /**
     * GET /api/v1/readings?unit_id={id}&limit=100&since={iso} — recent readings for a unit.
     */
    @GetMapping
    public ResponseEntity<List<Reading>> getReadings(
            @RequestParam("unit_id") Long unitId,
            @RequestParam(value = "limit", defaultValue = "100") int limit,
            @RequestParam(value = "since", required = false) String sinceParam) {

        List<Long> sensorIds = sensorRepository.findByUnit_Id(unitId).stream()
                .map(Sensor::getId)
                .collect(Collectors.toList());

        if (sensorIds.isEmpty()) {
            return ResponseEntity.ok(List.of());
        }

        Instant since = sinceParam != null
                ? Instant.parse(sinceParam)
                : Instant.now().minus(1, ChronoUnit.HOURS);

        List<Reading> readings = readingRepository.findRecentBySensorIds(sensorIds, since);

        // Apply limit
        if (readings.size() > limit) {
            readings = readings.subList(0, limit);
        }

        return ResponseEntity.ok(readings);
    }
}
