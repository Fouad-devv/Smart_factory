package ma.ensa.coldchain.core.websocket;

import ma.ensa.coldchain.core.model.Alert;
import ma.ensa.coldchain.core.model.Reading;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.util.Map;

@Service
public class StompEventPublisher {

    private final SimpMessagingTemplate template;

    public StompEventPublisher(SimpMessagingTemplate template) {
        this.template = template;
    }

    public void publishAlert(Alert alert) {
        template.convertAndSend("/topic/alerts", alert);
        template.convertAndSend("/topic/units/" + alert.getUnitId() + "/alerts", alert);
    }

    public void publishReading(Long unitId, Reading reading) {
        template.convertAndSend("/topic/units/" + unitId + "/readings", reading);
    }

    public void publishUnitStatus(Long unitId, String status) {
        template.convertAndSend("/topic/units/" + unitId + "/status", Map.of("status", status));
    }
}
