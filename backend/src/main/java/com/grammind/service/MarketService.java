package com.grammind.service;

import com.grammind.service.SchemeService.Scheme;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.*;
import java.util.regex.Pattern;

/** Marketplace listings, investor interest workflow, shortlist and side-by-side comparison. */
@Service
public class MarketService {
    public static final List<String> STAGES = List.of("NEW", "UNDER_REVIEW", "MATCHED", "CLOSED");
    private static final Pattern OWNER = Pattern.compile("^[A-Za-z0-9_-]{8,64}$");
    private static final Pattern ID = Pattern.compile("^[A-Za-z0-9_.-]{1,40}$");

    public record ListingRow(String id, String businessType, String state, String district, String village,
                             BigDecimal dscr, BigDecimal monthlySurplus, BigDecimal fundingRequired,
                             BigDecimal ownerContribution, BigDecimal breakEven, String riskLevel, String decisionKey,
                             String udyam, boolean demo, boolean mine, String status, List<String> sectors,
                             int interests, BigDecimal interestAmount, long updated, boolean verified) {
        public ListingRow lite() {
            return new ListingRow(id, businessType, state, district, village, dscr, null, fundingRequired, null, null,
                    riskLevel, null, null, demo, mine, null, sectors, interests, null, 0, verified);
        }
    }

    public record InterestRow(long id, long ts, String listingId, String business, String state, String district,
                              String supporter, BigDecimal amount, String preference, String status, String note,
                              Long statusUpdated) {}

    public record Note(long id, long ts, String message, String link, boolean read) {}

    public record Filter(String q, String state, String district, String risk, BigDecimal minFunding,
                         BigDecimal maxFunding, String sector, String sort, int limit, boolean includeAllStatuses) {}

    private final JdbcTemplate jdbc;
    private final RegionService regions;
    private final SchemeService schemes;
    private final Notifier notifier;
    private final AuditService audit;

    public MarketService(JdbcTemplate jdbc, RegionService regions, SchemeService schemes, Notifier notifier, AuditService audit) {
        this.audit = audit;
        this.jdbc = jdbc;
        this.regions = regions;
        this.schemes = schemes;
        this.notifier = notifier;
    }

    public static String owner(String clientId) {
        if (clientId == null || !OWNER.matcher(clientId).matches()) throw ApiException.badRequest("Missing or invalid X-Client-Id");
        return clientId;
    }

    // ---------- listings ----------
    private static final String LISTING_SQL =
            "SELECT l.*, (SELECT COUNT(*) FROM interests i WHERE i.listing_id = l.id AND i.status <> 'CLOSED') AS n_int, " +
            "(SELECT COALESCE(SUM(i.amount),0) FROM interests i WHERE i.listing_id = l.id AND i.status <> 'CLOSED') AS amt_int FROM listings l ";

    private ListingRow row(java.sql.ResultSet rs, String viewer) throws java.sql.SQLException {
        String bt = rs.getString("business_type");
        return new ListingRow(rs.getString("id"), bt, rs.getString("state"), rs.getString("district"), rs.getString("village"),
                rs.getBigDecimal("dscr"), rs.getBigDecimal("monthly_surplus"), rs.getBigDecimal("funding_required"),
                rs.getBigDecimal("owner_contribution"), rs.getBigDecimal("break_even"), rs.getString("risk_level"),
                rs.getString("decision_key"), rs.getString("udyam"), rs.getBoolean("demo"),
                viewer != null && viewer.equals(rs.getString("owner")), rs.getString("status"),
                new ArrayList<>(SchemeService.inferSectors(bt)), rs.getInt("n_int"), rs.getBigDecimal("amt_int"), rs.getLong("updated"), rs.getBoolean("verified"));
    }

    public List<ListingRow> listings(Filter f, String viewer, boolean lite) {
        StringBuilder sql = new StringBuilder(LISTING_SQL).append("WHERE 1=1 ");
        List<Object> args = new ArrayList<>();
        if (!f.includeAllStatuses()) sql.append("AND (l.status = 'APPROVED' OR l.owner = ?) ");
        if (!f.includeAllStatuses()) args.add(viewer == null ? "-" : viewer);
        if (has(f.state())) { sql.append("AND lower(l.state) = lower(?) "); args.add(f.state().trim()); }
        if (has(f.district())) { sql.append("AND lower(l.district) = lower(?) "); args.add(f.district().trim()); }
        if (has(f.risk())) { sql.append("AND lower(l.risk_level) = lower(?) "); args.add(f.risk().trim()); }
        if (f.minFunding() != null) { sql.append("AND l.funding_required >= ? "); args.add(f.minFunding()); }
        if (f.maxFunding() != null) { sql.append("AND l.funding_required <= ? "); args.add(f.maxFunding()); }
        if (has(f.q())) {
            sql.append("AND (lower(l.business_type) LIKE ? OR lower(l.district) LIKE ? OR lower(l.village) LIKE ? OR lower(l.state) LIKE ?) ");
            String like = "%" + f.q().trim().toLowerCase().replace("%", "").replace("_", "") + "%";
            for (int i = 0; i < 4; i++) args.add(like);
        }
        sql.append(switch (f.sort() == null ? "newest" : f.sort()) {
            case "funding_asc" -> "ORDER BY l.funding_required ASC ";
            case "funding_desc" -> "ORDER BY l.funding_required DESC ";
            case "dscr" -> "ORDER BY l.dscr DESC NULLS LAST ";
            default -> "ORDER BY l.demo ASC, l.updated DESC ";
        });
        List<ListingRow> out = new ArrayList<>(jdbc.query(sql.toString(), (rs, i) -> row(rs, viewer), args.toArray()));
        if (has(f.sector())) {
            String sec = f.sector().trim().toLowerCase();
            out.removeIf(r -> !r.sectors().contains(sec));
        }
        List<ListingRow> cut = out.size() > f.limit() ? out.subList(0, f.limit()) : out;
        return lite ? cut.stream().map(ListingRow::lite).toList() : cut;
    }

    public ListingRow listing(String id, String viewer) {
        List<ListingRow> r = jdbc.query(LISTING_SQL + "WHERE l.id = ? AND (l.status = 'APPROVED' OR l.owner = ?)",
                (rs, i) -> row(rs, viewer), id, viewer == null ? "-" : viewer);
        if (r.isEmpty()) throw ApiException.notFound("Listing");
        return r.get(0);
    }

    private static boolean has(String s) { return s != null && !s.isBlank(); }

    // ---------- interest workflow ----------
    private InterestRow irow(java.sql.ResultSet rs) throws java.sql.SQLException {
        Long su = rs.getObject("status_updated", Long.class);
        return new InterestRow(rs.getLong("id"), rs.getLong("ts"), rs.getString("listing_id"), rs.getString("business"),
                rs.getString("state"), rs.getString("district"), rs.getString("supporter"), rs.getBigDecimal("amount"),
                rs.getString("preference"), rs.getString("status"), rs.getString("note"), su);
    }

    private static final String INTEREST_SQL =
            "SELECT i.*, l.state, l.district FROM interests i JOIN listings l ON l.id = i.listing_id ";

    public List<InterestRow> interestsMade(String clientId) {
        return jdbc.query(INTEREST_SQL + "WHERE i.supporter_owner = ? ORDER BY i.ts DESC", (rs, n) -> irow(rs), owner(clientId));
    }

    public List<InterestRow> interestsReceived(String clientId) {
        return jdbc.query(INTEREST_SQL + "WHERE l.owner = ? ORDER BY i.ts DESC", (rs, n) -> irow(rs), owner(clientId));
    }

    public List<InterestRow> allInterests(String status) {
        if (has(status) && !"ALL".equalsIgnoreCase(status))
            return jdbc.query(INTEREST_SQL + "WHERE i.status = ? ORDER BY i.ts DESC LIMIT 1000", (rs, n) -> irow(rs), status.toUpperCase());
        return jdbc.query(INTEREST_SQL + "ORDER BY i.ts DESC LIMIT 1000", (rs, n) -> irow(rs));
    }

    /** Changes an interest's stage. {@code clientId} must own the listing, unless {@code asAdmin}. Notifies the investor. */
    public void setInterestStatus(long id, String status, String note, String clientId, boolean asAdmin, String actor) {
        String s = status == null ? "" : status.trim().toUpperCase().replace(' ', '_');
        if (!STAGES.contains(s)) throw ApiException.badRequest("status must be one of " + STAGES);
        List<Map<String, Object>> r = jdbc.queryForList(
                "SELECT i.supporter_owner, i.business, i.status, l.owner AS listing_owner FROM interests i JOIN listings l ON l.id = i.listing_id WHERE i.id = ?", id);
        if (r.isEmpty()) throw ApiException.notFound("Interest");
        Map<String, Object> m = r.get(0);
        if (!asAdmin && !owner(clientId).equals(m.get("listing_owner")))
            throw new ApiException(HttpStatus.FORBIDDEN, "Only the listing owner can change this");
        String clean = note == null ? null : (note.strip().length() > 300 ? note.strip().substring(0, 300) : note.strip());
        jdbc.update("UPDATE interests SET status = ?, note = ?, status_updated = ? WHERE id = ?", s, clean, System.currentTimeMillis(), id);
        if (!s.equals(m.get("status")))
            audit.record(actor, "INTEREST_STATUS", "interest", String.valueOf(id),
                    m.get("status") + " -> " + s + (clean == null || clean.isEmpty() ? "" : " | note: " + clean));
        if (!s.equals(m.get("status")))
            notifier.send((String) m.get("supporter_owner"),
                    "Your interest in " + m.get("business") + " moved to " + label(s) + (clean == null || clean.isEmpty() ? "" : " - " + clean), "interests");
    }

    public static String label(String s) {
        return switch (s) { case "NEW" -> "New"; case "UNDER_REVIEW" -> "Under Review"; case "MATCHED" -> "Matched"; default -> "Closed"; };
    }

    // ---------- notifications ----------
    public List<Note> notifications(String clientId) {
        return jdbc.query("SELECT * FROM notifications WHERE recipient = ? ORDER BY ts DESC LIMIT 50",
                (rs, i) -> new Note(rs.getLong("id"), rs.getLong("ts"), rs.getString("message"), rs.getString("link"), rs.getBoolean("is_read")),
                owner(clientId));
    }

    public void markRead(String clientId) {
        jdbc.update("UPDATE notifications SET is_read = TRUE WHERE recipient = ? AND is_read = FALSE", owner(clientId));
    }

    // ---------- shortlist ----------
    public void shortlistAdd(String clientId, String type, String id) {
        String o = owner(clientId);
        String t = type(type);
        if (!ID.matcher(id).matches()) throw ApiException.badRequest("Invalid id");
        if (t.equals("LISTING")) listing(id, o); else schemes.get(id, false);
        Long n = jdbc.queryForObject("SELECT COUNT(*) FROM shortlist WHERE owner = ?", Long.class, o);
        if (n != null && n >= 100) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Shortlist is full (100 items)");
        jdbc.update("INSERT INTO shortlist(owner,item_type,item_id,ts) VALUES (?,?,?,?) ON CONFLICT DO NOTHING", o, t, id, System.currentTimeMillis());
    }

    public void shortlistRemove(String clientId, String type, String id) {
        jdbc.update("DELETE FROM shortlist WHERE owner = ? AND item_type = ? AND item_id = ?", owner(clientId), type(type), id);
    }

    private static String type(String t) {
        String u = t == null ? "" : t.toUpperCase();
        if (u.equals("LISTINGS")) u = "LISTING";
        if (u.equals("SCHEMES")) u = "SCHEME";
        if (!u.equals("LISTING") && !u.equals("SCHEME")) throw ApiException.badRequest("type must be listing or scheme");
        return u;
    }

    public Map<String, Object> shortlist(String clientId, boolean lite) {
        String o = owner(clientId);
        List<String> lids = jdbc.queryForList("SELECT item_id FROM shortlist WHERE owner = ? AND item_type = 'LISTING' ORDER BY ts DESC", String.class, o);
        List<String> sids = jdbc.queryForList("SELECT item_id FROM shortlist WHERE owner = ? AND item_type = 'SCHEME' ORDER BY ts DESC", String.class, o);
        List<ListingRow> ls = new ArrayList<>();
        for (String id : lids) {
            try { ls.add(lite ? listing(id, o).lite() : listing(id, o)); } catch (ApiException ignored) { /* withdrawn since it was saved */ }
        }
        List<Scheme> ss = schemes.byIds(sids).stream().map(s -> lite ? s.lite() : s).toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("listingIds", ls.stream().map(ListingRow::id).toList());
        out.put("schemeIds", ss.stream().map(Scheme::id).toList());
        out.put("listings", ls);
        out.put("schemes", ss);
        return out;
    }

    // ---------- comparison ----------
    public record CompareRequest(List<String> listingIds, List<String> schemeIds) {}

    public Map<String, Object> compare(String clientId, CompareRequest r) {
        String viewer = clientId != null && OWNER.matcher(clientId).matches() ? clientId : null;
        List<Map<String, Object>> ls = new ArrayList<>();
        for (String id : cap(r.listingIds())) {
            ListingRow l = listing(id, viewer);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("listing", l);
            m.put("location", regions.context(l.state(), l.district(), l.village()));
            ls.add(m);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("listings", ls);
        out.put("schemes", schemes.byIds(cap(r.schemeIds())));
        return out;
    }

    private static List<String> cap(List<String> l) {
        if (l == null) return List.of();
        List<String> c = l.stream().filter(x -> x != null && ID.matcher(x).matches()).distinct().toList();
        return c.size() > 4 ? c.subList(0, 4) : c;
    }
}
