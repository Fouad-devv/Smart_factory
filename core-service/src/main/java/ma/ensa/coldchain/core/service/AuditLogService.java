package ma.ensa.coldchain.core.service;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.model.AuditLog;
import ma.ensa.coldchain.core.repository.AuditLogRepository;
import org.springframework.stereotype.Service;

import java.util.Base64;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class AuditLogService {

    private final AuditLogRepository repository;
    private final ObjectMapper objectMapper;

    public void log(String action, String entityType, String entityId,
                    String performedBy, String details) {
        repository.save(AuditLog.builder()
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .performedBy(performedBy)
                .details(details)
                .build());
    }

    public String extractUsername(HttpServletRequest request) {
        String auth = request.getHeader("Authorization");
        if (auth == null || !auth.startsWith("Bearer ")) return "system";
        try {
            String[] parts = auth.split("\\.");
            if (parts.length < 2) return "unknown";
            byte[] decoded = Base64.getUrlDecoder().decode(parts[1]);
            @SuppressWarnings("unchecked")
            Map<String, Object> claims = objectMapper.readValue(decoded, Map.class);
            Object username = claims.getOrDefault("preferred_username",
                             claims.getOrDefault("sub", "unknown"));
            return username != null ? username.toString() : "unknown";
        } catch (Exception e) {
            return "unknown";
        }
    }
}
