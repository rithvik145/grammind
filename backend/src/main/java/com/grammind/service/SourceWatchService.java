package com.grammind.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Watches the official page behind each approved scheme. Runs weekly (and on demand from the team console).
 * The first check of a page records a baseline. After that, the alerts for an admin to review are:
 *   - the page text changed (dates, times and "last updated" lines are ignored, so routine noise does not count)
 *   - the page used to work and is now blocked by the site, or does not answer at all (reported separately)
 *   - the official link now leads to a different address (a moved or replaced page)
 * Nothing is edited automatically: scheme details only change when someone approves the update.
 */
@Service
public class SourceWatchService {
    private static final Logger log = LoggerFactory.getLogger(SourceWatchService.class);
    private static final int MAX_BYTES = 1_500_000;
    /** Bump this when the text cleaning changes; older fingerprints are then re-baselined quietly, not alerted. */
    private static final String HASH_VERSION = "v2:";
    private static final String MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";

    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10))
            .followRedirects(HttpClient.Redirect.NORMAL).build();

    public SourceWatchService(JdbcTemplate jdbc, AuditService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    @Scheduled(cron = "${grammind.watch.cron:0 0 3 * * MON}")
    public void scheduled() { run(); }

    /** Checks every approved scheme's official page once. Returns a summary. */
    public synchronized Map<String, Object> run() {
        int checked = 0, baseline = 0, changed = 0, unreachable = 0, moved = 0;
        List<Map<String, Object>> schemes = jdbc.queryForList(
                "SELECT id, name, url FROM schemes WHERE url IS NOT NULL AND url <> '' AND status = 'APPROVED'");
        for (Map<String, Object> s : schemes) {
            String id = (String) s.get("id"), url = (String) s.get("url"), name = (String) s.get("name");
            Map<String, Object> prev = jdbc.queryForList(
                    "SELECT hash, status, final_url FROM source_watch WHERE scheme_id = ?", id).stream().findFirst().orElse(null);
            String prevHash = prev == null ? null : (String) prev.get("hash");
            String prevFinal = prev == null ? null : (String) prev.get("final_url");
            int prevStatus = prev == null || prev.get("status") == null ? 0 : ((Number) prev.get("status")).intValue();
            long now = System.currentTimeMillis();
            checked++;

            int status = 0;
            String hash = null, finalUrl = null, problem = null;
            try {
                HttpResponse<byte[]> r = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20))
                        .header("User-Agent", "Mozilla/5.0 (GRAMMIND scheme watch; contact the team)").GET().build(),
                        HttpResponse.BodyHandlers.ofByteArray());
                status = r.statusCode();
                finalUrl = r.uri().toString();
                if (status < 400) hash = HASH_VERSION + digest(text(r.body()));
                else problem = blockedMessage(status);
            } catch (Exception e) {
                status = 0;
                problem = "The official page did not answer (no connection or timeout).";
                log.info("Scheme page not reachable: {} ({})", url, e.getClass().getSimpleName());
            }

            if (hash == null) {
                // not usable this week: alert only when a page that worked last time stops working
                unreachable++;
                if (prevStatus > 0 && prevStatus < 400)
                    alert(id, url, name, problem + " It worked on the last check, so open the link and see whether it still works.");
                save(id, url, prevHash, status, now, null, finalUrl == null ? prevFinal : finalUrl);
                continue;
            }

            boolean movedNow = prevFinal != null && finalUrl != null && !sameAddress(prevFinal, finalUrl);
            if (movedNow) {
                moved++;
                alert(id, url, name, "The official link now leads to " + finalUrl + " (it used to lead to " + prevFinal
                        + "). Check that the scheme details still match that page.");
            }

            if (prevHash == null || !prevHash.startsWith(HASH_VERSION)) {
                baseline++;
                save(id, url, hash, status, now, null, finalUrl);
            } else if (!hash.equals(prevHash)) {
                changed++;
                alert(id, url, name, "The official page text has changed since the last check. Open the page and see whether the eligibility, amount or deadline changed.");
                save(id, url, hash, status, now, now, finalUrl);
            } else {
                save(id, url, hash, status, now, null, finalUrl);
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("checked", checked);
        out.put("baseline", baseline);
        out.put("changed", changed);
        out.put("moved", moved);
        out.put("unreachable", unreachable);
        out.put("at", System.currentTimeMillis());
        log.info("Scheme watch: {}", out);
        return out;
    }

    private static String blockedMessage(int status) {
        if (status == 403 || status == 429 || status == 401)
            return "The site is blocking automatic checks (HTTP " + status + ").";
        if (status >= 500)
            return "The official site returned a server error (HTTP " + status + ").";
        return "The official page is missing or moved (HTTP " + status + ").";
    }

    /** Same address ignoring a trailing slash and letter case. */
    static boolean sameAddress(String a, String b) {
        return strip(a).equalsIgnoreCase(strip(b));
    }

    private static String strip(String u) {
        return u.endsWith("/") ? u.substring(0, u.length() - 1) : u;
    }

    private void save(String id, String url, String hash, int status, long now, Long changedAt, String finalUrl) {
        jdbc.update("INSERT INTO source_watch(scheme_id, url, hash, status, checked, changed, final_url) VALUES (?,?,?,?,?,?,?) " +
                        "ON CONFLICT (scheme_id) DO UPDATE SET url = EXCLUDED.url, hash = EXCLUDED.hash, status = EXCLUDED.status, " +
                        "checked = EXCLUDED.checked, changed = COALESCE(EXCLUDED.changed, source_watch.changed), " +
                        "final_url = COALESCE(EXCLUDED.final_url, source_watch.final_url)",
                id, url, hash, status, now, changedAt, finalUrl);
    }

    private void alert(String schemeId, String url, String name, String reason) {
        jdbc.update("INSERT INTO watch_alerts(scheme_id, scheme_name, url, reason, created) VALUES (?,?,?,?,?)",
                schemeId, name, url, reason, System.currentTimeMillis());
        audit.record("Source watch (automatic)", "WATCH_ALERT", "scheme", schemeId, reason);
    }

    /**
     * The page text without markup, scripts, extra spacing, or routine noise (dates, times, "last updated"
     * lines, copyright years), so only real content changes are noticed.
     */
    static String text(byte[] body) {
        String s = new String(body.length > MAX_BYTES ? java.util.Arrays.copyOf(body, MAX_BYTES) : body, StandardCharsets.UTF_8);
        s = s.replaceAll("(?is)<(script|style|noscript)[^>]*>.*?</\\1>", " ");
        s = s.replaceAll("(?s)<!--.*?-->", " ");
        s = s.replaceAll("(?s)<[^>]+>", " ");
        s = s.replaceAll("&nbsp;|&#160;", " ");
        s = s.toLowerCase();
        s = s.replaceAll("\\b(last\\s+)?(updated|modified|revised|published)\\b[^.|]{0,60}", " ");
        s = s.replaceAll("\\b(copyright|©)\\s*\\d{4}\\b", " ");
        s = s.replaceAll("\\b\\d{1,2}[\\s/.-]+(" + MONTHS + ")[a-z]*[\\s/.,-]+\\d{2,4}\\b", " ");
        s = s.replaceAll("\\b(" + MONTHS + ")[a-z]*\\.?\\s+\\d{1,2},?\\s+\\d{4}\\b", " ");
        s = s.replaceAll("\\b\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}\\b", " ");
        s = s.replaceAll("\\b\\d{4}-\\d{2}-\\d{2}\\b", " ");
        s = s.replaceAll("\\b\\d{1,2}:\\d{2}(:\\d{2})?\\s*(am|pm)?\\b", " ");
        return s.replaceAll("\\s+", " ").strip();
    }

    static String digest(String s) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
