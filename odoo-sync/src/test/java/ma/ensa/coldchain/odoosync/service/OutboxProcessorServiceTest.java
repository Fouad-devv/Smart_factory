package ma.ensa.coldchain.odoosync.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import ma.ensa.coldchain.odoosync.model.PendingOdooAction;
import ma.ensa.coldchain.odoosync.model.PendingOdooAction.Status;
import ma.ensa.coldchain.odoosync.repository.PendingOdooActionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OutboxProcessorServiceTest {

    @Mock
    private PendingOdooActionRepository repo;

    @Mock
    private OdooSyncService odooSyncService;

    private OutboxProcessorService sut;

    private final ObjectMapper mapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        sut = new OutboxProcessorService(repo, odooSyncService, mapper);
        ReflectionTestUtils.setField(sut, "maxAttempts", 10);
    }

    // ── Happy path: RECORD_EXCURSION ─────────────────────────

    @Test
    void processOutbox_recordExcursion_markedDone() throws Exception {
        PendingOdooAction action = buildAction("RECORD_EXCURSION", Map.of(
            "unit_code", "CF-A",
            "started_at", "2026-01-01T10:00:00Z",
            "ended_at",   "2026-01-01T12:00:00Z",
            "max_temp",   12.5,
            "mkt",        9.8
        ));

        when(repo.findPendingDue(any())).thenReturn(List.of(action));

        sut.processOutbox();

        ArgumentCaptor<PendingOdooAction> saved = ArgumentCaptor.forClass(PendingOdooAction.class);
        verify(repo, atLeast(2)).save(saved.capture());
        PendingOdooAction last = saved.getAllValues().getLast();
        assertThat(last.getStatus()).isEqualTo(Status.DONE);
        verify(odooSyncService).recordExcursion(any());
    }

    // ── Happy path: QUARANTINE_LOTS ──────────────────────────

    @Test
    void processOutbox_quarantineLots_markedDone() throws Exception {
        PendingOdooAction action = buildAction("QUARANTINE_LOTS", Map.of(
            "lot_ids", List.of(1, 2),
            "reason",  "Excursion CF-A"
        ));

        when(repo.findPendingDue(any())).thenReturn(List.of(action));

        sut.processOutbox();

        ArgumentCaptor<PendingOdooAction> saved = ArgumentCaptor.forClass(PendingOdooAction.class);
        verify(repo, atLeast(2)).save(saved.capture());
        assertThat(saved.getAllValues().getLast().getStatus()).isEqualTo(Status.DONE);
        verify(odooSyncService).quarantineLots(eq(List.of(1, 2)), anyString());
    }

    // ── Legacy unsigned QUALITY_DECISION ────────────────────────

    @Test
    void processOutbox_unsignedQualityDecision_requiresResubmission() throws Exception {
        PendingOdooAction action = buildAction("QUALITY_DECISION", Map.of(
            "lot_id",   7,
            "decision", "released",
            "comment",  "Within limits"
        ));

        when(repo.findPendingDue(any())).thenReturn(List.of(action));

        sut.processOutbox();

        verifyNoInteractions(odooSyncService);
        assertThat(action.getStatus()).isEqualTo(Status.FAILED);
    }

    // ── Happy path: UPDATE_EXPIRATION ───────────────────────

    @Test
    void processOutbox_updateExpiration_markedDone() throws Exception {
        PendingOdooAction action = buildAction("UPDATE_EXPIRATION", Map.of(
            "lot_id",             3,
            "new_expiration_date", "2026-06-30"
        ));

        when(repo.findPendingDue(any())).thenReturn(List.of(action));

        sut.processOutbox();

        verify(odooSyncService).updateExpirationDate(3, "2026-06-30");
    }

    // ── Failure: retry with exponential back-off ─────────────

    @Test
    void processOutbox_onFailure_schedulesRetryWithBackoff() throws Exception {
        PendingOdooAction action = buildAction("RECORD_EXCURSION", Map.of(
            "unit_code", "CF-A",
            "started_at", "2026-01-01T10:00:00Z",
            "ended_at",   "2026-01-01T12:00:00Z",
            "max_temp",   12.5,
            "mkt",        9.8
        ));
        // This is the 2nd attempt: delay should be 2^2 = 4 minutes
        action.setAttempts(1);

        when(repo.findPendingDue(any())).thenReturn(List.of(action));
        doThrow(new RuntimeException("Odoo connection refused"))
            .when(odooSyncService).recordExcursion(any());

        sut.processOutbox();

        ArgumentCaptor<PendingOdooAction> saved = ArgumentCaptor.forClass(PendingOdooAction.class);
        verify(repo, atLeast(2)).save(saved.capture());
        PendingOdooAction last = saved.getAllValues().getLast();
        assertThat(last.getStatus()).isEqualTo(Status.PENDING);
        assertThat(last.getNextRetryAt()).isAfter(Instant.now().plusSeconds(3 * 60 - 5));
    }

    // ── Failure: permanently failed after maxAttempts ────────

    @Test
    void processOutbox_afterMaxAttempts_markedFailed() throws Exception {
        PendingOdooAction action = buildAction("RECORD_EXCURSION", Map.of(
            "unit_code", "CF-A",
            "started_at", "2026-01-01T10:00:00Z",
            "ended_at",   "2026-01-01T12:00:00Z",
            "max_temp",   12.5,
            "mkt",        9.8
        ));
        action.setAttempts(9); // 10th attempt is the last

        when(repo.findPendingDue(any())).thenReturn(List.of(action));
        doThrow(new RuntimeException("Odoo still down"))
            .when(odooSyncService).recordExcursion(any());

        sut.processOutbox();

        ArgumentCaptor<PendingOdooAction> saved = ArgumentCaptor.forClass(PendingOdooAction.class);
        verify(repo, atLeast(2)).save(saved.capture());
        assertThat(saved.getAllValues().getLast().getStatus()).isEqualTo(Status.FAILED);
    }

    // ── Empty queue: no processing ───────────────────────────

    @Test
    void processOutbox_emptyQueue_doesNothing() {
        when(repo.findPendingDue(any())).thenReturn(List.of());

        sut.processOutbox();

        verifyNoInteractions(odooSyncService);
        verify(repo, never()).save(any());
    }

    // ── Unknown action type: no exception ───────────────────

    @Test
    void processOutbox_unknownType_markedDoneWithoutError() throws Exception {
        PendingOdooAction action = buildAction("UNKNOWN_ACTION", Map.of("key", "value"));
        when(repo.findPendingDue(any())).thenReturn(List.of(action));

        sut.processOutbox();

        ArgumentCaptor<PendingOdooAction> saved = ArgumentCaptor.forClass(PendingOdooAction.class);
        verify(repo, atLeast(2)).save(saved.capture());
        // Unknown type still processed without exception — marked DONE
        assertThat(saved.getAllValues().getLast().getStatus()).isEqualTo(Status.DONE);
        verifyNoInteractions(odooSyncService);
    }

    // ── Helper ───────────────────────────────────────────────

    private PendingOdooAction buildAction(String type, Map<String, Object> payload) throws Exception {
        PendingOdooAction a = new PendingOdooAction();
        a.setType(type);
        a.setPayload(mapper.writeValueAsString(payload));
        a.setStatus(Status.PENDING);
        return a;
    }
}
