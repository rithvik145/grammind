package com.grammind.web;

import com.grammind.service.AdminAuth;
import com.grammind.service.AdminAuth.Role;
import com.grammind.service.AuditService;
import com.grammind.service.ApiException;
import com.grammind.service.MarketService;
import com.grammind.service.ReportService;
import com.grammind.service.ReportService.Table;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Filtered exports in CSV, Excel (.xlsx) or PDF:  /api/export/{report}.{csv|xlsx|pdf}?filters...
 *   listings   public: approved listings. Admin/moderator: all statuses (add status=PENDING to filter).
 *              filters: q, state, district, risk, sector, minFunding, maxFunding, sort
 *   interests  admin/moderator: all.  Anyone else: their own (made + received), needs X-Client-Id.
 *              filters: status, state, district, minAmount, maxAmount
 *   census     public: district or sub-district comparison with listings and investor interest.
 *              filters: level=district|subdistrict, state, district, places=A,B,C, sort, limit
 *   users, chats   admin only (personal data)
 */
@RestController
@RequestMapping("/api/export")
public class ExportController {
    private static final String CLIENT = "X-Client-Id";
    private final ReportService reports;
    private final AdminAuth auth;
    private final AuditService audit;

    public ExportController(ReportService reports, AdminAuth auth, AuditService audit) {
        this.reports = reports;
        this.auth = auth;
        this.audit = audit;
    }

    private Table build(String report, Map<String, String> filters, String client, Role role, HttpServletRequest req) {
        return switch (report) {
            case "listings" -> reports.listings(filters, role != Role.NONE, client);
            case "interests" -> role != Role.NONE ? reports.interests(filters, true, null)
                    : reports.interests(filters, false, MarketService.owner(client));
            case "census" -> reports.census(filters);
            case "users" -> { auth.require(req, Role.ADMIN); yield reports.users(); }
            case "chats" -> { auth.require(req, Role.ADMIN); yield reports.chats(); }
            default -> throw ApiException.notFound("Report");
        };
    }

    private static Map<String, String> filtersOf(Map<String, String> params) {
        Map<String, String> filters = new LinkedHashMap<>(params);
        filters.remove("key");
        return filters;
    }

    @GetMapping("/{report}.{fmt}")
    public ResponseEntity<byte[]> export(@PathVariable String report, @PathVariable String fmt,
                                         @RequestParam Map<String, String> params,
                                         @RequestHeader(value = CLIENT, required = false) String client,
                                         HttpServletRequest req) throws IOException {
        String f = fmt.toLowerCase();
        if (!ReportService.FORMATS.contains(f) || !ReportService.REPORTS.contains(report))
            return ResponseEntity.notFound().build();
        Role role = auth.roleOf(req);
        Map<String, String> filters = filtersOf(params);
        Table t = build(report, filters, client, role, req);
        audit.record(auth.actor(req), "EXPORT", "export", report,
                f + " | rows: " + t.rows().size() + (filters.isEmpty() ? "" : " | filters: " + filters));

        byte[] body;
        MediaType type;
        switch (f) {
            case "xlsx" -> { body = reports.xlsx(t); type = MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"); }
            case "pdf" -> { body = reports.pdf(t); type = MediaType.APPLICATION_PDF; }
            default -> { body = reports.csv(t); type = new MediaType("text", "csv", StandardCharsets.UTF_8); }
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"grammind-" + report + "." + f + "\"")
                .header("X-Row-Count", String.valueOf(t.rows().size()))
                .header(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS, "X-Row-Count, Content-Disposition")
                .contentType(type)
                .body(body);
    }

    /** Small JSON preview so the page can show the first rows before downloading. */
    @GetMapping("/{report}/preview")
    public Map<String, Object> preview(@PathVariable String report, @RequestParam Map<String, String> params,
                                       @RequestHeader(value = CLIENT, required = false) String client, HttpServletRequest req) {
        if (report.equals("users") || report.equals("chats")) throw ApiException.notFound("Report");
        Table t = build(report, filtersOf(params), client, auth.roleOf(req), req);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("title", t.title());
        out.put("subtitle", t.subtitle());
        out.put("columns", t.columns());
        out.put("total", t.rows().size());
        out.put("rows", t.rows().size() > 8 ? t.rows().subList(0, 8) : t.rows());
        return out;
    }
}
