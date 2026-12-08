package ma.ensa.coldchain.core.init;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import ma.ensa.coldchain.core.service.KeycloakAdminService;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
@Slf4j
@RequiredArgsConstructor
public class KeycloakThemeInitializer {

    private static final String THEME = "coldchain";

    private final KeycloakAdminService keycloakAdminService;

    @EventListener(ApplicationReadyEvent.class)
    public void applyTheme() {
        try {
            keycloakAdminService.applyRealmTheme(THEME);
        } catch (Exception e) {
            log.warn("[Keycloak] Could not apply theme '{}': {}", THEME, e.getMessage());
        }
    }
}
