package com.grammind.web;

import com.grammind.service.AdminAuth;
import com.grammind.service.AuditService;
import com.grammind.service.AdminAuth.Login;
import com.grammind.service.AdminAuth.Role;
import com.grammind.service.ApiException;
import com.grammind.service.MarketService;
import com.grammind.service.MarketService.InterestRow;
import com.grammind.service.Notifier;
import com.grammind.service.SchemeService;
import com.grammind.service.SchemeService.Scheme;
import com.grammind.service.SchemeService.SchemeSubmit;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Admin sign-in and moderation. Everything except /login needs a bearer token (or the admin key header).
 *   POST /api/admin/login {username, password} -> {token, username, role, expires}
 *   GET/POST /api/admin/users, DELETE /api/admin/users/{username}   team accounts (full access only)
 *   GET  /api/admin/summary              counts waiting for review
 *   GET  /api/admin/listings?status=     listings by moderation status (PENDING default)
 *   POST /api/admin/listings/{id}/review {decision: APPROVED|REJECTED, note}
 *   GET  /api/admin/schemes?status=      schemes by status
 *   POST /api/admin/schemes              add a scheme (approved immediately)
 *   POST /api/admin/schemes/{id}/review  approve or reject a suggestion
 *   DELETE /api/admin/schemes/{id}       admin role only
 *   GET  /api/admin/interests?status=    every investor interest
 *   POST /api/admin/listings, PUT/DELETE /api/admin/listings/{id}   team adds, edits, removes listings (full access)
 *   PUT  /api/admin/schemes/{id}         edit a scheme (full access)
 */
@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final AdminAuth auth;
    private final JdbcTemplate jdbc;
    private final SchemeService schemes;
    private final MarketService market;
    private final Notifier notifier;

    private final AuditService audit;

    public AdminController(AdminAuth auth, JdbcTemplate jdbc, SchemeService schemes, MarketService market, Notifier notifier, AuditService audit) {
        this.auth = auth;
        this.jdbc = jdbc;
        this.schemes = schemes;
        this.market = market;
        this.notifier = notifier;
        this.audit = audit;
    }

    public record LoginRequest(String username, String password) {}
    public record MemberRequest(String username, String password, String role) {}
    public record ReviewRequest(String decision, String note) {}
    public record ListingForm(String businessType, String state, String district, String village, BigDecimal fundingRequired,
                              BigDecimal ownerContribution, BigDecimal monthlySurplus, BigDecimal dscr, BigDecimal breakEven,
                              String riskLevel, String udyam) {}

    private static final SecureRandom RANDOM = new SecureRandom();

    private static String text(String v, int max) {
        if (v == null) return null;
        String t = v.strip();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }

    private static BigDecimal amount(BigDecimal v, String what, boolean allowNegative) {
        if (v == null) return null;
        if (!allowNegative && v.signum() < 0) throw ApiException.badRequest(what + " cannot be negative");
        if (v.abs().compareTo(new BigDecimal("100000000000")) > 0) throw ApiException.badRequest(what + " is too large");
        return v;
    }

    /** Checks a listing form and returns the values in table column order. */
    private static Object[] listingValues(ListingForm f) {
        String type = text(f.businessType(), 200);
        if (type == null) throw ApiException.badRequest("Business type is required");
        BigDecimal need = amount(f.fundingRequired(), "Funding required", false);
        if (need == null) throw ApiException.badRequest("Funding required is needed");
        BigDecimal dscr = amount(f.dscr(), "DSCR", false);
        if (dscr != null && dscr.compareTo(new BigDecimal("999999")) > 0) throw ApiException.badRequest("DSCR is too large");
        String risk = f.riskLevel() == null || f.riskLevel().isBlank() ? null : f.riskLevel().strip();
        if (risk != null && !risk.equals("Low") && !risk.equals("Moderate") && !risk.equals("High"))
            throw ApiException.badRequest("Risk must be Low, Moderate or High");
        String udyam = text(f.udyam(), 40);
        if (udyam != null) udyam = udyam.toUpperCase();
        String decision = dscr == null ? null : dscr.compareTo(new BigDecimal("1.35")) >= 0 ? "go" : dscr.compareTo(BigDecimal.ONE) >= 0 ? "modify" : "risk";
        return new Object[]{type, text(f.state(), 60), text(f.district(), 60), text(f.village(), 80), need,
                amount(f.ownerContribution(), "Owner contribution", false), amount(f.monthlySurplus(), "Monthly surplus", true),
                dscr, amount(f.breakEven(), "Break-even", false), risk, decision, udyam};
    }

    @PostMapping("/listings")
    public Map<String, Object> addListing(@RequestBody ListingForm f, HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        Object[] v = listingValues(f);
        byte[] b = new byte[8];
        RANDOM.nextBytes(b);
        String hex = HexFormat.of().formatHex(b);
        String id = "t_" + hex.substring(0, 12);
        jdbc.update("INSERT INTO listings(id, owner, demo, business_type, state, district, village, funding_required, owner_contribution, " +
                        "monthly_surplus, dscr, break_even, risk_level, decision_key, udyam, updated, status) VALUES (?,?,FALSE,?,?,?,?,?,?,?,?,?,?,?,?,?,'APPROVED')",
                id, "team_" + hex, v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8], v[9], v[10], v[11], System.currentTimeMillis());
        audit.record(auth.actor(req), "LISTING_ADD", "listing", id, v[0] + " | published by the team");
        return Map.of("id", id, "status", "APPROVED");
    }

    @PutMapping("/listings/{id}")
    public Map<String, Object> editListing(@PathVariable String id, @RequestBody ListingForm f, HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        Object[] v = listingValues(f);
        int n = jdbc.update("UPDATE listings SET business_type=?, state=?, district=?, village=?, funding_required=?, owner_contribution=?, " +
                        "monthly_surplus=?, dscr=?, break_even=?, risk_level=?, decision_key=?, udyam=?, updated=?, " +
                        "verified = verified AND udyam IS NOT DISTINCT FROM ? WHERE id = ?",
                v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8], v[9], v[10], v[11], System.currentTimeMillis(), v[11], id);
        if (n == 0) throw ApiException.notFound("Listing");
        audit.record(auth.actor(req), "LISTING_EDIT", "listing", id, v[0] + " | edited by the team");
        List<Map<String, Object>> row = jdbc.queryForList("SELECT owner, demo FROM listings WHERE id = ?", id);
        if (!row.isEmpty() && !Boolean.TRUE.equals(row.get(0).get("demo")))
            notifier.send((String) row.get(0).get("owner"), "The GRAMMIND team updated the details of your listing \"" + v[0] + "\"", "market");
        return Map.of("id", id);
    }

    @DeleteMapping("/listings/{id}")
    public Map<String, Object> deleteListing(@PathVariable String id, HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        List<Map<String, Object>> row = jdbc.queryForList("SELECT owner, business_type, demo FROM listings WHERE id = ?", id);
        if (row.isEmpty()) throw ApiException.notFound("Listing");
        jdbc.update("DELETE FROM shortlist WHERE item_type = 'LISTING' AND item_id = ?", id);
        jdbc.update("DELETE FROM listings WHERE id = ?", id);
        audit.record(auth.actor(req), "LISTING_DELETE", "listing", id, row.get(0).get("business_type") + " | removed by the team");
        if (!Boolean.TRUE.equals(row.get(0).get("demo")))
            notifier.send((String) row.get(0).get("owner"), "The GRAMMIND team removed your listing \"" + row.get(0).get("business_type") + "\"", "market");
        return Map.of("ok", true);
    }

    @PutMapping("/schemes/{id}")
    public Map<String, Object> editScheme(@PathVariable String id, @RequestBody SchemeSubmit r, HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        schemes.update(id, r);
        audit.record(auth.actor(req), "SCHEME_EDIT", "scheme", id, r.name() == null ? "" : r.name().strip());
        return Map.of("id", id);
    }

    @PostMapping("/login")
    public Login login(@RequestBody LoginRequest r, HttpServletRequest req) {
        return auth.login(r.username(), r.password(), req.getRemoteAddr());
    }

    @PostMapping("/logout")
    public Map<String, Object> logout(HttpServletRequest req) {
        auth.logout(req);
        return Map.of("ok", true);
    }

    @GetMapping("/me")
    public Map<String, Object> me(HttpServletRequest req) {
        Role role = auth.require(req, Role.MODERATOR);
        return Map.of("role", role, "username", auth.userOf(req), "builtIn", auth.isBuiltIn(auth.userOf(req)), "expires", auth.expiresOf(req));
    }

    public record PasswordRequest(String current, String next) {}

    @PostMapping("/password")
    public Map<String, Object> password(@RequestBody PasswordRequest r, HttpServletRequest req) {
        auth.require(req, Role.MODERATOR);
        auth.changePassword(req, r.current(), r.next());
        audit.record(auth.actor(req), "PASSWORD_CHANGE", "team", auth.userOf(req), "changed own password");
        return Map.of("ok", true);
    }

    @GetMapping("/users")
    public List<AdminAuth.Member> users(HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        return auth.members();
    }

    @PostMapping("/users")
    public AdminAuth.Member addUser(@RequestBody MemberRequest r, HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        AdminAuth.Member m = auth.addMember(r.username(), r.password(), r.role());
        audit.record(auth.actor(req), "TEAM_ADD", "team", m.username(), m.role() == Role.ADMIN ? "full access" : "limited access");
        return m;
    }

    @DeleteMapping("/users/{username:.+}")
    public Map<String, Object> removeUser(@PathVariable String username, HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        String removed = auth.removeMember(username, req);
        audit.record(auth.actor(req), "TEAM_REMOVE", "team", removed, "account removed");
        return Map.of("ok", true);
    }

    @GetMapping("/summary")
    public Map<String, Object> summary(HttpServletRequest req) {
        Role role = auth.require(req, Role.MODERATOR);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("liveListings", jdbc.queryForObject("SELECT COUNT(*) FROM listings WHERE status = 'APPROVED'", Long.class));
        m.put("liveSchemes", jdbc.queryForObject("SELECT COUNT(*) FROM schemes WHERE status = 'APPROVED'", Long.class));
        m.put("totalInterests", jdbc.queryForObject("SELECT COUNT(*) FROM interests", Long.class));
        m.put("sourceAlerts", jdbc.queryForObject("SELECT COUNT(*) FROM watch_alerts WHERE resolved = FALSE", Long.class));
        if (role == Role.ADMIN) {
            long today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Kolkata")).atStartOfDay(java.time.ZoneId.of("Asia/Kolkata")).toInstant().toEpochMilli();
            m.put("visitorsToday", jdbc.queryForObject("SELECT COUNT(DISTINCT visitor) FROM activity_log WHERE ts >= ?", Long.class, today));
            m.put("analysesToday", jdbc.queryForObject("SELECT COUNT(*) FROM activity_log WHERE ts >= ? AND kind = 'ANALYSIS'", Long.class, today));
            m.put("errorsToday", jdbc.queryForObject("SELECT COUNT(*) FROM activity_log WHERE ts >= ? AND kind = 'ERROR'", Long.class, today));
        }
        m.put("pendingListings", jdbc.queryForObject("SELECT COUNT(*) FROM listings WHERE status = 'PENDING'", Long.class));
        m.put("pendingSchemes", jdbc.queryForObject("SELECT COUNT(*) FROM schemes WHERE status = 'PENDING'", Long.class));
        m.put("newInterests", jdbc.queryForObject("SELECT COUNT(*) FROM interests WHERE status = 'NEW'", Long.class));
        m.put("pendingChats", jdbc.queryForObject("SELECT COUNT(*) FROM chat_questions WHERE status = 'PENDING'", Long.class));
        return m;
    }

    @GetMapping("/listings")
    public List<Map<String, Object>> listings(@RequestParam(defaultValue = "PENDING") String status, HttpServletRequest req) {
        auth.require(req, Role.MODERATOR);
        String base = "SELECT id, business_type, state, district, village, funding_required, owner_contribution, monthly_surplus, dscr, break_even, " +
                "risk_level, udyam, demo, status, review_note, updated, verified, verified_note FROM listings ";
        if ("ALL".equalsIgnoreCase(status)) return jdbc.queryForList(base + "ORDER BY updated DESC LIMIT 500");
        return jdbc.queryForList(base + "WHERE status = ? ORDER BY updated DESC LIMIT 500", status.toUpperCase());
    }

    @PostMapping("/listings/{id}/review")
    public Map<String, Object> reviewListing(@PathVariable String id, @RequestBody ReviewRequest r, HttpServletRequest req) {
        Role role = auth.require(req, Role.MODERATOR);
        String d = r.decision() == null ? "" : r.decision().toUpperCase();
        if (!d.equals("APPROVED") && !d.equals("REJECTED")) throw ApiException.badRequest("decision must be APPROVED or REJECTED");
        String note = r.note() == null ? null : r.note().strip();
        if (d.equals("REJECTED") && (note == null || note.isEmpty())) throw ApiException.badRequest("Say why the listing is rejected so the owner can fix it");
        if (note != null && note.length() > 300) note = note.substring(0, 300);
        List<Map<String, Object>> row = jdbc.queryForList("SELECT owner, business_type FROM listings WHERE id = ?", id);
        if (row.isEmpty()) throw ApiException.notFound("Listing");
        jdbc.update("UPDATE listings SET status = ?, review_note = ? WHERE id = ?", d, note, id);
        audit.record(auth.actor(req), "LISTING_REVIEW", "listing", id, d + (note == null || note.isEmpty() ? "" : " | note: " + note));
        notifier.send((String) row.get(0).get("owner"), "Your listing \"" + row.get(0).get("business_type") + "\" was " + d.toLowerCase()
                + (note == null || note.isEmpty() ? "" : ": " + note), "market");
        return Map.of("id", id, "status", d);
    }

    public record VerifyRequest(Boolean verified, String note) {}

    /** Grants or removes the "Verified Business" badge. The moderator must say how the registration was checked. */
    @PostMapping("/listings/{id}/verify")
    public Map<String, Object> verifyListing(@PathVariable String id, @RequestBody VerifyRequest r, HttpServletRequest req) {
        Role role = auth.require(req, Role.MODERATOR);
        boolean on = Boolean.TRUE.equals(r.verified());
        String note = r.note() == null ? "" : r.note().strip();
        if (note.length() > 300) note = note.substring(0, 300);
        List<Map<String, Object>> row = jdbc.queryForList("SELECT owner, business_type, udyam, demo FROM listings WHERE id = ?", id);
        if (row.isEmpty()) throw ApiException.notFound("Listing");
        if (on) {
            if (Boolean.TRUE.equals(row.get(0).get("demo"))) throw ApiException.badRequest("Sample listings cannot be verified");
            String udyam = String.valueOf(row.get(0).get("udyam")).strip().toUpperCase();
            if (!udyam.matches("UDYAM-[A-Z]{2}-\\d{2}-\\d{7}")) throw ApiException.badRequest("This listing has no complete Udyam number (UDYAM-XX-00-0000000)");
            if (note.length() < 5) throw ApiException.badRequest("Say how you checked the registration");
        }
        jdbc.update("UPDATE listings SET verified = ?, verified_note = ?, verified_at = ? WHERE id = ?",
                on, on ? note : null, on ? System.currentTimeMillis() : null, id);
        audit.record(auth.actor(req), "LISTING_VERIFY", "listing", id, (on ? "VERIFIED" : "BADGE REMOVED") + (note.isEmpty() ? "" : " | " + note));
        notifier.send((String) row.get(0).get("owner"), "Your listing \"" + row.get(0).get("business_type") + "\" "
                + (on ? "now shows the Verified Business badge" : "no longer shows the Verified Business badge"), "market");
        return Map.of("id", id, "verified", on);
    }

    @GetMapping("/schemes")
    public List<Scheme> schemeList(@RequestParam(defaultValue = "PENDING") String status, HttpServletRequest req) {
        auth.require(req, Role.MODERATOR);
        return schemes.byStatus(status);
    }

    @PostMapping("/schemes")
    public Map<String, Object> addScheme(@RequestBody SchemeSubmit r, HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        String id = schemes.create(r, "admin", true);
        audit.record(auth.actor(req), "SCHEME_ADD", "scheme", id, r.name() == null ? "" : r.name().strip());
        return Map.of("id", id, "status", "APPROVED");
    }

    @PostMapping("/schemes/{id}/review")
    public Map<String, Object> reviewScheme(@PathVariable String id, @RequestBody ReviewRequest r, HttpServletRequest req) {
        Role role = auth.require(req, Role.MODERATOR);
        if ("REJECTED".equalsIgnoreCase(r.decision()) && (r.note() == null || r.note().isBlank()))
            throw ApiException.badRequest("Say why the scheme is rejected");
        schemes.review(id, r.decision(), r.note());
        audit.record(auth.actor(req), "SCHEME_REVIEW", "scheme", id,
                r.decision().toUpperCase() + (r.note() == null || r.note().isBlank() ? "" : " | note: " + r.note().strip()));
        return Map.of("id", id, "status", r.decision().toUpperCase());
    }

    @DeleteMapping("/schemes/{id}")
    public Map<String, Object> deleteScheme(@PathVariable String id, HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        schemes.delete(id);
        audit.record(auth.actor(req), "SCHEME_DELETE", "scheme", id, "deleted");
        return Map.of("ok", true);
    }

    @GetMapping("/interests")
    public List<InterestRow> interests(@RequestParam(defaultValue = "ALL") String status, HttpServletRequest req) {
        auth.require(req, Role.MODERATOR);
        return market.allInterests(status);
    }
}
