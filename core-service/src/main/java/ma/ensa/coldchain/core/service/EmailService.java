package ma.ensa.coldchain.core.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.List;
import java.util.Map;

@Service
@Slf4j
public class EmailService {

    private final RestTemplate restTemplate;

    public EmailService() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(5_000);
        this.restTemplate = new RestTemplate(factory);
    }

    @Value("${brevo.api-key}")
    private String brevoApiKey;

    @Value("${mail.from}")
    private String from;

    @Value("${mail.app-url}")
    private String appUrl;

    @Async
    public void sendUserInvitation(String toEmail, String firstName, String username, String tempPassword) {
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.set("api-key", brevoApiKey);

            Map<String, Object> body = Map.of(
                "sender",      Map.of("name", "SmartFactory Cold Chain", "email", from),
                "to",          List.of(Map.of("email", toEmail, "name", firstName)),
                "subject",     "Your SmartFactory Cold Chain Account",
                "htmlContent", buildInvitationHtml(firstName, username, tempPassword)
            );

            HttpEntity<Map<String, Object>> request = new HttpEntity<>(body, headers);
            ResponseEntity<String> response = restTemplate.postForEntity(
                "https://api.brevo.com/v3/smtp/email", request, String.class);

            if (response.getStatusCode().is2xxSuccessful()) {
                log.info("Invitation email sent to {}", toEmail);
            } else {
                log.error("Brevo returned {} for {}", response.getStatusCode(), toEmail);
            }
        } catch (Exception e) {
            log.error("Failed to send invitation email to {}: {}", toEmail, e.getMessage());
        }
    }

    private String buildInvitationHtml(String firstName, String username, String tempPassword) {
        return """
            <!DOCTYPE html>
            <html>
            <body style="font-family:Arial,sans-serif;background:#f4f6f9;margin:0;padding:0">
              <div style="max-width:500px;margin:40px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.08)">
                <div style="background:#1A56DB;padding:28px 32px">
                  <h1 style="color:#fff;margin:0;font-size:20px">SmartFactory Cold Chain</h1>
                </div>
                <div style="padding:32px">
                  <p style="margin:0 0 16px;color:#111928;font-size:15px">Hello %s,</p>
                  <p style="color:#4B5563;font-size:14px;line-height:1.6">
                    Your account has been created by an administrator. Use the credentials below to sign in.
                  </p>
                  <div style="background:#F3F4F6;border-radius:8px;padding:16px 20px;margin:20px 0">
                    <p style="margin:0 0 8px;font-size:13px;color:#6B7280">Username</p>
                    <p style="margin:0;font-size:15px;font-weight:700;color:#111928">%s</p>
                    <p style="margin:12px 0 8px;font-size:13px;color:#6B7280">Temporary Password</p>
                    <p style="margin:0;font-size:15px;font-weight:700;color:#111928;letter-spacing:.5px">%s</p>
                  </div>
                  <p style="color:#E02424;font-size:13px;font-weight:600">
                    You will be required to change your password upon first login.
                  </p>
                  <p style="color:#6B7280;font-size:12px;margin-top:4px">
                    Password must be at least 8 characters with uppercase, lowercase, digit and special character.
                  </p>
                  <a href="%s" style="display:inline-block;margin-top:20px;background:#1A56DB;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
                    Sign In Now
                  </a>
                </div>
                <div style="padding:16px 32px;border-top:1px solid #E5E7EB">
                  <p style="margin:0;font-size:12px;color:#9CA3AF">If you did not expect this email, please ignore it.</p>
                </div>
              </div>
            </body>
            </html>
            """.formatted(firstName, username, tempPassword, appUrl);
    }
}
