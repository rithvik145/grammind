package com.grammind.web;

import com.grammind.service.AdminAuth;
import com.grammind.service.AdminAuth.Role;
import com.grammind.service.SourceWatchService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** Scheme source watch, for the team console. Any signed-in team member can see and resolve alerts. */
@RestController
@RequestMapping("/api/admin/watch")
public class WatchController {
    private final JdbcTemplate jdbc;
    private final AdminAuth auth;
    private final SourceWatchService watch;

    public WatchController(JdbcTemplate jdbc, AdminAuth auth, SourceWatchService watch) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.watch = watch;
    }

    @GetMapping
    public Map<String, Object> list(HttpServletRequest req) {
        auth.require(req, Role.MODERATOR);
        List<Map<String, Object>> alerts = jdbc.queryForList(
                "SELECT id, scheme_id, scheme_name, url, reason, created FROM watch_alerts WHERE resolved = FALSE ORDER BY created DESC LIMIT 200");
        List<Map<String, Object>> pages = jdbc.queryForList(
                "SELECT scheme_id, url, status, checked, changed FROM source_watch ORDER BY scheme_id");
        return Map.of("alerts", alerts, "pages", pages);
    }

    @PostMapping("/run")
    public Map<String, Object> runNow(HttpServletRequest req) {
        auth.require(req, Role.MODERATOR);
        return watch.run();
    }

    @PostMapping("/{id}/resolve")
    public Map<String, Object> resolve(@PathVariable long id, HttpServletRequest req) {
        auth.require(req, Role.MODERATOR);
        jdbc.update("UPDATE watch_alerts SET resolved = TRUE WHERE id = ?", id);
        return Map.of("id", id, "resolved", true);
    }
}
