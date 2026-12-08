package ma.ensa.coldchain.core.service;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
@RequiredArgsConstructor
public class UnitAssignmentQueue {
    private final JdbcTemplate db;

    // Serialize rare catalogue and admin-user writes across Core instances.
    public void lock() {
        db.execute("LOCK TABLE pending_unit_assignment IN SHARE ROW EXCLUSIVE MODE");
    }

    public void add(String userId, String role, String code) {
        db.update("INSERT INTO pending_unit_assignment(user_id,role,unit_code) VALUES(?,?,?)", userId, role, code);
    }

    public List<String> pendingUsers() {
        return db.queryForList("SELECT DISTINCT user_id FROM pending_unit_assignment", String.class);
    }

    public List<String> codes(String id, String role) {
        return db.queryForList("""
                SELECT p.unit_code FROM pending_unit_assignment p JOIN cold_unit u USING(unit_code)
                WHERE p.user_id=? AND p.role=? AND u.deleted_at IS NULL ORDER BY p.id
                """,
                String.class, id, role);
    }

    public List<String> deletedCodes(String id) {
        return db.queryForList("""
                SELECT p.unit_code FROM pending_unit_assignment p JOIN cold_unit u USING(unit_code)
                WHERE p.user_id=? AND u.deleted_at IS NOT NULL
                """, String.class, id);
    }

    public void clear(String id) {
        db.update("DELETE FROM pending_unit_assignment WHERE user_id=?", id);
    }

    public void updateDeviceAssignments(String id, List<String> units) {
        db.update("UPDATE push_token SET assigned_units=string_to_array(?, ',') WHERE user_id=?", String.join(",", units), id);
    }
}
