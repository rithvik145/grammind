package com.grammind.service;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Role-based team access. Everyone signs in with a username and password.
 *   Role.ADMIN     : FULL access (inbox, add/delete schemes, personal-data exports, reset chats, all review, team accounts)
 *   Role.MODERATOR : LIMITED access (review listings and schemes, track interests only)
 * Two built-in accounts come from .env, so there is always a way in:
 *   MODERATOR_USER (default "moderator") with password MODERATOR_KEY : full access
 *   ADMIN_USER     (default "admin")     with password ADMIN_KEY     : limited access
 * Full-access members add personal accounts, kept in team_users with only a salted password hash.
 * Credentials: POST /api/admin/login {username, password} returns a bearer token (8 hours).
 * Sessions are kept in team_sessions (only a hash of the token), so a backend restart does not sign anyone out.
 * For scripts, send a key in the X-Admin-Key header. Keys are never accepted in the URL (URLs end up in logs).
 */
@Component
public class AdminAuth {
    public enum Role { NONE, MODERATOR, ADMIN }

    private static final long TTL_MS = 8L * 3600_000L;
    private static final int MAX_FAILS = 8;
    private static final long FAIL_WINDOW_MS = 10 * 60_000L;
    private static final int HASH_ROUNDS = 210_000;
    private static final int MIN_PASSWORD = 8;
    private static final int MAX_PASSWORD = 100;

    private record Session(String user, Role role, long expires) {}
    private record Fails(int count, long since) {}

    private final String adminKey;
    private final String moderatorKey;
    private final String adminUser;
    private final String moderatorUser;
    private final JdbcTemplate jdbc;
    private final SecureRandom random = new SecureRandom();
    private final Map<String, Session> sessions = new ConcurrentHashMap<>();
    private final Map<String, Fails> fails = new ConcurrentHashMap<>();

    public AdminAuth(@Value("${grammind.admin-key}") String adminKey,
                     @Value("${grammind.moderator-key}") String moderatorKey,
                     @Value("${grammind.admin-user}") String adminUser,
                     @Value("${grammind.moderator-user}") String moderatorUser,
                     JdbcTemplate jdbc) {
        if (adminKey == null || adminKey.isBlank() || moderatorKey == null || moderatorKey.isBlank())
            throw new IllegalStateException("ADMIN_KEY and MODERATOR_KEY must be set (see .env.example)");
        this.adminKey = adminKey;
        this.moderatorKey = moderatorKey;
        this.adminUser = name(adminUser);
        this.moderatorUser = name(moderatorUser);
        if (this.adminUser.isEmpty() || this.moderatorUser.isEmpty() || this.adminUser.equals(this.moderatorUser))
            throw new IllegalStateException("ADMIN_USER and MODERATOR_USER must be set and different");
        this.jdbc = jdbc;
    }

    private static String name(String s) { return s == null ? "" : s.strip().toLowerCase(Locale.ROOT); }

    private static boolean same(String a, String b) {
        if (a == null || b == null) return false;
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    private Role roleForKey(String key) {
        if (same(moderatorKey, key)) return Role.ADMIN;      // moderator key: full access
        if (same(adminKey, key)) return Role.MODERATOR;      // admin key: limited access
        return Role.NONE;
    }

    private static String hash(String password, byte[] salt) {
        try {
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt, HASH_ROUNDS, 256);
            byte[] h = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            return Base64.getEncoder().encodeToString(h);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private Role roleForLogin(String user, String password) {
        if (user.equals(moderatorUser)) return same(moderatorKey, password) ? Role.ADMIN : Role.NONE;
        if (user.equals(adminUser)) return same(adminKey, password) ? Role.MODERATOR : Role.NONE;
        List<Map<String, Object>> row = jdbc.queryForList("SELECT password_hash, salt, role FROM team_users WHERE username = ?", user);
        if (row.isEmpty()) {
            hash(password, new byte[16]);                    // same work, so timing does not reveal which names exist
            return Role.NONE;
        }
        byte[] salt = Base64.getDecoder().decode((String) row.get(0).get("salt"));
        return same((String) row.get(0).get("password_hash"), hash(password, salt)) ? Role.valueOf((String) row.get(0).get("role")) : Role.NONE;
    }

    public record Login(String token, String username, Role role, long expires) {}

    public Login login(String username, String password, String ip) {
        Fails f = fails.get(ip);
        long now = System.currentTimeMillis();
        if (f != null && now - f.since() < FAIL_WINDOW_MS && f.count() >= MAX_FAILS)
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many wrong sign-ins. Try again in a few minutes.");
        String user = name(username);
        Role r = user.isEmpty() || password == null || password.isEmpty() || password.length() > 200
                ? Role.NONE : roleForLogin(user, password);
        if (r == Role.NONE) {
            fails.merge(ip, new Fails(1, now), (o, n) -> now - o.since() > FAIL_WINDOW_MS ? n : new Fails(o.count() + 1, o.since()));
            throw new ApiException(HttpStatus.FORBIDDEN, "Wrong username or password");
        }
        fails.remove(ip);
        byte[] b = new byte[24];
        random.nextBytes(b);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(b);
        long exp = now + TTL_MS;
        sessions.put(token, new Session(user, r, exp));
        sessions.values().removeIf(s -> s.expires() < now);
        jdbc.update("INSERT INTO team_sessions(token_hash, username, role, expires) VALUES (?,?,?,?)", tokenHash(token), user, r.name(), exp);
        jdbc.update("DELETE FROM team_sessions WHERE expires < ?", now);
        return new Login(token, user, r, exp);
    }

    // ---------- team accounts ----------

    public record Member(String username, Role role, boolean builtIn, Long created) {}

    public List<Member> members() {
        List<Member> list = new java.util.ArrayList<>();
        list.add(new Member(moderatorUser, Role.ADMIN, true, null));
        list.add(new Member(adminUser, Role.MODERATOR, true, null));
        list.addAll(jdbc.query("SELECT username, role, created FROM team_users ORDER BY username",
                (rs, n) -> new Member(rs.getString("username"), Role.valueOf(rs.getString("role")), false, rs.getLong("created"))));
        return list;
    }

    public Member addMember(String username, String password, String role) {
        String user = name(username);
        if (!user.matches("[a-z0-9._-]{3,30}")) throw ApiException.badRequest("Username: 3 to 30 letters, numbers, dots, dashes or underscores");
        if (user.equals(adminUser) || user.equals(moderatorUser)) throw ApiException.badRequest("That username is already taken");
        if (password == null || password.length() < MIN_PASSWORD || password.length() > MAX_PASSWORD)
            throw ApiException.badRequest("Password: " + MIN_PASSWORD + " to " + MAX_PASSWORD + " characters");
        Role r = "ADMIN".equals(role) ? Role.ADMIN : "MODERATOR".equals(role) ? Role.MODERATOR : null;
        if (r == null) throw ApiException.badRequest("role must be ADMIN or MODERATOR");
        byte[] salt = new byte[16];
        random.nextBytes(salt);
        long now = System.currentTimeMillis();
        try {
            jdbc.update("INSERT INTO team_users(username, password_hash, salt, role, created) VALUES (?,?,?,?,?)",
                    user, hash(password, salt), Base64.getEncoder().encodeToString(salt), r.name(), now);
        } catch (DuplicateKeyException e) {
            throw ApiException.badRequest("That username is already taken");
        }
        return new Member(user, r, false, now);
    }

    /** Deletes a personal account and signs it out everywhere. */
    public String removeMember(String username, HttpServletRequest req) {
        String user = name(username);
        if (user.equals(adminUser) || user.equals(moderatorUser)) throw ApiException.badRequest("Built-in accounts are set in .env and cannot be removed here");
        Session me = session(req);
        if (me != null && me.user().equals(user)) throw ApiException.badRequest("You cannot remove your own account");
        if (jdbc.update("DELETE FROM team_users WHERE username = ?", user) == 0) throw ApiException.notFound("Account");
        sessions.values().removeIf(s -> s.user().equals(user));
        jdbc.update("DELETE FROM team_sessions WHERE username = ?", user);
        return user;
    }

    // ---------- requests ----------

    private static String tokenHash(String token) {
        try {
            return Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String bearer(HttpServletRequest req) {
        String h = req.getHeader("Authorization");
        return h != null && h.startsWith("Bearer ") ? h.substring(7).trim() : null;
    }

    private Session session(HttpServletRequest req) {
        String token = bearer(req);
        if (token == null || token.isEmpty() || token.length() > 100) return null;
        long now = System.currentTimeMillis();
        Session s = sessions.get(token);
        if (s == null) {
            List<Map<String, Object>> row = jdbc.queryForList("SELECT username, role, expires FROM team_sessions WHERE token_hash = ?", tokenHash(token));
            if (row.isEmpty()) return null;
            s = new Session((String) row.get(0).get("username"), Role.valueOf((String) row.get(0).get("role")), ((Number) row.get(0).get("expires")).longValue());
            sessions.put(token, s);
        }
        return s.expires() > now ? s : null;
    }

    /** True for the two accounts set in .env. */
    public boolean isBuiltIn(String username) {
        String u = name(username);
        return u.equals(adminUser) || u.equals(moderatorUser);
    }

    /** When the caller's session ends, or 0. */
    public long expiresOf(HttpServletRequest req) {
        Session s = session(req);
        return s == null ? 0 : s.expires();
    }

    /** A personal account changes its own password; its other sessions are signed out. */
    public void changePassword(HttpServletRequest req, String current, String next) {
        Session s = session(req);
        if (s == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "Admin sign-in required");
        if (isBuiltIn(s.user())) throw ApiException.badRequest("Built-in account passwords are set in the .env file");
        if (current == null || roleForLogin(s.user(), current) == Role.NONE) throw new ApiException(HttpStatus.FORBIDDEN, "Your current password is wrong");
        if (next == null || next.length() < MIN_PASSWORD || next.length() > MAX_PASSWORD)
            throw ApiException.badRequest("New password: " + MIN_PASSWORD + " to " + MAX_PASSWORD + " characters");
        if (next.equals(current)) throw ApiException.badRequest("Choose a password different from the current one");
        byte[] salt = new byte[16];
        random.nextBytes(salt);
        jdbc.update("UPDATE team_users SET password_hash = ?, salt = ? WHERE username = ?",
                hash(next, salt), Base64.getEncoder().encodeToString(salt), s.user());
        String mine = bearer(req);
        sessions.entrySet().removeIf(e -> e.getValue().user().equals(s.user()) && !e.getKey().equals(mine));
        jdbc.update("DELETE FROM team_sessions WHERE username = ? AND token_hash <> ?", s.user(), tokenHash(mine));
    }

    public void logout(HttpServletRequest req) {
        String token = bearer(req);
        if (token == null || token.isEmpty()) return;
        sessions.remove(token);
        jdbc.update("DELETE FROM team_sessions WHERE token_hash = ?", tokenHash(token));
    }

    /** The caller's role, or NONE. Never throws. */
    public Role roleOf(HttpServletRequest req) {
        String h = req.getHeader("Authorization");
        if (h != null && h.startsWith("Bearer ")) {
            Session s = session(req);
            if (s == null) return Role.NONE;
            if (!isBuiltIn(s.user()) && !jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM team_users WHERE username = ?)", Boolean.class, s.user())) return Role.NONE;
            return s.role();
        }
        return roleForKey(req.getHeader("X-Admin-Key"));
    }

    /** Who to name in the audit trail: the signed-in account, or the access level for a script using a key. */
    public String actor(HttpServletRequest req) {
        Session s = session(req);
        if (s == null) return AuditService.actorOf(roleOf(req));
        return s.user() + (s.role() == Role.ADMIN ? " (full access)" : " (limited access)");
    }

    /** The signed-in username, or an empty string. */
    public String userOf(HttpServletRequest req) {
        Session s = session(req);
        return s == null ? "" : s.user();
    }

    /** Throws 401/403 unless the caller has at least {@code min}. */
    public Role require(HttpServletRequest req, Role min) {
        Role r = roleOf(req);
        if (r == Role.NONE) throw new ApiException(HttpStatus.UNAUTHORIZED, "Admin sign-in required");
        if (r.ordinal() < min.ordinal()) throw new ApiException(HttpStatus.FORBIDDEN, "Your account does not have access to this. Sign in with a full-access account.");
        return r;
    }
}
