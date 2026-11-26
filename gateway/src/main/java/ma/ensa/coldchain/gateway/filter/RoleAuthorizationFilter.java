package ma.ensa.coldchain.gateway.filter;

import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.ReactiveSecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.util.List;

/**
 * Propagates authenticated user identity downstream and enforces
 * unit-level access control for DRIVER role (can only see assigned_units).
 */
@Component
public class RoleAuthorizationFilter implements GlobalFilter, Ordered {

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        return ReactiveSecurityContextHolder.getContext()
            .flatMap(ctx -> {
                var auth = ctx.getAuthentication();
                if (auth == null || !(auth instanceof JwtAuthenticationToken jwtAuth)) {
                    return chain.filter(exchange);
                }

                Jwt jwt = jwtAuth.getToken();
                String userId = jwt.getSubject();
                List<String> roles = jwt.getClaimAsStringList("roles");
                List<String> assignedUnits = jwt.getClaimAsStringList("assigned_units");

                // Enrich downstream request with user context headers
                ServerWebExchange mutated = exchange.mutate()
                    .request(r -> r
                        .header("X-User-Id", userId)
                        .header("X-User-Roles", roles != null ? String.join(",", roles) : "")
                        .header("X-Assigned-Units",
                            assignedUnits != null ? String.join(",", assignedUnits) : "")
                    )
                    .build();

                // DRIVER: enforce unit-level restriction on unit path
                if (roles != null && roles.contains("DRIVER")) {
                    String path = exchange.getRequest().getURI().getPath();
                    if (path.contains("/api/v1/units/") && assignedUnits != null) {
                        boolean allowed = assignedUnits.stream()
                            .anyMatch(path::contains);
                        if (!allowed) {
                            exchange.getResponse().setStatusCode(HttpStatus.FORBIDDEN);
                            return exchange.getResponse().setComplete();
                        }
                    }
                }

                return chain.filter(mutated);
            })
            .switchIfEmpty(chain.filter(exchange));
    }

    @Override
    public int getOrder() {
        return -1;
    }
}
