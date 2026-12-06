package ma.ensa.coldchain.core.controller;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.service.AuditLogService;
import ma.ensa.coldchain.core.service.EmailService;
import ma.ensa.coldchain.core.service.KeycloakAdminService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/users")
@RequiredArgsConstructor
public class AdminUserController {

    private final KeycloakAdminService keycloak;
    private final EmailService         emailService;
    private final AuditLogService      audit;

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> listUsers() {
        return ResponseEntity.ok(keycloak.listKeycloakUsers());
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> createUser(
            @RequestBody Map<String, String> body,
            HttpServletRequest request) {

        String username  = body.get("username");
        String email     = body.get("email");
        String firstName = body.get("firstName");
        String lastName  = body.get("lastName");
        String role      = body.get("role");

        String tempPassword = KeycloakAdminService.generateTempPassword();
        String userId = keycloak.createKeycloakUser(username, email, firstName, lastName, role);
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
            @RequestBody Map<String, Object> body,
            HttpServletRequest request) {

        String  email     = (String)  body.get("email");
        String  firstName = (String)  body.get("firstName");
        String  lastName  = (String)  body.get("lastName");
        String  role      = (String)  body.get("role");
        boolean enabled   = body.containsKey("enabled") ? Boolean.TRUE.equals(body.get("enabled")) : true;

        keycloak.updateKeycloakUser(id, email, firstName, lastName, role, enabled);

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
