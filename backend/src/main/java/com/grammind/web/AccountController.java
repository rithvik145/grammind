package com.grammind.web;

import com.grammind.service.ApiException;
import com.grammind.service.MarketService;
import com.grammind.service.Notifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Keeps a visitor's data reachable after clearing the browser or changing phones, and holds alert choices.
 *   POST   /api/account/recovery        new recovery code for this browser (replaces the old one)
 *   POST   /api/account/restore {code}  the account id behind a code
 *   GET    /api/account/alerts          the alert choice and whether sending is switched on
 *   PUT    /api/account/alerts {channel, phone, consent}
 *   DELETE /api/account/alerts
 * The code has 12 characters (about 60 bits), because a short numeric code could be guessed. Only its hash is stored.
 */
@RestController
@RequestMapping("/api/account")
public class AccountController {
    private static final String CLIENT = "X-Client-Id";
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // no 0/O or 1/I
    private final SecureRandom random = new SecureRandom();
    private final JdbcTemplate jdbc;
    private final Notifier notifier;

    public AccountController(JdbcTemplate jdbc, Notifier notifier) {
        this.jdbc = jdbc;
        this.notifier = notifier;
    }

    @PostMapping("/recovery")
    public Map<String, Object> create(@RequestHeader(value = CLIENT, required = false) String client) {
        String o = MarketService.owner(client);
        StringBuilder code = new StringBuilder();
        for (int i = 0; i < 12; i++) code.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        jdbc.update("INSERT INTO recovery_codes(client_id, code_hash, created) VALUES (?,?,?) " +
                "ON CONFLICT (client_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, created = EXCLUDED.created",
                o, hash(code.toString()), System.currentTimeMillis());
        return Map.of("code", code.substring(0, 4) + "-" + code.substring(4, 8) + "-" + code.substring(8));
    }

    public record RestoreRequest(String code) {}

    @PostMapping("/restore")
    public Map<String, Object> restore(@RequestBody RestoreRequest r) {
        String code = r.code() == null ? "" : r.code().toUpperCase().replaceAll("[^A-Z0-9]", "");
        List<String> found = code.length() != 12 ? List.of()
                : jdbc.queryForList("SELECT client_id FROM recovery_codes WHERE code_hash = ?", String.class, hash(code));
        if (found.isEmpty()) throw ApiException.badRequest("That recovery code is not recognised. Check the letters and numbers.");
        return Map.of("clientId", found.get(0));
    }

    public record AlertRequest(String channel, String phone, Boolean consent) {}

    @GetMapping("/alerts")
    public Map<String, Object> alerts(@RequestHeader(value = CLIENT, required = false) String client) {
        List<Map<String, Object>> row = jdbc.queryForList("SELECT channel, phone FROM alert_prefs WHERE client_id = ?", MarketService.owner(client));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("sendingOn", notifier.sendingOn());
        if (!row.isEmpty()) {
            String p = (String) row.get(0).get("phone");
            out.put("channel", row.get(0).get("channel"));
            out.put("phone", p.substring(0, 3) + "******" + p.substring(p.length() - 3));
        }
        return out;
    }

    @PutMapping("/alerts")
    public Map<String, Object> save(@RequestHeader(value = CLIENT, required = false) String client, @RequestBody AlertRequest r) {
        String o = MarketService.owner(client);
        String channel = r.channel() == null ? "" : r.channel().toLowerCase();
        if (!channel.equals("whatsapp") && !channel.equals("sms")) throw ApiException.badRequest("Choose WhatsApp or SMS");
        String phone = r.phone() == null ? "" : r.phone().replaceAll("[\\s-]", "").replaceFirst("^(\\+91|91(?=\\d{10}$)|0(?=\\d{10}$))", "");
        if (!phone.matches("[6-9]\\d{9}")) throw ApiException.badRequest("Enter a 10-digit Indian mobile number");
        if (!Boolean.TRUE.equals(r.consent())) throw ApiException.badRequest("Tick the box to agree to receive alerts");
        jdbc.update("INSERT INTO alert_prefs(client_id, channel, phone, consent_at) VALUES (?,?,?,?) " +
                "ON CONFLICT (client_id) DO UPDATE SET channel = EXCLUDED.channel, phone = EXCLUDED.phone, consent_at = EXCLUDED.consent_at",
                o, channel, "+91" + phone, System.currentTimeMillis());
        return alerts(client);
    }

    @DeleteMapping("/alerts")
    public Map<String, Object> stop(@RequestHeader(value = CLIENT, required = false) String client) {
        jdbc.update("DELETE FROM alert_prefs WHERE client_id = ?", MarketService.owner(client));
        return alerts(client);
    }

    private static String hash(String s) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
