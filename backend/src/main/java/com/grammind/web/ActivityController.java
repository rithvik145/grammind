package com.grammind.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.grammind.service.AdminAuth;
import com.grammind.service.AdminAuth.Role;
import com.grammind.service.ApiException;
import com.grammind.service.AuditService;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;

import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * What visitors did on the business analysis page: what they entered, what they tried and any error they hit,
 * with the IP address it came from and an approximate place for that IP.
 *   POST   /api/activity                      {kind: ANALYSIS|ACTION|ERROR, title, name, business, place, data}
 *   GET    /api/admin/activity                one line per visitor (full access only: personal data)
 *   GET    /api/admin/activity/{visitor}      that visitor's timeline, newest first
 *   DELETE /api/admin/activity/{visitor}      erase it
 * The browser id is a visitor's key to their own listing, so only a one-way hash of it is stored.
 * The approximate place comes from ip-api.com (free service), looked up once per IP in the background and cached for 30 days.
 * Records older than 90 days are removed.
 */
@RestController
public class ActivityController {
    private static final Logger log = LoggerFactory.getLogger(ActivityController.class);
    private static final Set<String> KINDS = Set.of("ANALYSIS", "ACTION", "ERROR");
    private static final int MAX_DATA = 6000;
    private static final int MAX_PER_VISITOR = 1000;
    private static final long KEEP_MS = 90L * 24 * 3600_000L;
    private static final long GEO_KEEP_MS = 30L * 24 * 3600_000L;
    private static final String LOCAL = "This computer or local network";

    private final JdbcTemplate jdbc;
    private final AdminAuth auth;
    private final AuditService audit;
    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final Set<String> lookingUp = ConcurrentHashMap.newKeySet();

    public ActivityController(JdbcTemplate jdbc, AdminAuth auth, AuditService audit) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.audit = audit;
    }

    public record Event(String kind, String title, String name, String business, String place, JsonNode data) {}

    @PostMapping("/api/activity")
    public Map<String, Object> add(@RequestHeader(value = "X-Client-Id", required = false) String client, @RequestBody Event e,
                                   HttpServletRequest req) {
        if (client == null || !client.matches("[A-Za-z0-9_-]{8,64}")) throw ApiException.badRequest("Missing browser id");
        if (e.kind() == null || !KINDS.contains(e.kind())) throw ApiException.badRequest("Unknown kind");
        String visitor = hash(client);
        String data = e.data() == null ? "{}" : e.data().toString();
        if (data.length() > MAX_DATA) data = "{\"note\":\"details too large to keep\"}";
        String ip = ipOf(req);
        jdbc.update("INSERT INTO activity_log(ts, visitor, kind, title, person_name, business, place, data, ip, location) VALUES (?,?,?,?,?,?,?,?,?,?)",
                System.currentTimeMillis(), visitor, e.kind(), cut(e.title(), 200), cut(e.name(), 80), cut(e.business(), 100), cut(e.place(), 150), data,
                ip, locationOf(ip));
        jdbc.update("DELETE FROM activity_log WHERE visitor = ? AND id NOT IN (SELECT id FROM activity_log WHERE visitor = ? ORDER BY id DESC LIMIT " + MAX_PER_VISITOR + ")",
                visitor, visitor);
        return Map.of("ok", true);
    }

    @GetMapping("/api/admin/activity")
    public List<Map<String, Object>> visitors(HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        return jdbc.queryForList("SELECT visitor, MIN(ts) AS first, MAX(ts) AS last, COUNT(*) AS events, "
                + "COUNT(*) FILTER (WHERE kind = 'ANALYSIS') AS analyses, COUNT(*) FILTER (WHERE kind = 'ERROR') AS errors, "
                + "(array_agg(person_name ORDER BY id DESC) FILTER (WHERE person_name <> ''))[1] AS name, "
                + "(array_agg(business ORDER BY id DESC) FILTER (WHERE business <> ''))[1] AS business, "
                + "(array_agg(place ORDER BY id DESC) FILTER (WHERE place <> ''))[1] AS place, "
                + "(array_agg(ip ORDER BY id DESC) FILTER (WHERE ip <> ''))[1] AS ip, "
                + "(array_agg(location ORDER BY id DESC) FILTER (WHERE location IS NOT NULL))[1] AS location, "
                + "COUNT(DISTINCT ip) AS ips "
                + "FROM activity_log GROUP BY visitor ORDER BY MAX(ts) DESC LIMIT 500");
    }

    @GetMapping("/api/admin/activity/{visitor}")
    public List<Map<String, Object>> timeline(@PathVariable String visitor, HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        return jdbc.queryForList("SELECT ts, kind, title, data, ip, location FROM activity_log WHERE visitor = ? ORDER BY id DESC", visitor);
    }

    @DeleteMapping("/api/admin/activity/{visitor}")
    public Map<String, Object> erase(@PathVariable String visitor, HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        int n = jdbc.update("DELETE FROM activity_log WHERE visitor = ?", visitor);
        if (n == 0) throw ApiException.notFound("Visitor");
        audit.record(auth.actor(req), "ACTIVITY_ERASE", "activity", visitor, "records: " + n);
        return Map.of("deleted", n);
    }

    @Scheduled(initialDelay = 60_000L, fixedDelay = 24 * 3600_000L)
    void expire() {
        jdbc.update("DELETE FROM activity_log WHERE ts < ?", System.currentTimeMillis() - KEEP_MS);
        jdbc.update("DELETE FROM ip_places WHERE fetched < ?", System.currentTimeMillis() - GEO_KEEP_MS);
    }

    // ---------- IP address and approximate place ----------

    /**
     * The visitor's address. A forwarded address is trusted only when the request came through a proxy on this machine
     * or the hosting provider's private network. Proxies add addresses on the right, so the right-most public address is
     * the one the first trusted proxy saw; anything further left was sent by the visitor and could be made up.
     */
    private static String ipOf(HttpServletRequest req) {
        String remote = req.getRemoteAddr();
        String fwd = req.getHeader("X-Forwarded-For");
        if (fwd != null && !fwd.isBlank() && isLocal(remote)) {
            String[] hops = fwd.split(",");
            for (int i = hops.length - 1; i >= 0; i--) {
                String hop = hops[i].strip().replaceFirst("^::ffff:", "");
                if (!hop.matches("[0-9a-fA-F:.]{2,45}")) break;
                if (!isLocal(hop)) return hop;
                if (i == 0) return hop;
            }
        }
        return remote == null ? "" : remote.replaceFirst("^::ffff:", "");
    }

    private static boolean isLocal(String ip) {
        if (ip == null || ip.isBlank()) return true;
        try {
            if (!ip.matches("[0-9a-fA-F:.]{2,45}")) return true;
            InetAddress a = InetAddress.getByName(ip);
            return a.isLoopbackAddress() || a.isSiteLocalAddress() || a.isLinkLocalAddress() || a.isAnyLocalAddress()
                    || ip.toLowerCase(Locale.ROOT).startsWith("fc") || ip.toLowerCase(Locale.ROOT).startsWith("fd");
        } catch (Exception e) {
            return true;
        }
    }

    /** The cached place for an IP, or null while it is being looked up. */
    private String locationOf(String ip) {
        if (isLocal(ip)) return LOCAL;
        List<String> hit = jdbc.queryForList("SELECT location FROM ip_places WHERE ip = ? AND fetched > ?", String.class,
                ip, System.currentTimeMillis() - GEO_KEEP_MS);
        if (!hit.isEmpty()) return hit.get(0);
        if (lookingUp.add(ip)) Thread.ofVirtual().start(() -> lookUp(ip));
        return null;
    }

    private void lookUp(String ip) {
        try {
            HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create("http://ip-api.com/json/" + ip
                            + "?fields=status,message,country,regionName,city,district,isp"))
                    .timeout(Duration.ofSeconds(8)).header("User-Agent", "GRAMMIND/1.0").GET().build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (r.statusCode() != 200) { log.warn("IP place lookup answered {}", r.statusCode()); return; }
            JsonNode d = json.readTree(r.body());
            if (!"success".equals(d.path("status").asText())) { log.warn("IP place lookup: {}", d.path("message").asText()); return; }
            List<String> parts = new ArrayList<>();
            for (String k : List.of("district", "city", "regionName", "country")) {
                String v = d.path(k).asText("").strip();
                if (!v.isEmpty() && !parts.contains(v)) parts.add(v);
            }
            String place = cut(String.join(", ", parts) + (d.path("isp").asText("").isBlank() ? "" : " (" + d.path("isp").asText().strip() + ")"), 120);
            if (place.isEmpty()) return;
            jdbc.update("INSERT INTO ip_places(ip, location, fetched) VALUES (?,?,?) ON CONFLICT (ip) DO UPDATE SET location = EXCLUDED.location, fetched = EXCLUDED.fetched",
                    ip, place, System.currentTimeMillis());
            jdbc.update("UPDATE activity_log SET location = ? WHERE ip = ? AND location IS NULL", place, ip);
        } catch (Exception e) {
            log.warn("IP place lookup failed: {}", e.toString());
        } finally {
            lookingUp.remove(ip);
        }
    }

    private static String hash(String client) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(client.getBytes(StandardCharsets.UTF_8))).substring(0, 16);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static String cut(String s, int max) {
        if (s == null) return "";
        String v = s.replace("\u0000", "").strip();
        return v.length() > max ? v.substring(0, max) : v;
    }
}
