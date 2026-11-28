package ma.ensa.coldchain.gateway.config;

import org.springframework.cloud.gateway.filter.ratelimit.KeyResolver;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.oauth2.server.resource.authentication.ReactiveJwtAuthenticationConverter;
import org.springframework.security.web.server.SecurityWebFilterChain;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

@Configuration
@EnableWebFluxSecurity
public class SecurityConfig {

    @Bean
    public SecurityWebFilterChain springSecurityFilterChain(ServerHttpSecurity http) {
        http
            .csrf(ServerHttpSecurity.CsrfSpec::disable)
            .authorizeExchange(exchanges -> exchanges
                // Health and fallback are public
                .pathMatchers("/actuator/health", "/fallback/**").permitAll()
                // OPTIONS preflight
                .pathMatchers(HttpMethod.OPTIONS, "/**").permitAll()

                // Quality decisions require QUALITY_MANAGER
                .pathMatchers(HttpMethod.POST, "/api/v1/quality/**").hasAuthority("ROLE_QUALITY_MANAGER")
                .pathMatchers(HttpMethod.PUT,  "/api/v1/quality/**").hasAuthority("ROLE_QUALITY_MANAGER")

                // Admin-only: manage sensors, thresholds, retrain IA
                .pathMatchers("/api/v1/admin/**").hasAuthority("ROLE_ADMIN")

                // All other API calls require a valid JWT
                .pathMatchers("/api/**").authenticated()
                .anyExchange().permitAll()
            )
            .oauth2ResourceServer(oauth2 -> oauth2
                .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter()))
            );

        return http.build();
    }

    @Bean
    public ReactiveJwtAuthenticationConverter jwtAuthenticationConverter() {
        ReactiveJwtAuthenticationConverter converter = new ReactiveJwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            // Extract realm roles from "roles" claim (mapped by Keycloak)
            var roles = jwt.getClaimAsStringList("roles");
            if (roles == null) return Flux.empty();
            return Flux.fromIterable(roles)
                .map(role -> (org.springframework.security.core.GrantedAuthority)
                    () -> "ROLE_" + role);
        });
        return converter;
    }

    @Bean
    public KeyResolver ipKeyResolver() {
        return exchange -> Mono.justOrEmpty(exchange.getRequest().getRemoteAddress())
            .map(addr -> addr.getAddress().getHostAddress())
            .defaultIfEmpty("unknown");
    }
}
