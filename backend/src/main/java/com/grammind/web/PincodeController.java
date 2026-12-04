package com.grammind.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * PIN code lookup from the India Post directory, so a village gives its PIN and a PIN gives its place.
 *   GET /api/pincode/{pin}                              -> state, district, block and post offices for a 6-digit PIN
 *   GET /api/pincode/lookup?village=&district=&state=   -> the best PIN for a village or town (plus other candidates)
 * The imported India Post directory (see PinImporter) is checked first. A PIN or name that is not in it is asked
 * online, and those answers are cached, so repeat lookups are instant and work if the directory is unreachable.
 */
@RestController
@RequestMapping("/api/pincode")
public class PincodeController {
    private static final Logger log = LoggerFactory.getLogger(PincodeController.class);
    private static final String BASE = "https://api.postalpincode.in";
    private static final Pattern PIN = Pattern.compile("^[1-9][0-9]{5}$");
    private static final long KEEP_MS = 90L * 24 * 3600_000L;

    private final JdbcTemplate jdbc;
    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public PincodeController(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @GetMapping("/{pin}")
    public Map<String, Object> byPin(@PathVariable String pin) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("pin", pin);
        if (!PIN.matcher(pin).matches()) { out.put("found", false); out.put("reason", "A PIN code has 6 digits"); return out; }
        JsonNode offices = local("pin = ?", pin);
        if (offices.isEmpty()) offices = fetch("pin:" + pin, "/pincode/" + pin);
        if (offices == null) { out.put("found", false); out.put("reason", "The PIN directory could not be reached"); out.put("offline", true); return out; }
        if (offices.isEmpty()) { out.put("found", false); out.put("reason", "No such PIN code"); return out; }
        JsonNode first = offices.get(0);
        out.put("found", true);
        out.put("state", first.path("State").asText());
        out.put("district", first.path("District").asText());
        out.put("block", first.path("Block").asText());
        // delivery offices first, head and sub offices before branch offices
        List<JsonNode> list = new ArrayList<>();
        offices.forEach(list::add);
        list.sort(Comparator.comparingInt((JsonNode o) -> "Delivery".equals(o.path("DeliveryStatus").asText()) ? 0 : 1)
                .thenComparingInt(o -> o.path("BranchType").asText().startsWith("Branch") ? 1 : 0));
        Set<String> names = new LinkedHashSet<>();
        for (JsonNode o : list) names.add(o.path("Name").asText().strip());
        out.put("offices", names);
        out.put("source", "India Post PIN directory");
        return out;
    }

    @GetMapping("/lookup")
    public Map<String, Object> lookup(@RequestParam String village,
                                      @RequestParam(defaultValue = "") String district,
                                      @RequestParam(defaultValue = "") String state) {
        Map<String, Object> out = new LinkedHashMap<>();
        String name = village.replaceAll("\\(.*?\\)", " ").replaceAll("\\s+", " ").strip();
        if (name.length() < 2 || name.length() > 60) { out.put("found", false); return out; }
        JsonNode offices = norm(name).length() < 2 ? json.createArrayNode() : local("name_norm LIKE ?", norm(name) + "%");
        if (offices.isEmpty()) offices = fetch("name:" + norm(name), "/postoffice/" + URLEncoder.encode(name, StandardCharsets.UTF_8).replace("+", "%20"));
        if (offices == null) { out.put("found", false); out.put("offline", true); return out; }
        String d = norm(district.replaceAll("\\(.*?\\)", " ")), s = norm(state), n = norm(name);

        record Cand(JsonNode o, int score) {}
        List<Cand> cands = new ArrayList<>();
        for (JsonNode o : offices) {
            int score = 0;
            String od = norm(o.path("District").asText()), os = norm(o.path("State").asText()), on = norm(o.path("Name").asText());
            if (!s.isEmpty()) {
                if (os.equals(s) || os.contains(s) || s.contains(os)) score += 20;
                else continue;                                  // never offer a PIN from another state
            }
            if (!d.isEmpty() && !od.isEmpty()) {
                if (od.equals(d)) score += 50;
                else if (od.contains(d) || d.contains(od)) score += 35;
            }
            // the post office must be named for the place (Rampur, Rampur Kalan), not merely contain its letters (Balrampur)
            if (on.equals(n)) score += 25; else if (on.startsWith(n) || n.startsWith(on)) score += 8; else continue;
            if (!o.path("BranchType").asText().startsWith("Branch")) score += 3;
            if ("Delivery".equals(o.path("DeliveryStatus").asText())) score += 2;
            cands.add(new Cand(o, score));
        }
        cands.sort(Comparator.comparingInt(Cand::score).reversed());
        if (cands.isEmpty()) { out.put("found", false); return out; }
        JsonNode best = cands.get(0).o();
        boolean sameDistrict = !d.isEmpty() && (norm(best.path("District").asText()).contains(d) || d.contains(norm(best.path("District").asText())));
        out.put("found", true);
        out.put("pin", best.path("Pincode").asText());
        out.put("office", best.path("Name").asText().strip());
        out.put("district", best.path("District").asText());
        out.put("state", best.path("State").asText());
        out.put("sureDistrict", sameDistrict);
        Set<String> others = new LinkedHashSet<>();
        for (Cand c : cands) if (!c.o().path("Pincode").asText().equals(best.path("Pincode").asText())) others.add(c.o().path("Pincode").asText());
        out.put("others", others.stream().limit(4).toList());
        out.put("source", "India Post PIN directory");
        return out;
    }

    // ------------------------------------------------------------------ directory + cache

    private static String norm(String s) { return s == null ? "" : s.toLowerCase().replaceAll("[^a-z0-9]", ""); }

    /** Matching post offices from the imported directory, in the same shape as the online answers. */
    private JsonNode local(String where, String value) {
        var list = json.createArrayNode();
        jdbc.query("SELECT pin, name, branch_type, delivery, block, district, state FROM pin_offices WHERE " + where + " ORDER BY name LIMIT 3000",
                rs -> {
                    list.addObject().put("Pincode", rs.getString("pin")).put("Name", rs.getString("name"))
                            .put("BranchType", rs.getString("branch_type")).put("DeliveryStatus", rs.getString("delivery"))
                            .put("Block", rs.getString("block")).put("District", rs.getString("district")).put("State", rs.getString("state"));
                }, value);
        return list;
    }

    /** The list of post offices (possibly empty), or null if the directory could not be reached and nothing is cached. */
    private JsonNode fetch(String key, String path) {
        long now = System.currentTimeMillis();
        List<Map<String, Object>> row = jdbc.queryForList("SELECT body, fetched FROM pin_cache WHERE key = ?", key);
        JsonNode cached = null;
        if (!row.isEmpty()) {
            try { cached = json.readTree((String) row.get(0).get("body")); } catch (Exception ignored) { /* refetch */ }
            if (cached != null && now - ((Number) row.get(0).get("fetched")).longValue() < KEEP_MS) return cached;
        }
        for (int attempt = 1; attempt <= 2; attempt++) try {   // the directory often drops a request, so try twice
            HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(BASE + path)).timeout(Duration.ofSeconds(8))
                    .header("Accept", "application/json").header("User-Agent", "GRAMMIND/1.0").GET().build(), HttpResponse.BodyHandlers.ofString());
            if (r.statusCode() != 200) { log.warn("PIN directory answered {} for {}", r.statusCode(), path); continue; }
            JsonNode root = json.readTree(r.body());
            JsonNode first = root.isArray() && !root.isEmpty() ? root.get(0) : null;
            if (first == null) continue;
            JsonNode list = "Success".equals(first.path("Status").asText()) && first.path("PostOffice").isArray()
                    ? first.get("PostOffice") : json.createArrayNode();
            jdbc.update("INSERT INTO pin_cache(key, body, fetched) VALUES (?,?,?) ON CONFLICT (key) DO UPDATE SET body = EXCLUDED.body, fetched = EXCLUDED.fetched",
                    key, json.writeValueAsString(list), now);
            return list;
        } catch (Exception e) {
            log.warn("PIN directory call failed for {} (attempt {}): {}", path, attempt, e.toString());
        }
        return cached;                                            // stale copy beats no copy
    }
}
