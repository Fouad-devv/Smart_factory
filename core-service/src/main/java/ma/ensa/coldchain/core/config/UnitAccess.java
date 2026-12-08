package ma.ensa.coldchain.core.config;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Component
@RequiredArgsConstructor
public class UnitAccess implements HandlerInterceptor, WebMvcConfigurer {
    private final JdbcTemplate db;

    public static boolean isUnitScoped(HttpServletRequest request) {
        String roles = request.getHeader("X-User-Roles");
        if (roles == null) return false;
        var assignedRoles = List.of(roles.split(","));
        return assignedRoles.contains("DRIVER") || assignedRoles.contains("OPERATOR");
    }

    @SuppressWarnings("unchecked")
    public static List<String> units(HttpServletRequest request) {
        return (List<String>) request.getAttribute("activeAssignedUnits");
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns("/api/v1/**");
    }

    @Override
    public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) {
        if (!isUnitScoped(req)) return true;
        // A token from before a unit deletion can still carry its old assignment.
        var codes = db.queryForList("""
                SELECT unit_code FROM cold_unit
                WHERE deleted_at IS NULL AND unit_code=ANY(string_to_array(?, ','))
                """, String.class, req.getHeader("X-Assigned-Units"));
        req.setAttribute("activeAssignedUnits", codes);
        String path = req.getRequestURI().substring("/api/v1/".length());
        if (List.of("units","alerts","alerts/push-tokens","excursions").contains(path)) return true;
        String[] parts = path.split("/");
        String id = null;
        String table = "cold_unit";
        if (path.equals("readings")) id = req.getParameter("unit_id");
        else if (parts.length >= 2 && parts[0].equals("units")) id = parts[1];
        else if (parts.length == 3 && parts[1].equals("unit")) id = parts[2];
        else if (parts.length >= 2 && List.of("alerts","excursions").contains(parts[0])) {
            id = parts[1];
            table = parts[0].equals("alerts") ? "alert" : "excursion";
        }
        if (id != null && id.matches("[0-9]{1,18}")) {
            String sql = table.equals("cold_unit") ? "SELECT unit_code FROM cold_unit WHERE id=?" :
                    "SELECT u.unit_code FROM cold_unit u JOIN " + table + " e ON e.unit_id=u.id WHERE e.id=?";
            if (db.queryForList(sql, String.class, Long.parseLong(id)).stream().anyMatch(units(req)::contains)) return true;
        }
        res.setStatus(403);
        return false;
    }
}

