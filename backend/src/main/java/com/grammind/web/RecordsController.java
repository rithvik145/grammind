package com.grammind.web;

import com.grammind.service.AdminAuth;
import com.grammind.service.AdminAuth.Role;
import com.grammind.service.AuditService;
import com.grammind.service.RecordsService;
import com.grammind.service.ReportService;
import com.grammind.service.ReportService.Table;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/** Saved weekly copies. Moderators only (full access). */
@RestController
@RequestMapping("/api/admin/records")
public class RecordsController {
    private final RecordsService records;
    private final ReportService reports;
    private final AdminAuth auth;
    private final AuditService audit;

    public RecordsController(RecordsService records, ReportService reports, AdminAuth auth, AuditService audit) {
        this.records = records;
        this.reports = reports;
        this.auth = auth;
        this.audit = audit;
    }

    @GetMapping
    public Map<String, Object> list(HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        return Map.of("copies", records.list(), "nextDue", records.nextDue());
    }

    @PostMapping
    public Map<String, Object> now(HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        return Map.of("id", records.take("BY HAND", auth.actor(req)));
    }

    @GetMapping("/{id}/{part}.{fmt}")
    public ResponseEntity<byte[]> download(@PathVariable long id, @PathVariable String part, @PathVariable String fmt,
                                           HttpServletRequest req) throws IOException {
        auth.require(req, Role.ADMIN);
        if (!ReportService.FORMATS.contains(fmt)) return ResponseEntity.notFound().build();
        Table t = records.table(id, part);
        audit.record(auth.actor(req), "EXPORT", "records", String.valueOf(id), part + "." + fmt);
        byte[] body = switch (fmt) { case "xlsx" -> reports.xlsx(t); case "pdf" -> reports.pdf(t); default -> reports.csv(t); };
        MediaType type = switch (fmt) {
            case "xlsx" -> MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            case "pdf" -> MediaType.APPLICATION_PDF;
            default -> new MediaType("text", "csv", StandardCharsets.UTF_8);
        };
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"grammind-record-" + id + "-" + part + "." + fmt + "\"")
                .contentType(type).body(body);
    }
}
