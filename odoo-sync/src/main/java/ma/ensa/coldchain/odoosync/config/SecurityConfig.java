package ma.ensa.coldchain.odoosync.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Odoo Sync is an internal service — only reachable from inside the Docker network.
 * All calls come from the Core service (trusted internal network).
 * Actuator is public; all other endpoints require the internal network to be enforced
 * at the Docker level (no external port exposed).
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .csrf(csrf -> csrf.disable())
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health").permitAll()
                .anyRequest().permitAll()   // Docker network is the security boundary
            );
        return http.build();
    }
}
