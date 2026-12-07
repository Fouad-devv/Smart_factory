package ma.ensa.coldchain.odoosync.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.util.List;
import java.util.Map;

/**
 * Pushes reference data (thresholds, lots, locations) to Core's cache endpoint
 * every 5 minutes so Core can operate without calling Odoo on every request.
 */
@Service
public class ReferenceSyncService {

    private static final Logger log = LoggerFactory.getLogger(ReferenceSyncService.class);

    private final OdooSyncService odooSyncService;
    private final RestTemplate restTemplate;

    @Value("${core.host:core}")
    private String coreHost;

    @Value("${core.port:8081}")
    private int corePort;

    public ReferenceSyncService(OdooSyncService odooSyncService) {
        this.odooSyncService = odooSyncService;
        this.restTemplate = new RestTemplate();
    }

    @Scheduled(fixedDelayString = "${reference.sync-ms:300000}", initialDelay = 2000)
    public void syncReferences() {
        log.info("[RefSync] Starting reference data sync to Core...");
        boolean anyFailure = false;

        try {
            put(coreUrl("/internal/cache/shipments"), odooSyncService.shipmentManifest());
        } catch (Exception e) {
            log.warn("Shipment manifest sync failed: {}", e.getMessage());
            anyFailure = true;
        }
        anyFailure |= !pushThresholds();
        anyFailure |= !pushLots();
        anyFailure |= !pushLocations();

        if (anyFailure) {
            log.warn("[RefSync] One or more sync operations failed — Core cache may be stale");
        } else {
            log.info("[RefSync] Reference data sync complete");
        }
    }

    private boolean pushThresholds() {
        try {
            List<Map<String, Object>> thresholds = odooSyncService.fetchThresholdProfiles();
            ResponseEntity<Void> response = put(coreUrl("/internal/cache/thresholds"), thresholds);
            log.info("[RefSync] Pushed {} threshold profiles (status={})", thresholds.size(), response.getStatusCode());
            return response.getStatusCode().is2xxSuccessful();
        } catch (RestClientException e) {
            log.error("[RefSync] Failed to push thresholds to Core: {}", e.getMessage());
            return false;
        } catch (Exception e) {
            log.error("[RefSync] Error fetching thresholds from Odoo: {}", e.getMessage());
            return false;
        }
    }

    private boolean pushLots() {
        try {
            List<Map<String, Object>> lots = odooSyncService.fetchLotsAtColdLocations();
            ResponseEntity<Void> response = put(coreUrl("/internal/cache/lots"), lots);
            log.info("[RefSync] Pushed {} lots (status={})", lots.size(), response.getStatusCode());
            return response.getStatusCode().is2xxSuccessful();
        } catch (RestClientException e) {
            log.error("[RefSync] Failed to push lots to Core: {}", e.getMessage());
            return false;
        } catch (Exception e) {
            log.error("[RefSync] Error fetching lots from Odoo: {}", e.getMessage());
            return false;
        }
    }

    private boolean pushLocations() {
        try {
            List<Map<String, Object>> locations = odooSyncService.fetchColdLocations();
            ResponseEntity<Void> response = put(coreUrl("/internal/cache/locations"), locations);
            log.info("[RefSync] Pushed {} cold locations (status={})", locations.size(), response.getStatusCode());
            return response.getStatusCode().is2xxSuccessful();
        } catch (RestClientException e) {
            log.error("[RefSync] Failed to push locations to Core: {}", e.getMessage());
            return false;
        } catch (Exception e) {
            log.error("[RefSync] Error fetching locations from Odoo: {}", e.getMessage());
            return false;
        }
    }

    private ResponseEntity<Void> put(String url, Object body) {
        return restTemplate.exchange(url, HttpMethod.PUT, new HttpEntity<>(body), Void.class);
    }

    private String coreUrl(String path) {
        return "http://" + coreHost + ":" + corePort + path;
    }
}
