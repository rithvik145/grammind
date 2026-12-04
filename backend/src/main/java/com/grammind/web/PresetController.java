package com.grammind.web;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.grammind.service.ApiException;
import com.grammind.service.MarketService;
import com.grammind.service.ReportService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Saved export filter presets, per browser (X-Client-Id). */
@RestController
@RequestMapping("/api/presets")
public class PresetController {
    private static final String CLIENT = "X-Client-Id";
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public PresetController(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestHeader(value = CLIENT, required = false) String client) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, name, report, format, filters, created FROM export_presets WHERE owner = ? ORDER BY created DESC",
                MarketService.owner(client));
        for (Map<String, Object> r : rows) {
            try { r.put("filters", json.readValue((String) r.get("filters"), Map.class)); }
            catch (Exception e) { r.put("filters", Map.of()); }
        }
        return rows;
    }

    public record PresetRequest(String name, String report, String format, Map<String, String> filters) {}

    @PostMapping
    public Map<String, Object> save(@RequestHeader(value = CLIENT, required = false) String client,
                                    @RequestBody PresetRequest r) throws Exception {
        String o = MarketService.owner(client);
        String name = r.name() == null ? "" : r.name().strip();
        if (name.isEmpty()) throw ApiException.badRequest("Give the preset a name");
        if (name.length() > 60) name = name.substring(0, 60);
        if (r.report() == null || !ReportService.REPORTS.contains(r.report()) || r.report().equals("users") || r.report().equals("chats"))
            throw ApiException.badRequest("Unknown report");
        String fmt = r.format() == null ? "csv" : r.format().toLowerCase();
        if (!ReportService.FORMATS.contains(fmt)) throw ApiException.badRequest("Unknown format");
        Map<String, String> clean = new LinkedHashMap<>();
        if (r.filters() != null)
            r.filters().forEach((k, v) -> {
                if (k != null && v != null && !v.isBlank() && k.matches("[A-Za-z]{1,20}") && v.length() <= 200) clean.put(k, v.trim());
            });
        Long n = jdbc.queryForObject("SELECT COUNT(*) FROM export_presets WHERE owner = ?", Long.class, o);
        if (n != null && n >= 30) throw ApiException.badRequest("You can keep up to 30 presets - delete one first");
        Long id = jdbc.queryForObject(
                "INSERT INTO export_presets(owner,name,report,format,filters,created) VALUES (?,?,?,?,?,?) RETURNING id",
                Long.class, o, name, r.report(), fmt, json.writeValueAsString(clean), System.currentTimeMillis());
        return Map.of("id", id);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> delete(@RequestHeader(value = CLIENT, required = false) String client, @PathVariable long id) {
        jdbc.update("DELETE FROM export_presets WHERE id = ? AND owner = ?", id, MarketService.owner(client));
        return Map.of("ok", true);
    }
}
