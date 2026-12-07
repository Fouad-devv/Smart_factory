package ma.ensa.coldchain.core.controller;

import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.service.ReferenceCacheService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * Internal endpoints called by odoo-sync ReferenceSyncService.
 * Not exposed through the API Gateway — only accessible on the internal network.
 */
@RestController
@RequestMapping("/internal/cache")
@RequiredArgsConstructor
public class CacheController {

    private final ma.ensa.coldchain.core.service.ShipmentMonitor shipments;

    @PutMapping("/shipments")
    public ResponseEntity<Void> updateShipments(@RequestBody com.fasterxml.jackson.databind.JsonNode manifest) {
        shipments.refresh(manifest);
        return ResponseEntity.noContent().build();
    }

    private final ReferenceCacheService referenceCacheService;

    /**
     * PUT /internal/cache/thresholds — update threshold cache from Odoo sync.
     */
    @PutMapping("/thresholds")
    public ResponseEntity<Void> updateThresholds(@RequestBody List<Map<String, Object>> data) {
        referenceCacheService.updateThresholds(data);
        return ResponseEntity.noContent().build();
    }

    /**
     * PUT /internal/cache/lots — update lots cache from Odoo sync.
     */
    @PutMapping("/lots")
    public ResponseEntity<Void> updateLots(@RequestBody List<Map<String, Object>> data) {
        referenceCacheService.updateLots(data);
        return ResponseEntity.noContent().build();
    }

    /**
     * PUT /internal/cache/locations — update locations cache from Odoo sync.
     */
    @PutMapping("/locations")
    public ResponseEntity<Void> updateLocations(@RequestBody List<Map<String, Object>> data) {
        referenceCacheService.updateLocations(data);
        return ResponseEntity.noContent().build();
    }

    /**
     * GET /internal/cache/thresholds — read current threshold cache.
     */
    @GetMapping("/thresholds")
    public ResponseEntity<List<Map<String, Object>>> getThresholds() {
        return ResponseEntity.ok(referenceCacheService.getThresholds());
    }

    /**
     * GET /internal/cache/lots — read current lots cache.
     */
    @GetMapping("/lots")
    public ResponseEntity<List<Map<String, Object>>> getLots() {
        return ResponseEntity.ok(referenceCacheService.getLots());
    }

    /**
     * GET /internal/cache/locations — read current locations cache.
     */
    @GetMapping("/locations")
    public ResponseEntity<List<Map<String, Object>>> getLocations() {
        return ResponseEntity.ok(referenceCacheService.getLocations());
    }
}
