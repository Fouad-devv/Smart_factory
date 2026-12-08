package ma.ensa.coldchain.odoosync.service;

import com.fasterxml.jackson.databind.JsonNode;
import ma.ensa.coldchain.odoosync.client.OdooJsonRpcClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.*;

/**
 * Business-level Odoo operations.
 * All Odoo communication is isolated here — no other service calls Odoo directly.
 */
@Service
public class OdooSyncService {

    private static final Logger log = LoggerFactory.getLogger(OdooSyncService.class);

    private final OdooJsonRpcClient rpc;

    public OdooSyncService(OdooJsonRpcClient rpc) {
        this.rpc = rpc;
    }

    // ── Reference data reads ──────────────────────────────────

    /**
     * Fetch all products that have temperature thresholds configured.
     * Returns list of {id, name, temp_min, temp_max, max_excursion_min, q10_factor}.
     */
    public JsonNode shipmentManifest() {
        return rpc.callModel("cold.excursion", "monitoring_manifest", List.of(), Map.of());
    }

    public int applyPreventiveMaintenance(Map<String, Object> event) {
        return rpc.callModel("maintenance.request", "apply_compressor_warning", List.of(event), Map.of()).asInt();
    }

    public int applyShipmentExposure(Map<String, Object> event) {
        return rpc.callModel("cold.excursion", "apply_shipment_exposure", List.of(event), Map.of()).asInt();
    }

    public List<Map<String, Object>> fetchThresholdProfiles() {
        JsonNode rows = rpc.searchRead(
            "product.template",
            List.of(List.of("temp_min", "!=", false)),
            List.of("id", "name", "temp_min", "temp_max", "max_excursion_min", "q10_factor")
        );
        return jsonArrayToList(rows);
    }

    /**
     * Fetch all stock lots present at cold-unit locations.
     * Returns list of {id, name, product_id, location_id, expiration_date}.
     */
    public List<Map<String, Object>> fetchLotsAtColdLocations() {
        JsonNode rows = rpc.searchRead(
            "stock.lot",
            List.of(List.of("location_id.is_cold_unit", "=", true)),
            List.of("id", "name", "product_id", "location_id", "quality_status",
                    "expiration_date", "excursion_count", "total_shelf_life_lost_h")
        );
        return jsonArrayToList(rows);
    }

    /**
     * Fetch all stock locations marked as cold units.
     */
    public List<Map<String, Object>> fetchColdLocations() {
        JsonNode rows = rpc.searchRead(
            "stock.location",
            List.of(List.of("is_cold_unit", "=", true)),
            List.of("id", "complete_name", "is_cold_unit", "cold_unit_code")
        );
        return jsonArrayToList(rows);
    }

    // ── Excursion write-back ──────────────────────────────────

    /**
     * Record a closed excursion on the affected lots in Odoo.
     * Creates a cold.excursion record and links it to impacted lots.
     */
    public int recordExcursion(Map<String, Object> excursionPayload) {
        log.info("Recording excursion in Odoo: unit={}, lots={}",
            excursionPayload.get("unit_code"), excursionPayload.get("lot_ids"));

        Map<String, Object> values = new LinkedHashMap<>();
        values.put("unit_code",       excursionPayload.get("unit_code"));
        values.put("start",           excursionPayload.get("started_at"));
        values.put("end",             excursionPayload.get("ended_at"));
        values.put("max_temp",        excursionPayload.get("max_temp"));
        values.put("mkt",             excursionPayload.get("mkt"));
        values.put("shelf_life_lost_h", excursionPayload.getOrDefault("shelf_life_lost_h", 0.0));

        @SuppressWarnings("unchecked")
        List<Integer> lotIds = (List<Integer>) excursionPayload.getOrDefault("lot_ids", List.of());

        int excursionId = rpc.create("cold.excursion", values);

        // Link excursion to each lot
        if (!lotIds.isEmpty()) {
            rpc.write("cold.excursion", List.of(excursionId),
                Map.of("lot_ids", List.of(List.of(4, lotIds))));
        }

        log.info("Created cold.excursion id={} in Odoo", excursionId);
        return excursionId;
    }

    /**
     * Move impacted lots to the Quarantine location.
     */
    public void quarantineLots(List<Integer> lotIds, String reason) {
        if (lotIds.isEmpty()) return;
        log.info("Moving {} lots to quarantine: {}", lotIds.size(), reason);

        // Fetch Quarantine location id
        JsonNode locs = rpc.searchRead(
            "stock.location",
            List.of(List.of("complete_name", "ilike", "Quarantine")),
            List.of("id", "complete_name")
        );
        if (locs == null || locs.isEmpty()) {
            log.error("Quarantine location not found in Odoo — cannot quarantine lots");
            return;
        }
        int quarantineLocationId = locs.get(0).get("id").asInt();

        // Update quality_status and location for each lot
        rpc.write("stock.lot", lotIds, Map.of(
            "quality_status", "in_review",
            "location_id",    quarantineLocationId,
            "quarantine_reason", reason
        ));

        log.info("Lots {} moved to quarantine (location {})", lotIds, quarantineLocationId);
    }

    /**
     * Create a corrective maintenance request on the failed equipment.
     */
    public int createMaintenanceRequest(Map<String, Object> payload) {
        log.info("Creating maintenance request for equipment: {}", payload.get("equipment_name"));

        Map<String, Object> values = new LinkedHashMap<>();
        values.put("name",         "Excursion — " + payload.get("unit_code"));
        values.put("description",  payload.getOrDefault("description",
            "Cold chain excursion detected. Automatic maintenance request."));
        values.put("maintenance_type", "corrective");
        values.put("priority",     "2");

        // Link to the Odoo equipment if available
        if (payload.containsKey("odoo_equipment_id")) {
            values.put("equipment_id", payload.get("odoo_equipment_id"));
        }

        int requestId = rpc.create("maintenance.request", values);
        log.info("Created maintenance.request id={}", requestId);
        return requestId;
    }

    /**
     * Quality manager decision: release or reject a lot.
     */
    public void applyQualityDecision(int lotId, String decision, String reason, String subject, String username) {
        rpc.callModel("stock.lot", "apply_authenticated_quality_decision",
                List.of(List.of(lotId), decision, reason, subject, username), Map.of());
    }

    /**
     * Update a lot's expiration date after IA shelf-life estimation.
     */
    public void updateExpirationDate(int lotId, String newExpirationDate) {
        rpc.write("stock.lot", List.of(lotId),
            Map.of("expiration_date", newExpirationDate));
        log.info("Updated expiration_date for lot {} to {}", lotId, newExpirationDate);
    }

    // ── Lot lookup by barcode / name ─────────────────────────

    /**
     * Fetch a single lot by its name (which is also the barcode / QR value).
     * Returns a summary map or null when not found.
     */
    public Map<String, Object> fetchLotByName(String lotName) {
        JsonNode rows = rpc.searchRead(
            "stock.lot",
            List.of(List.of("name", "=", lotName)),
            List.of("id", "name", "product_id",
                    "quality_status", "location_id", "expiration_date", "excursion_count")
        );
        if (rows == null || rows.isEmpty()) return null;
        List<Map<String, Object>> list = jsonArrayToList(rows);
        if (list.isEmpty()) return null;
        Map<String, Object> lot = list.get(0);
        lot.put("qualityStatus", lot.get("quality_status"));
        lot.put("productName", displayName(lot.get("product_id")));
        lot.put("locationCode", displayName(lot.get("location_id")));
        lot.put("expirationDate", lot.get("expiration_date") instanceof String date ? date : null);
        lot.put("excursionCount", lot.get("excursion_count"));
        return lot;
    }

    private String displayName(Object relation) {
        return relation instanceof List<?> pair && pair.size() > 1 ? String.valueOf(pair.get(1)) : "";
    }

    // ── Helpers ───────────────────────────────────────────────

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> jsonArrayToList(JsonNode node) {
        if (node == null || !node.isArray()) return Collections.emptyList();
        List<Map<String, Object>> result = new ArrayList<>();
        node.forEach(n -> result.add((Map<String, Object>)
            new com.fasterxml.jackson.databind.ObjectMapper().convertValue(n, Map.class)));
        return result;
    }
}
