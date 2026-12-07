package ma.ensa.coldchain.odoosync.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import ma.ensa.coldchain.odoosync.client.OdooJsonRpcClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OdooSyncServiceTest {

    @Mock
    private OdooJsonRpcClient rpc;

    @InjectMocks
    private OdooSyncService sut;

    private final ObjectMapper mapper = new ObjectMapper();

    // ── fetchThresholdProfiles ────────────────────────────────

    @Test
    void fetchThresholdProfiles_returnsListFromRpc() {
        ArrayNode rows = mapper.createArrayNode();
        ObjectNode row = mapper.createObjectNode();
        row.put("id", 1);
        row.put("name", "Insulin");
        row.put("temp_min", 2.0);
        row.put("temp_max", 8.0);
        rows.add(row);

        when(rpc.searchRead(eq("product.template"), any(), any())).thenReturn(rows);

        List<Map<String, Object>> result = sut.fetchThresholdProfiles();

        assertThat(result).hasSize(1);
        assertThat(result.get(0)).containsEntry("name", "Insulin");
        verify(rpc).searchRead(eq("product.template"), any(), any());
    }

    @Test
    void fetchThresholdProfiles_returnsEmptyListWhenRpcReturnsNull() {
        when(rpc.searchRead(eq("product.template"), any(), any())).thenReturn(null);

        List<Map<String, Object>> result = sut.fetchThresholdProfiles();

        assertThat(result).isEmpty();
    }

    // ── fetchColdLocations ───────────────────────────────────

    @Test
    void fetchColdLocations_returnsLocations() {
        ArrayNode rows = mapper.createArrayNode();
        ObjectNode loc = mapper.createObjectNode();
        loc.put("id", 10);
        loc.put("cold_unit_code", "CF-A");
        rows.add(loc);

        when(rpc.searchRead(eq("stock.location"), any(), any())).thenReturn(rows);

        List<Map<String, Object>> result = sut.fetchColdLocations();

        assertThat(result).hasSize(1);
        assertThat(result.get(0)).containsEntry("cold_unit_code", "CF-A");
    }

    // ── recordExcursion ──────────────────────────────────────

    @Test
    void recordExcursion_createsExcursionAndLinksLots() {
        when(rpc.create(eq("cold.excursion"), any())).thenReturn(42);

        Map<String, Object> payload = Map.of(
            "unit_code", "CF-A",
            "started_at", "2026-01-01T10:00:00Z",
            "ended_at",   "2026-01-01T12:00:00Z",
            "max_temp",   12.5,
            "mkt",        9.8,
            "lot_ids",    List.of(1, 2, 3)
        );

        int id = sut.recordExcursion(payload);

        assertThat(id).isEqualTo(42);
        verify(rpc).create(eq("cold.excursion"), any());
        // Should write lot links
        verify(rpc).write(eq("cold.excursion"), eq(List.of(42)), any());
    }

    @Test
    void recordExcursion_skipsLotLinkWhenNoLots() {
        when(rpc.create(eq("cold.excursion"), any())).thenReturn(99);

        Map<String, Object> payload = Map.of(
            "unit_code",  "CF-B",
            "started_at", "2026-01-02T08:00:00Z",
            "ended_at",   "2026-01-02T09:00:00Z",
            "max_temp",   11.0,
            "mkt",        10.0
        );

        int id = sut.recordExcursion(payload);

        assertThat(id).isEqualTo(99);
        verify(rpc, never()).write(eq("cold.excursion"), any(), any());
    }

    // ── quarantineLots ───────────────────────────────────────

    @Test
    void quarantineLots_writesStatusAndLocation() {
        ArrayNode locs = mapper.createArrayNode();
        ObjectNode loc = mapper.createObjectNode();
        loc.put("id", 55);
        loc.put("complete_name", "Quarantine");
        locs.add(loc);

        when(rpc.searchRead(eq("stock.location"), any(), any())).thenReturn(locs);

        sut.quarantineLots(List.of(10, 11), "Temperature excursion");

        verify(rpc).write(eq("stock.lot"), eq(List.of(10, 11)),
            argThat(m -> "in_review".equals(m.get("quality_status"))
                      && Integer.valueOf(55).equals(m.get("location_id"))));
    }

    @Test
    void quarantineLots_doesNothingForEmptyList() {
        sut.quarantineLots(List.of(), "reason");
        verifyNoInteractions(rpc);
    }

    @Test
    void quarantineLots_logsErrorWhenQuarantineLocationMissing() {
        when(rpc.searchRead(eq("stock.location"), any(), any())).thenReturn(mapper.createArrayNode());

        // Should not throw — just logs an error
        sut.quarantineLots(List.of(1, 2), "test");

        verify(rpc, never()).write(any(), any(), any());
    }

    // ── applyQualityDecision ─────────────────────────────────

    @Test
    void applyQualityDecision_writesDecisionToLot() {
        sut.applyQualityDecision(7, "released", "All within limits", "subject-7", "quality-manager");
        verify(rpc).callModel("stock.lot", "apply_authenticated_quality_decision",
                List.of(List.of(7), "released", "All within limits", "subject-7", "quality-manager"), Map.of());
    }

    // ── updateExpirationDate ─────────────────────────────────

    @Test
    void updateExpirationDate_writesNewDateToLot() {
        sut.updateExpirationDate(3, "2026-06-30");

        verify(rpc).write(eq("stock.lot"), eq(List.of(3)),
            argThat(m -> "2026-06-30".equals(m.get("expiration_date"))));
    }

    // ── createMaintenanceRequest ─────────────────────────────

    @Test
    void createMaintenanceRequest_createsCorrectiveRequest() {
        when(rpc.create(eq("maintenance.request"), any())).thenReturn(100);

        Map<String, Object> payload = Map.of(
            "unit_code",        "CF-A",
            "equipment_name",   "Cold Room A",
            "odoo_equipment_id", 20
        );

        int id = sut.createMaintenanceRequest(payload);

        assertThat(id).isEqualTo(100);
        verify(rpc).create(eq("maintenance.request"),
            argThat(m -> "corrective".equals(m.get("maintenance_type"))
                      && Integer.valueOf(20).equals(m.get("equipment_id"))));
    }
}
