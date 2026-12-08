package ma.ensa.coldchain.core.controller;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.model.Site;
import ma.ensa.coldchain.core.repository.SiteRepository;
import ma.ensa.coldchain.core.service.AuditLogService;
import ma.ensa.coldchain.core.service.UnitProvisioningService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/admin/units")
public class AdminUnitController {
    private final SiteRepository sites;
    private final UnitProvisioningService provisioning;
    private final AuditLogService audit;

    @GetMapping("/sites")
    public List<Site> sites() {
        return sites.findAll();
    }

    public record CreatedUnit(String unitCode, boolean assignmentsSynced) {}

    public record ActivatedUnit(String sensorCode) {}

    @PostMapping("/{id}/activate")
    public ActivatedUnit activate(@PathVariable long id, HttpServletRequest request) {
        return new ActivatedUnit(provisioning.activate(id, audit.extractUsername(request)).getSensorCode());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long id, HttpServletRequest request) {
        provisioning.delete(id, audit.extractUsername(request));
        provisioning.syncAssignments();
    }

    @PostMapping
    public ResponseEntity<CreatedUnit> create(@RequestBody UnitProvisioningService.NewUnit input, HttpServletRequest request) {
        var unit = provisioning.create(input, audit.extractUsername(request));
        return ResponseEntity.status(HttpStatus.CREATED).body(new CreatedUnit(unit.getUnitCode(), provisioning.syncAssignments()));
    }
}
