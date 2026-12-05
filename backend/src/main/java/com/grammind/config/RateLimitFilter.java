package com.grammind.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import com.grammind.web.ClientIp;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Per-IP request limits for the sensitive endpoints, one fixed window per minute:
 *   /api/admin/login   20 a minute   (sign-in attempts)
 *   /api/admin/*      120 a minute   (team console)
 *   /api/export/*      20 a minute   (exports can contain personal data)
 *   /api/chat/ask      30 a minute   (Gigi; on top of the per-visitor hourly cap)
 *   /api/shops         30 a minute   (shared free map services behind it)
 *   /api/activity     120 a minute   (visitor activity records)
 *   /api/account/      15 a minute   (recovery codes, alert numbers)
 *   /api/report/       10 a minute   (PDF reports)
 * Answers 429 with a short message when a limit is hit.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {
    private static final long WINDOW_MS = 60_000L;

    private record Rule(String prefix, int perMinute) {}
    private static final Rule[] RULES = {
            new Rule("/api/admin/login", 20),
            new Rule("/api/admin/", 120),
            new Rule("/api/export/", 20),
            new Rule("/api/chat/ask", 30),
            new Rule("/api/shops", 30),
            new Rule("/api/activity", 120),
            new Rule("/api/account/", 15),
            new Rule("/api/report/", 10),
    };

    private static final Set<String> COUNTED = Set.of("GET", "POST", "PUT", "DELETE");

    private record Window(long start, int count) {}
    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private volatile long lastSweep = System.currentTimeMillis();

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String path = req.getRequestURI();
        Rule rule = null;
        for (Rule r : RULES) {
            if (path.startsWith(r.prefix())) { rule = r; break; }
        }
        // CORS pre-flight (OPTIONS) and HEAD are never counted
        if (rule == null || !COUNTED.contains(req.getMethod())) {
            chain.doFilter(req, res);
            return;
        }
        long now = System.currentTimeMillis();
        sweep(now);
        // per visitor, not per proxy: behind Render every request comes from the same proxy address
        String key = rule.prefix() + "|" + ClientIp.of(req);
        Window w = windows.compute(key, (k, old) -> {
            if (old == null || now - old.start() >= WINDOW_MS) return new Window(now, 1);
            return new Window(old.start(), old.count() + 1);
        });
        if (w.count() > rule.perMinute()) {
            res.setStatus(429);
            res.setHeader("Retry-After", "60");
            res.setContentType("application/json");
            // "message" is the key every other API error uses, so the pages show this text instead of a generic error
            res.getWriter().write("{\"message\":\"Too many requests. Please wait a minute and try again.\"}");
            return;
        }
        chain.doFilter(req, res);
    }

    /** Drops expired windows now and then so the map cannot grow without limit. */
    private void sweep(long now) {
        if (now - lastSweep < WINDOW_MS) return;
        lastSweep = now;
        windows.entrySet().removeIf(e -> now - e.getValue().start() >= WINDOW_MS);
    }
}
