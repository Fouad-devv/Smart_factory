package ma.ensa.coldchain.gateway;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.reactive.AutoConfigureWebTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.reactive.server.WebTestClient;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureWebTestClient
@ActiveProfiles("test")
class GatewaySecurityTest {

    @Autowired
    private WebTestClient webClient;

    @Test
    void healthEndpointIsPublic() {
        webClient.get().uri("/actuator/health")
            .exchange()
            .expectStatus().isOk();
    }

    @Test
    void apiEndpointRequiresJwt() {
        webClient.get().uri("/api/v1/units")
            .exchange()
            .expectStatus().isUnauthorized();
    }

    @Test
    void fallbackEndpointIsPublic() {
        webClient.get().uri("/fallback/unavailable")
            .exchange()
            .expectStatus().isEqualTo(503);
    }
}
