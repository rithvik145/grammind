package com.grammind.service;

import com.grammind.service.AdminAuth.Role;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

/**
 * Audit trail for approvals, interest status moves and exports, so disputes can be checked later.
 * Signed-in team members are recorded by username; scripts using a key are recorded by access level.
 * Listing owners and visitors are recorded by role only.
 */
@Service
public class AuditService {
    private final JdbcTemplate jdbc;

    public AuditService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** Actor label for a team key, or for a request with no team key. */
    public static String actorOf(Role role) {
        return switch (role) {
            case ADMIN -> "Team (full access)";
            case MODERATOR -> "Team (limited access)";
            case NONE -> "Visitor";
        };
    }

    public void record(String actor, String action, String entity, String entityId, String detail) {
        jdbc.update("INSERT INTO audit_log(ts, actor, action, entity, entity_id, detail) VALUES (?,?,?,?,?,?)",
                System.currentTimeMillis(), cut(actor, 80), action, entity, cut(entityId, 60), cut(detail, 500));
    }

    /** Newest first. Pass blank entity or id to see everything. */
    public List<Map<String, Object>> recent(String entity, String entityId, int limit) {
        boolean filter = entity != null && !entity.isBlank();
        String sql = "SELECT id, ts, actor, action, entity, entity_id, detail FROM audit_log"
                + (filter ? " WHERE entity = ?" + (entityId != null && !entityId.isBlank() ? " AND entity_id = ?" : "") : "")
                + " ORDER BY ts DESC, id DESC LIMIT " + Math.max(1, Math.min(limit, 2000));
        if (filter && entityId != null && !entityId.isBlank()) return jdbc.queryForList(sql, entity, entityId);
        if (filter) return jdbc.queryForList(sql, entity);
        return jdbc.queryForList(sql);
    }

    private static String cut(String s, int max) {
        if (s == null) return "";
        return s.length() > max ? s.substring(0, max) : s;
    }
}
