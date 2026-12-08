package ma.ensa.coldchain.core.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.repository.ColdUnitRepository;
import ma.ensa.coldchain.core.model.ColdUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class KeycloakAdminService {

    @Value("${keycloak.admin.url}")   private String keycloakUrl;
    @Value("${keycloak.admin.realm}") private String realm;
    @Value("${keycloak.admin.username}") private String adminUsername;
    @Value("${keycloak.admin.password}") private String adminPassword;

    private final ColdUnitRepository units;
    private final UnitAssignmentQueue assignments;
    private final RestTemplate rest = new RestTemplate();
    private final ObjectMapper  mapper = new ObjectMapper();

    private static final List<String> APP_ROLES =
        List.of("ADMIN", "QUALITY_MANAGER", "OPERATOR", "DRIVER", "MANAGER");

    private String cachedToken;
    private long   tokenExpiresAt;

    // ── Admin token ──────────────────────────────────────────────────────────

    private String getAdminToken() {
        if (cachedToken != null && System.currentTimeMillis() < tokenExpiresAt - 10_000) {
            return cachedToken;
        }
        String url = keycloakUrl + "/realms/master/protocol/openid-connect/token";
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("grant_type", "password");
        body.add("client_id", "admin-cli");
        body.add("username", adminUsername);
        body.add("password", adminPassword);

        @SuppressWarnings("unchecked")
        Map<String, Object> resp = rest.postForObject(url, new HttpEntity<>(body, headers), Map.class);
        if (resp == null) throw new RuntimeException("Failed to obtain Keycloak admin token");

        cachedToken = (String) resp.get("access_token");
        int expiresIn = (int) resp.getOrDefault("expires_in", 60);
        tokenExpiresAt = System.currentTimeMillis() + expiresIn * 1000L;
        return cachedToken;
    }

    private HttpHeaders authHeaders() {
        HttpHeaders h = new HttpHeaders();
        h.setBearerAuth(getAdminToken());
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }

    private String usersUrl() {
        return keycloakUrl + "/admin/realms/" + realm + "/users";
    }

    // ── User CRUD ────────────────────────────────────────────────────────────

    private List<String> resolveUnits(String role, List<String> selection) {
        if (role == null || !APP_ROLES.contains(role)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a valid role.");
        }
        var catalogue = units.findAll();
        if (!role.equals("DRIVER") && !role.equals("OPERATOR")) {
            return catalogue.stream().map(ColdUnit::getUnitCode).sorted().toList();
        }
        boolean driver = role.equals("DRIVER");
        if (selection == null || selection.isEmpty() || (driver && selection.size() != 1)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    driver ? "Choose one truck." : "Choose at least one stationary unit.");
        }
        var eligible = catalogue.stream().filter(unit -> {
            boolean truck = "vehicle".equalsIgnoreCase(unit.getUnitType()) || "truck".equalsIgnoreCase(unit.getUnitType());
            return driver == truck;
        }).map(ColdUnit::getUnitCode).toList();
        if (!eligible.containsAll(selection)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose existing units eligible for this role.");
        }
        return selection.stream().distinct().sorted().toList();
    }

    // Declare the assignment as an admin-managed, multivalued attribute on existing realms as well.
    @SuppressWarnings("unchecked")
    private synchronized void ensureAssignmentProfile() {
        String url = usersUrl() + "/profile";
        Map<String, Object> profile = rest.exchange(url, HttpMethod.GET,
                new HttpEntity<>(authHeaders()), Map.class).getBody();
        List<Map<String, Object>> attributes = (List<Map<String, Object>>) profile.get("attributes");
        var attribute = attributes.stream().filter(a -> "assigned_units".equals(a.get("name")))
                .findFirst().orElseGet(() -> {
                    Map<String, Object> entry = new HashMap<>();
                    entry.put("name", "assigned_units");
                    attributes.add(entry);
                    return entry;
                });
        var permissions = Map.of("view", List.of("admin"), "edit", List.of("admin"));
        if (Boolean.TRUE.equals(attribute.get("multivalued")) && permissions.equals(attribute.get("permissions"))) return;
        attribute.put("permissions", permissions);
        attribute.put("multivalued", true);
        rest.put(url, new HttpEntity<>(profile, authHeaders()));
    }

    private void includeAssignments(Map<String, Object> user) {
        Object attributes = user.get("attributes");
        Object assigned = attributes instanceof Map<?, ?> values ? values.get("assigned_units") : null;
        user.put("assignedUnits", assigned instanceof List<?> ? assigned : List.of());
    }

    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> listKeycloakUsers() {
        List<Map<String, Object>> users = new ArrayList<>();
        final int pageSize = 200;
        while (true) {
            var resp = rest.exchange(usersUrl() + "?first=" + users.size() + "&max=" + pageSize,
                    HttpMethod.GET, new HttpEntity<>(authHeaders()), List.class);
            List<Map<String, Object>> page = Objects.requireNonNull(resp.getBody());
            users.addAll(page);
            if (page.size() < pageSize) break;
        }

        for (Map<String, Object> user : users) {
            String id = (String) user.get("id");
            user.put("role", getPrimaryRole(id));
            includeAssignments(user);
        }
        return users;
    }

    @Transactional
    public String createKeycloakUser(String username, String email,
                                     String firstName, String lastName, String role, List<String> selection) {
        assignments.lock();
        var assigned = resolveUnits(role, selection);
        ensureAssignmentProfile();
        Map<String, Object> payload = new HashMap<>();
        payload.put("attributes", Map.of("assigned_units", assigned));
        payload.put("username", username);
        payload.put("email", email);
        payload.put("firstName", firstName);
        payload.put("lastName", lastName);
        payload.put("enabled", true);
        payload.put("requiredActions", List.of("UPDATE_PASSWORD"));

        try {
            ResponseEntity<Void> resp = rest.exchange(
                usersUrl(), HttpMethod.POST,
                new HttpEntity<>(payload, authHeaders()), Void.class);

            String location = resp.getHeaders().getFirst("Location");
            if (location == null) throw new RuntimeException("User created but no Location header returned");
            String userId = location.substring(location.lastIndexOf('/') + 1);

            try {
                assignRole(userId, role);
            } catch (RuntimeException e) {
                deleteKeycloakUser(userId);
                throw e;
            }
            return userId;
        } catch (HttpClientErrorException e) {
            String msg = extractKeycloakError(e);
            throw new ResponseStatusException(e.getStatusCode(), msg);
        }
    }

    private String extractKeycloakError(HttpClientErrorException e) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> body = mapper.readValue(e.getResponseBodyAsString(), Map.class);
            Object errMsg = body.get("errorMessage");
            if (errMsg != null) return errMsg.toString();
        } catch (Exception ignored) {}
        return e.getMessage();
    }

    @Transactional
    public void updateKeycloakUser(String userId, String email,
                                   String firstName, String lastName,
                                   String role, boolean enabled, List<String> selection) {
        assignments.lock();
        if (selection == null) applyPendingUnitAssignments(userId);
        ensureAssignmentProfile();
        var existing = getKeycloakUser(userId);
        @SuppressWarnings("unchecked")
        var stored = (List<String>) existing.get("assignedUnits");
        var assigned = resolveUnits(role, selection == null && role != null && role.equals(existing.get("role")) ? stored : selection);
        @SuppressWarnings("unchecked")
        var attributes = new HashMap<>((Map<String, Object>) existing.getOrDefault("attributes", Map.of()));
        attributes.put("assigned_units", assigned);
        Map<String, Object> payload = new HashMap<>();
        payload.put("email", email);
        payload.put("firstName", firstName);
        payload.put("lastName", lastName);
        payload.put("enabled", enabled);
        payload.put("attributes", attributes);

        String url = usersUrl() + "/" + userId;
        if (!role.equals(existing.get("role"))) {
            // Keycloak exposes role mappings and user attributes as separate resources.
            // Prevent login with a partially updated role/scope if either call fails.
            rest.put(url, new HttpEntity<>(Map.of("enabled", false), authHeaders()));
            updateRole(userId, role);
        }
        rest.put(url, new HttpEntity<>(payload, authHeaders()));
        assignments.updateDeviceAssignments(userId, assigned);
        assignments.clear(userId);
    }

    @Transactional
    public void deleteKeycloakUser(String userId) {
        assignments.lock();
        assignments.clear(userId);
        rest.exchange(usersUrl() + "/" + userId, HttpMethod.DELETE,
            new HttpEntity<>(authHeaders()), Void.class);
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> getKeycloakUser(String userId) {
        ResponseEntity<Map> resp = rest.exchange(
            usersUrl() + "/" + userId, HttpMethod.GET,
            new HttpEntity<>(authHeaders()), Map.class);
        Map<String, Object> user = new HashMap<>(resp.getBody() != null ? resp.getBody() : Map.of());
        user.put("role", getPrimaryRole(userId));
        includeAssignments(user);
        return user;
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public void applyPendingUnitAssignments(String id) {
        assignments.lock();
        Map<String, Object> user;
        try {
            user = getKeycloakUser(id);
        } catch (HttpClientErrorException.NotFound removed) {
            assignments.clear(id);
            return;
        }
        String role = (String) user.get("role");
        var additions = assignments.codes(id, role);
        var removals = assignments.deletedCodes(id);
        if (!additions.isEmpty() || !removals.isEmpty()) {
            var codes = new TreeSet<>((List<String>) user.get("assignedUnits"));
            codes.removeAll(removals);
            List<String> result;
            if ("DRIVER".equals(role)) {
                result = additions.isEmpty() ? List.copyOf(codes) : List.of(additions.getLast());
            } else if ("OPERATOR".equals(role)) {
                codes.addAll(additions);
                result = List.copyOf(codes);
            } else {
                result = resolveUnits(role, List.of());
            }
            ensureAssignmentProfile();
            var attributes = new HashMap<>((Map<String, Object>) user.getOrDefault("attributes", Map.of()));
            attributes.put("assigned_units", result);
            // Keycloak processes a profile update as a replacement, including standard fields.
            var profile = new HashMap<String, Object>();
            for (String field : List.of("username", "firstName", "lastName", "email", "emailVerified")) {
                if (user.containsKey(field)) profile.put(field, user.get(field));
            }
            profile.put("attributes", attributes);
            rest.put(usersUrl() + "/" + id, new HttpEntity<>(profile, authHeaders()));
            assignments.updateDeviceAssignments(id, result);
        }
        assignments.clear(id);
    }

    // ── Password ─────────────────────────────────────────────────────────────

    public String setPassword(String userId, String password, boolean temporary) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("type", "password");
        payload.put("value", password);
        payload.put("temporary", temporary);
        rest.exchange(usersUrl() + "/" + userId + "/reset-password",
            HttpMethod.PUT, new HttpEntity<>(payload, authHeaders()), Void.class);
        return password;
    }

    public static String generateTempPassword() {
        SecureRandom rng = new SecureRandom();
        String upper   = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        String lower   = "abcdefghijklmnopqrstuvwxyz";
        String digits  = "0123456789";
        String special = "!@#$%&*";
        String all     = upper + lower + digits + special;

        char[] pwd = new char[12];
        pwd[0] = upper.charAt(rng.nextInt(upper.length()));
        pwd[1] = lower.charAt(rng.nextInt(lower.length()));
        pwd[2] = digits.charAt(rng.nextInt(digits.length()));
        pwd[3] = special.charAt(rng.nextInt(special.length()));
        for (int i = 4; i < 12; i++) pwd[i] = all.charAt(rng.nextInt(all.length()));

        // Fisher-Yates shuffle
        for (int i = 11; i > 0; i--) {
            int j = rng.nextInt(i + 1);
            char t = pwd[i]; pwd[i] = pwd[j]; pwd[j] = t;
        }
        return new String(pwd);
    }

    // ── Role helpers ─────────────────────────────────────────────────────────

    @SuppressWarnings("unchecked")
    private String getPrimaryRole(String userId) {
        ResponseEntity<List> resp = rest.exchange(
            usersUrl() + "/" + userId + "/role-mappings/realm",
            HttpMethod.GET, new HttpEntity<>(authHeaders()), List.class);
        List<Map<String, Object>> roles = resp.getBody() != null ? resp.getBody() : List.of();
        return roles.stream()
            .map(r -> (String) r.get("name"))
            .filter(APP_ROLES::contains)
            .findFirst()
            .orElse("");
    }

    private void assignRole(String userId, String roleName) {
        Map<String, Object> roleRep = getRoleRepresentation(roleName);
        if (roleRep == null) throw new IllegalStateException("Keycloak role unavailable: " + roleName);
        rest.exchange(usersUrl() + "/" + userId + "/role-mappings/realm",
            HttpMethod.POST, new HttpEntity<>(List.of(roleRep), authHeaders()), Void.class);
    }

    private void updateRole(String userId, String newRole) {
        // Remove existing app roles then assign new one
        List<Map<String, Object>> toRemove = new ArrayList<>();
        for (String r : APP_ROLES) {
            Map<String, Object> rep = getRoleRepresentation(r);
            if (rep != null) toRemove.add(rep);
        }
        if (!toRemove.isEmpty()) {
            rest.exchange(usersUrl() + "/" + userId + "/role-mappings/realm",
                HttpMethod.DELETE, new HttpEntity<>(toRemove, authHeaders()), Void.class);
        }
        assignRole(userId, newRole);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> getRoleRepresentation(String roleName) {
        try {
            String url = keycloakUrl + "/admin/realms/" + realm + "/roles/" + roleName;
            ResponseEntity<Map> resp = rest.exchange(url, HttpMethod.GET,
                new HttpEntity<>(authHeaders()), Map.class);
            return resp.getBody();
        } catch (Exception e) {
            log.warn("Role {} not found in Keycloak: {}", roleName, e.getMessage());
            return null;
        }
    }

    // ── Theme ────────────────────────────────────────────────────────────────

    public void applyRealmTheme(String themeName) {
        String url = keycloakUrl + "/admin/realms/" + realm;
        Map<String, Object> payload = new HashMap<>();
        payload.put("loginTheme",   themeName);
        payload.put("emailTheme",   themeName);
        rest.exchange(url, HttpMethod.PUT, new HttpEntity<>(payload, authHeaders()), Void.class);
        log.info("[Keycloak] Applied theme '{}' to realm '{}'", themeName, realm);
    }
}
