package ma.ensa.coldchain.core.controller;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.service.AuditLogService;
import ma.ensa.coldchain.core.service.EmailService;
import ma.ensa.coldchain.core.service.KeycloakAdminService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;


import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/users")
@RequiredArgsConstructor
public class AdminUserController {

    private final KeycloakAdminService keycloak;
    private final EmailService         emailService;
    private final AuditLogService      audit;

    public record UserInput(String username, String email, String firstName, String lastName,
                            String role, Boolean enabled, List<String> assignedUnits) {}

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> listUsers() {
        return ResponseEntity.ok(keycloak.listKeycloakUsers());
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> createUser(
            @RequestBody UserInput body,
            HttpServletRequest request) {

        String username  = body.username();
        String email     = body.email();
        String firstName = body.firstName();
        String lastName  = body.lastName();
        String role      = body.role();

        String tempPassword = KeycloakAdminService.generateTempPassword();
        String userId = keycloak.createKeycloakUser(username, email, firstName, lastName, role, body.assignedUnits());
        keycloak.setPassword(userId, tempPassword, true);
        emailService.sendUserInvitation(email, firstName, username, tempPassword);

        audit.log("USER_CREATED", "USER", userId,
            audit.extractUsername(request),
            "Created user: " + username + " (" + role + ")");

        return ResponseEntity.ok(keycloak.getKeycloakUser(userId));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Map<String, Object>> updateUser(
            @PathVariable String id,
            @RequestBody UserInput body,
            HttpServletRequest request) {

        String  email     = body.email();
        String  firstName = body.firstName();
        String  lastName  = body.lastName();
        String  role      = body.role();
        boolean enabled   = !Boolean.FALSE.equals(body.enabled());

        keycloak.updateKeycloakUser(id, email, firstName, lastName, role, enabled, body.assignedUnits());

        audit.log("USER_UPDATED", "USER", id,
            audit.extractUsername(request),
            "Updated user id=" + id + " role=" + role + " enabled=" + enabled);

        return ResponseEntity.ok(keycloak.getKeycloakUser(id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteUser(
            @PathVariable String id,
            HttpServletRequest request) {

        audit.log("USER_DELETED", "USER", id,
            audit.extractUsername(request),
            "Deleted user id=" + id);

        keycloak.deleteKeycloakUser(id);
        return ResponseEntity.noContent().build();
    }
}
