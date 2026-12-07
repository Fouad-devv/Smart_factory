package ma.ensa.coldchain.core.service;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpEntity;
import org.springframework.http.MediaType;
import com.fasterxml.jackson.databind.ObjectMapper;

@Service
@Slf4j
@RequiredArgsConstructor
public class PushDeliveryService {
    private final JdbcTemplate db;
    private final ObjectMapper mapper;
    private final RestTemplate http;
    @Value("${expo.push-url:https://exp.host/--/api/v2/push/send}")
    private String url;

    @Scheduled(fixedDelay = 3000)
    public void dispatch() {
        var deliveries = db.queryForList("""
            SELECT d.alert_id,d.token_id,t.token,a.unit_code,a.message,a.alert_type
            FROM alert_delivery d JOIN push_token t ON t.id=d.token_id
            JOIN alert a ON a.id=d.alert_id
            WHERE NOT d.delivered AND (t.quality_manager OR a.unit_code=ANY(t.assigned_units))
            ORDER BY d.alert_id LIMIT 100
            """);
        for (var delivery : deliveries) {
            try {
                byte[] payload = mapper.writeValueAsBytes(Map.of(
                        "to", delivery.get("token"), "title", delivery.get("unit_code"),
                        "body", delivery.get("message"), "data", Map.of("alertId", delivery.get("alert_id").toString(),
                                "type", delivery.get("alert_type"))));
                var headers = new HttpHeaders();
                headers.setContentType(MediaType.APPLICATION_JSON);
                headers.setContentLength(payload.length);
                JsonNode ticket = http.postForObject(url, new HttpEntity<>(payload, headers), JsonNode.class);
                if (ticket != null && "ok".equals(ticket.path("data").path("status").asText())) {
                    db.update("UPDATE alert_delivery SET delivered=true WHERE alert_id=? AND token_id=?",
                            delivery.get("alert_id"), delivery.get("token_id"));
                }
            } catch (Exception e) {
                log.warn("Push transport unavailable for alert {}", delivery.get("alert_id"));
            }
        }
    }
}

