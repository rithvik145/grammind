package com.grammind.web;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** Official population (Census of India 2011) for villages and towns. */
@RestController
@RequestMapping("/api/census")
public class CensusController {
    public static final String SOURCE = "Census of India 2011 - Primary Census Abstract (Registrar General & Census Commissioner, India)";
    private final JdbcTemplate jdbc;

    public CensusController(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @GetMapping("/stats")
    public Map<String, Object> stats() {
        Long n = jdbc.queryForObject("SELECT COUNT(*) FROM census_places", Long.class);
        return Map.of("places", n == null ? 0 : n, "source", SOURCE);
    }

    /** Official district population (Census 2011), e.g. /api/census/district?state=Maharashtra&district=Thane */
    @GetMapping("/district")
    public Map<String, Object> district(@RequestParam(defaultValue = "") String state,
                                        @RequestParam(defaultValue = "") String district) {
        String d = district.trim().toLowerCase().replaceAll("\\(.*\\)", "").trim()
                .replace("%", "").replace("_", "");
        if (d.isEmpty()) return Map.of();
        List<Map<String, Object>> rows = jdbc.queryForList(
            "SELECT district, state, population FROM census_places WHERE level = 'DISTRICT' AND lower(district) LIKE ? " +
            "ORDER BY (lower(state) = lower(?)) DESC, population DESC LIMIT 1", d + "%", state.trim());
        if (rows.isEmpty()) return Map.of();
        Map<String, Object> out = new java.util.LinkedHashMap<>(rows.get(0));
        out.put("source", SOURCE);
        return out;
    }

    @GetMapping("/search")
    public Map<String, Object> search(@RequestParam(defaultValue = "") String q,
                                      @RequestParam(defaultValue = "") String district,
                                      @RequestParam(defaultValue = "30") int limit) {
        String name = q.trim().toLowerCase().replace("%", "").replace("_", "");
        // "Ahmednagar (Ahilyanagar)" -> "ahmednagar"
        String dist = district.trim().toLowerCase().replaceAll("\\(.*\\)", "").trim()
                .replace("%", "").replace("_", "");
        int lim = Math.max(1, Math.min(limit, 100));
        List<Map<String, Object>> rows = jdbc.queryForList(
            "SELECT name, level, district, state, population FROM census_places c " +
            "WHERE level <> 'DISTRICT' AND (? = '' OR lower(name) LIKE ?) AND (? = '' OR lower(district) LIKE ?) " +
            // sub-districts are listed only when the district has no village/town level data
            "AND (level IN ('VILLAGE','TOWN') OR NOT EXISTS (SELECT 1 FROM census_places v " +
            "WHERE v.level IN ('VILLAGE','TOWN') AND lower(v.district) = lower(c.district))) " +
            "ORDER BY population DESC LIMIT ?",
            name, "%" + name + "%", dist, dist + "%", lim);
        return Map.of("source", SOURCE, "results", rows);
    }
}
