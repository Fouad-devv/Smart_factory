package ma.ensa.coldchain.core.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.util.*;

@Service
@Slf4j
public class KeycloakAdminService {

    @Value("${keycloak.admin.url}")   private String keycloakUrl;
    @Value("${keycloak.admin.realm}") private String realm;
    @Value("${keycloak.admin.username}") private String adminUsername;
    @Value("${keycloak.admin.password}") private String adminPassword;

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

    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> listKeycloakUsers() {
        ResponseEntity<List> resp = rest.exchange(
            usersUrl() + "?max=200", HttpMethod.GET,
            new HttpEntity<>(authHeaders()), List.class);
        List<Map<String, Object>> users = resp.getBody() != null ? resp.getBody() : List.of();

        for (Map<String, Object> user : users) {
            String id = (String) user.get("id");
            user.put("role", getPrimaryRole(id));
        }
        return users;
    }

    public String createKeycloakUser(String username, String email,
                                     String firstName, String lastName, String role) {
        Map<String, Object> payload = new HashMap<>();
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

            assignRole(userId, role);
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

    public void updateKeycloakUser(String userId, String email,
                                   String firstName, String lastName,
                                   String role, boolean enabled) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("email", email);
        payload.put("firstName", firstName);
        payload.put("lastName", lastName);
        payload.put("enabled", enabled);

        rest.exchange(usersUrl() + "/" + userId, HttpMethod.PUT,
            new HttpEntity<>(payload, authHeaders()), Void.class);

        updateRole(userId, role);
    }

    public void deleteKeycloakUser(String userId) {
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
        return user;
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
        try {
            ResponseEntity<List> resp = rest.exchange(
                usersUrl() + "/" + userId + "/role-mappings/realm",
                HttpMethod.GET, new HttpEntity<>(authHeaders()), List.class);
            List<Map<String, Object>> roles = resp.getBody() != null ? resp.getBody() : List.of();
            return roles.stream()
                .map(r -> (String) r.get("name"))
                .filter(APP_ROLES::contains)
                .findFirst()
                .orElse("");
        } catch (Exception e) {
            return "";
        }
    }

    private void assignRole(String userId, String roleName) {
        Map<String, Object> roleRep = getRoleRepresentation(roleName);
        if (roleRep == null) return;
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
