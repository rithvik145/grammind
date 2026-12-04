package com.grammind.web;

import com.grammind.service.AdminAuth;
import com.grammind.service.AdminAuth.Role;
import com.grammind.service.AuditService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

/** Audit trail for the team: approvals, interest moves and exports. Any signed-in team key can read it. */
@RestController
@RequestMapping("/api/admin/audit")
public class AuditController {
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").withZone(ZoneId.of("Asia/Kolkata"));

    private final AdminAuth auth;
    private final AuditService audit;

    public AuditController(AdminAuth auth, AuditService audit) {
        this.auth = auth;
        this.audit = audit;
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestParam(required = false) String entity,
                                          @RequestParam(required = false) String id,
                                          @RequestParam(defaultValue = "300") int limit,
                                          HttpServletRequest req) {
        auth.require(req, Role.MODERATOR);
        return audit.recent(entity, id, limit);
    }

    /** The same log as a spreadsheet (opens in Excel). Times are shown in India time. */
    @GetMapping(value = "/export.csv")
    public ResponseEntity<byte[]> csv(@RequestParam(required = false) String entity,
                                      @RequestParam(required = false) String id,
                                      HttpServletRequest req) {
        auth.require(req, Role.MODERATOR);
        StringBuilder sb = new StringBuilder("When (IST),Who,Action,Type,Item,Details\r\n");
        for (Map<String, Object> r : audit.recent(entity, id, 2000)) {
            sb.append(cell(WHEN.format(Instant.ofEpochMilli(((Number) r.get("ts")).longValue())))).append(',')
              .append(cell(r.get("actor"))).append(',')
              .append(cell(r.get("action"))).append(',')
              .append(cell(r.get("entity"))).append(',')
              .append(cell(r.get("entity_id"))).append(',')
              .append(cell(r.get("detail"))).append("\r\n");
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"grammind-audit.csv\"")
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(sb.toString().getBytes(StandardCharsets.UTF_8));
    }

    /** Quotes a value for CSV and stops spreadsheet formula injection. */
    private static String cell(Object v) {
        String s = v == null ? "" : v.toString();
        if (!s.isEmpty() && "=+-@".indexOf(s.charAt(0)) >= 0) s = "'" + s;
        return "\"" + s.replace("\"", "\"\"") + "\"";
    }
}
