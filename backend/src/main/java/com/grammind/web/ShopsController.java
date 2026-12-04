package com.grammind.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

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
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Real shops and markets near a place, from OpenStreetMap.
 *   GET /api/shops?village=&district=&state=&radius=5     (radius in km, 1 to 25)
 *   GET /api/shops?lat=&lon=&radius=5
 * The place is located with Nominatim and the shops come from the Overpass service. Both are free shared
 * services, so answers are cached in the database. Only shops that volunteers have mapped are listed.
 */
@RestController
@RequestMapping("/api/shops")
public class ShopsController {
    private static final Logger log = LoggerFactory.getLogger(ShopsController.class);
    private static final List<String> OVERPASS = List.of(
            "https://overpass-api.de/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter");
    private static final long SHOPS_KEEP_MS = 7L * 24 * 3600_000L;
    private static final long PLACE_KEEP_MS = 180L * 24 * 3600_000L;
    private static final int MAX_SHOPS = 200;
    private static final long SEARCH_LIMIT_MS = 90_000L;

    private final JdbcTemplate jdbc;
    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).build();

    public ShopsController(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    private record Spot(double lat, double lon, String precision) {}

    @GetMapping
    public Map<String, Object> near(@RequestParam(defaultValue = "") String village,
                                    @RequestParam(defaultValue = "") String district,
                                    @RequestParam(defaultValue = "") String state,
                                    @RequestParam(required = false) Double lat,
                                    @RequestParam(required = false) Double lon,
                                    @RequestParam(defaultValue = "5") int radius) {
        Map<String, Object> out = new LinkedHashMap<>();
        int km = Math.max(1, Math.min(25, radius));
        Spot spot = lat != null && lon != null && lat >= 6 && lat <= 38 && lon >= 68 && lon <= 98
                ? new Spot(lat, lon, "point") : locate(clean(village), clean(district), clean(state));
        if (spot == null) {
            out.put("found", false);
            out.put("reason", "This place could not be located on the map. Check the village and district, or try again.");
            return out;
        }
        out.put("lat", spot.lat());
        out.put("lon", spot.lon());
        out.put("precision", spot.precision());
        out.put("radius", km);
        List<Map<String, Object>> shops = shops(spot, km);
        if (shops == null) {
            out.put("found", false);
            out.put("reason", "The free map service is busy or unreachable. Try again in a minute.");
            return out;
        }
        out.put("found", true);
        out.put("total", shops.size());
        out.put("shops", shops.size() > MAX_SHOPS ? shops.subList(0, MAX_SHOPS) : shops);
        out.put("source", "OpenStreetMap contributors");
        return out;
    }

    private static String clean(String s) {
        String v = s.replaceAll("\\(.*?\\)", " ").replaceAll("\\s+", " ").strip();
        return v.length() > 60 ? v.substring(0, 60) : v;
    }

    /** The village if the map knows it, otherwise the district (and says so). */
    private Spot locate(String village, String district, String state) {
        if (district.isEmpty() && village.isEmpty()) return null;
        if (!village.isEmpty()) {
            Spot s = geocode(join(village, district, state), "village");
            if (s != null) return s;
        }
        return district.isEmpty() ? null : geocode(join(district, state), "district");
    }

    private static String join(String... parts) {
        StringBuilder b = new StringBuilder();
        for (String p : parts) if (!p.isEmpty()) b.append(p).append(", ");
        return b.append("India").toString();
    }

    private Spot geocode(String query, String precision) {
        String key = "geo:" + query.toLowerCase(Locale.ROOT);
        JsonNode hit = cached(key, PLACE_KEEP_MS, false);
        if (hit == null) {
            try {
                HttpResponse<String> r = send(HttpRequest.newBuilder(URI.create(
                        "https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=1&q="
                                + URLEncoder.encode(query, StandardCharsets.UTF_8))).GET(), 10);
                if (r.statusCode() == 200) { hit = json.readTree(r.body()); store(key, hit); }
            } catch (Exception e) {
                log.warn("Place search failed: {}", e.toString());
            }
            if (hit == null) hit = cached(key, PLACE_KEEP_MS, true);
        }
        if (hit == null || hit.isEmpty()) return null;
        return new Spot(hit.get(0).path("lat").asDouble(), hit.get(0).path("lon").asDouble(), precision);
    }

    private List<Map<String, Object>> shops(Spot spot, int km) {
        String at = String.format(Locale.ROOT, "(around:%d,%.4f,%.4f)", km * 1000, spot.lat(), spot.lon());
        String key = "shops:" + at;
        JsonNode elements = cached(key, SHOPS_KEEP_MS, false);
        if (elements == null) {
            String q = "[out:json][timeout:40];(nwr" + at + "[shop];nwr" + at + "[amenity=marketplace];nwr" + at + "[craft];);out center 600;";
            String query = "?data=" + URLEncoder.encode(q, StandardCharsets.UTF_8);
            // the free servers are often full and answer "try later", so keep trying for a while
            long deadline = System.currentTimeMillis() + SEARCH_LIMIT_MS;
            for (int attempt = 0; elements == null; attempt++) {
                int left = (int) ((deadline - System.currentTimeMillis()) / 1000);
                if (left < 5) break;
                String server = OVERPASS.get(attempt % 3 == 2 ? 1 : 0);   // the second server on every third try
                try {
                    HttpResponse<String> r = send(HttpRequest.newBuilder(URI.create(server + query)).GET(),
                            Math.min(left, server.equals(OVERPASS.get(0)) ? 60 : 20));
                    if (r.statusCode() == 200) {
                        JsonNode root = json.readTree(r.body());
                        // a "remark" means the server gave up part-way, so the list is not complete
                        if (root.path("elements").isArray() && !root.has("remark")) {
                            elements = root.get("elements");
                            store(key, elements);
                            break;
                        }
                    }
                    log.warn("Shop search: {} answered {}", server, r.statusCode());
                } catch (Exception e) {
                    log.warn("Shop search failed at {}: {}", server, e.toString());
                }
                try { Thread.sleep(3000); }
                catch (InterruptedException e) { Thread.currentThread().interrupt(); break; }
            }
            if (elements == null) elements = cached(key, SHOPS_KEEP_MS, true);
        }
        if (elements == null) return null;
        List<Map<String, Object>> list = new ArrayList<>();
        for (JsonNode e : elements) {
            JsonNode pos = e.has("center") ? e.get("center") : e;
            if (!pos.has("lat")) continue;
            double la = pos.get("lat").asDouble(), lo = pos.get("lon").asDouble();
            JsonNode t = e.path("tags");
            String kind = t.has("shop") ? t.get("shop").asText() : t.has("craft") ? t.get("craft").asText() : "marketplace";
            kind = kind.equals("yes") ? "shop" : kind.replace('_', ' ');
            Map<String, Object> s = new LinkedHashMap<>();
            s.put("name", t.path("name").asText(t.path("name:en").asText("")));
            s.put("kind", kind);
            s.put("lat", la);
            s.put("lon", lo);
            s.put("km", Math.round(distanceKm(spot.lat(), spot.lon(), la, lo) * 10) / 10.0);
            list.add(s);
        }
        list.sort(Comparator.comparingDouble(s -> (double) s.get("km")));
        return list;
    }

    static double distanceKm(double a1, double o1, double a2, double o2) {
        double dLat = Math.toRadians(a2 - a1), dLon = Math.toRadians(o2 - o1);
        double h = Math.pow(Math.sin(dLat / 2), 2)
                + Math.cos(Math.toRadians(a1)) * Math.cos(Math.toRadians(a2)) * Math.pow(Math.sin(dLon / 2), 2);
        return 12742 * Math.asin(Math.sqrt(h));
    }

    private HttpResponse<String> send(HttpRequest.Builder b, int seconds) throws Exception {
        return http.send(b.timeout(Duration.ofSeconds(seconds)).header("User-Agent", "GRAMMIND/1.0").build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode cached(String key, long keep, boolean evenIfOld) {
        List<Map<String, Object>> row = jdbc.queryForList("SELECT body, fetched FROM pin_cache WHERE key = ?", key);
        if (row.isEmpty()) return null;
        if (!evenIfOld && System.currentTimeMillis() - ((Number) row.get(0).get("fetched")).longValue() > keep) return null;
        try { return json.readTree((String) row.get(0).get("body")); }
        catch (Exception e) { return null; }
    }

    private void store(String key, JsonNode value) {
        jdbc.update("INSERT INTO pin_cache(key, body, fetched) VALUES (?,?,?) ON CONFLICT (key) DO UPDATE SET body = EXCLUDED.body, fetched = EXCLUDED.fetched",
                key, value.toString(), System.currentTimeMillis());
    }
}
