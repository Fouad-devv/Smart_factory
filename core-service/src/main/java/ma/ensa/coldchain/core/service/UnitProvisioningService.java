package ma.ensa.coldchain.core.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import ma.ensa.coldchain.core.model.ColdUnit;
import ma.ensa.coldchain.core.model.Sensor;
import ma.ensa.coldchain.core.repository.SensorRepository;
import ma.ensa.coldchain.core.repository.ColdUnitRepository;
import ma.ensa.coldchain.core.repository.SiteRepository;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

@Service
@Slf4j
@RequiredArgsConstructor
public class UnitProvisioningService {
    private final ColdUnitRepository units;
    private final SiteRepository sites;
    private final SensorRepository sensors;
    private final KeycloakAdminService keycloak;
    private final UnitAssignmentQueue assignments;
    private final JdbcTemplate db;
    private final AuditLogService audit;

    public record NewUnit(String unitCode, String name, String unitType, Long siteId, Double targetTemp,
                          Set<String> assigneeIds) {}

    @Transactional
    public ColdUnit create(NewUnit input, String actor) {
        String code = Objects.toString(input.unitCode(), "").trim();
        String name = Objects.toString(input.name(), "").trim();
        if (!code.matches("[A-Za-z0-9][A-Za-z0-9._-]{0,49}") || name.isEmpty() || name.length() > 255)
            throw bad("Enter a valid unit code and name.");
        if (input.unitType() == null || !Set.of("vehicle","refrigerator","freezer","controlled_room").contains(input.unitType()))
            throw bad("Choose a valid unit type.");
        if (input.targetTemp() == null || !Double.isFinite(input.targetTemp()) || input.siteId() == null)
            throw bad("Select a site and enter a target temperature.");
        var site = sites.findById(input.siteId()).orElseThrow(() -> bad("Unknown site."));
        assignments.lock();
        if (units.codeInUse(code))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That unit code already exists.");
        var selected = new HashSet<>(input.assigneeIds() == null ? Set.<String>of() : input.assigneeIds());
        String eligibleRole = input.unitType().equals("vehicle") ? "DRIVER" : "OPERATOR";
        var recipients = new HashMap<String, String>();
        for (var user : keycloak.listKeycloakUsers()) {
            String id = (String) user.get("id"), role = (String) user.get("role");
            boolean chosen = selected.remove(id);
            if (chosen && (!eligibleRole.equals(role) || !Boolean.TRUE.equals(user.get("enabled"))))
                throw bad("A selected account is no longer eligible for this unit.");
            if (chosen || Set.of("ADMIN","MANAGER","QUALITY_MANAGER").contains(role)) recipients.put(id, role);
        }
        if (!selected.isEmpty()) throw bad("A selected account no longer exists.");
        var unit = units.saveAndFlush(ColdUnit.builder().unitCode(code).name(name).site(site)
                .unitType(input.unitType()).targetTemp(input.targetTemp()).status("OFFLINE").build());
        db.update("""
                INSERT INTO reporting.dim_unit(unit_id,unit_code,name,unit_type,target_temp,site_id)
                VALUES(?,?,?,?,?,?)
                """,unit.getId(),code,name,input.unitType(),input.targetTemp(),site.getId());
        recipients.forEach((id, role) -> assignments.add(id, role, code));
        audit.log("UNIT_CREATED","UNIT",String.valueOf(unit.getId()),actor,"Created " + code + "; selected accounts: " + input.assigneeIds());
        return unit;
    }

    @Transactional
    public Sensor activate(long unitId, String actor) {
        var unit = units.findLockedById(unitId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown unit."));
        var probes = sensors.findByUnit_Id(unitId);
        for (var probe : probes) {
            if (probe.isSimulatorManaged()) return probe;
        }
        if (!probes.isEmpty() || !"OFFLINE".equalsIgnoreCase(unit.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only an offline unit without sensors can be activated.");

        var sensor = sensors.save(Sensor.builder().sensorCode("SIM-" + UUID.randomUUID())
                .sensorType("TEMPERATURE_HUMIDITY").unit(unit).simulatorManaged(true).build());
        audit.log("UNIT_ACTIVATED", "UNIT", String.valueOf(unitId), actor,
                "Provisioned simulated sensor " + sensor.getSensorCode() + " for " + unit.getUnitCode());
        return sensor;
    }

    @Transactional
    public void delete(long unitId, String actor) {
        assignments.lock();
        var unit = units.findLockedById(unitId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown unit."));
        String code = unit.getUnitCode();
        var users = keycloak.listKeycloakUsers();
        db.update("UPDATE cold_unit SET deleted_at=now() WHERE id=?", unitId);
        db.update("DELETE FROM pending_unit_assignment WHERE unit_code=?", code);
        for (var user : users) {
            if (((List<?>) user.get("assignedUnits")).contains(code)) {
                assignments.add((String) user.get("id"), (String) user.get("role"), code);
            }
        }
        db.update("UPDATE push_token SET assigned_units=array_remove(assigned_units, ?) WHERE ?=ANY(assigned_units)", code, code);
        audit.log("UNIT_DELETED", "UNIT", String.valueOf(unitId), actor, "Deleted " + code + " (" + unit.getName() + ")");
    }

    @Scheduled(fixedDelay = 15000)
    public boolean syncAssignments() {
        boolean complete = true;
        for (String id : assignments.pendingUsers()) {
            try {
                keycloak.applyPendingUnitAssignments(id);
            } catch (RuntimeException e) {
                complete = false;
                log.warn("Unit assignment sync for {} will retry: {}", id, e.getClass().getSimpleName());
            }
        }
        return complete;
    }

    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
