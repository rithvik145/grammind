package com.grammind.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Writes in-app notifications (shown in the bell menu). People who opted in also get a WhatsApp or SMS alert,
 * handed to the webhook in ALERT_WEBHOOK_URL as JSON {channel, phone, message}. The webhook belongs to whichever
 * messaging provider the team uses. Without it nothing leaves this computer.
 */
@Component
public class Notifier {
    private static final Logger log = LoggerFactory.getLogger(Notifier.class);
    private final JdbcTemplate jdbc;
    private final String webhook;
    private final String token;
    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public Notifier(JdbcTemplate jdbc, @Value("${grammind.alert-webhook:}") String webhook,
                    @Value("${grammind.alert-token:}") String token) {
        this.jdbc = jdbc;
        this.webhook = webhook.strip();
        this.token = token.strip();
    }

    public boolean sendingOn() { return !webhook.isEmpty(); }

    public void send(String recipient, String message, String link) {
        if (recipient == null || recipient.startsWith("demo-")) return;
        String m = message.length() > 400 ? message.substring(0, 400) : message;
        jdbc.update("INSERT INTO notifications(recipient, ts, message, link) VALUES (?,?,?,?)",
                recipient, System.currentTimeMillis(), m, link);
        if (sendingOn()) alert(recipient, m);
    }

    private void alert(String recipient, String message) {
        List<Map<String, Object>> pref = jdbc.queryForList("SELECT channel, phone FROM alert_prefs WHERE client_id = ?", recipient);
        if (pref.isEmpty()) return;
        try {
            HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(webhook)).timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(Map.of(
                            "channel", pref.get(0).get("channel"), "phone", pref.get(0).get("phone"),
                            "message", "GRAMMIND: " + message))));
            if (!token.isEmpty()) b.header("Authorization", "Bearer " + token);
            // sent in the background so a slow provider never delays the visitor; the number is not logged
            http.sendAsync(b.build(), HttpResponse.BodyHandlers.discarding()).whenComplete((r, e) -> {
                if (e != null) log.warn("Alert not sent: {}", e.getClass().getSimpleName());
                else if (r.statusCode() >= 300) log.warn("Alert webhook answered {}", r.statusCode());
            });
        } catch (Exception e) {
            log.warn("Alert not sent: {}", e.getClass().getSimpleName());
        }
    }
}
