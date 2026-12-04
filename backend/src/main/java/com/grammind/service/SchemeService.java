package com.grammind.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.*;

/** Scheme catalogue, eligibility matcher and the scheme approval workflow. */
@Service
public class SchemeService {
    public static final Set<String> SECTORS = new LinkedHashSet<>(List.of(
            "agri", "dairy", "poultry", "food", "manufacturing", "service", "trade", "handicraft", "textile"));
    public static final List<String> CATEGORIES = List.of("General", "SC", "ST", "OBC", "Women", "Minority", "Ex-serviceman");
    public static final Set<String> KINDS = Set.of("SUBSIDY", "CREDIT", "GUARANTEE", "SUBVENTION");

    public record Scheme(String id, String name, String agency, String kind, String summary, String eligibility,
                         List<String> sectors, List<String> states, List<String> categories,
                         BigDecimal minTurnover, BigDecimal maxTurnover, BigDecimal minFunding, BigDecimal maxFunding,
                         String benefit, String url, String status, String reviewNote, Long created) {
        /** Smaller shape for slow connections. */
        public Scheme lite() {
            return new Scheme(id, name, null, kind, null, null, sectors, states, categories, null, null,
                    minFunding, maxFunding, benefit, url, null, null, null);
        }
    }

    public record Check(String name, boolean ok, boolean hard, String text) {}
    public record Match(Scheme scheme, String fit, int score, List<Check> checks) {}
    public record MatchRequest(String sector, String businessText, String state, String district, String subdistrict,
                               BigDecimal turnover, BigDecimal fundingNeeded, List<String> categories, Boolean includeAll) {}
    public record SchemeSubmit(String name, String agency, String kind, String summary, String eligibility,
                               List<String> sectors, List<String> states, List<String> categories,
                               BigDecimal minTurnover, BigDecimal maxTurnover, BigDecimal minFunding, BigDecimal maxFunding,
                               String benefit, String url) {}

    private static List<String> csv(String s) {
        if (s == null || s.isBlank()) return List.of();
        List<String> out = new ArrayList<>();
        for (String p : s.split(",")) if (!p.isBlank()) out.add(p.trim());
        return out;
    }

    private static final RowMapper<Scheme> MAP = (rs, i) -> new Scheme(
            rs.getString("id"), rs.getString("name"), rs.getString("agency"), rs.getString("kind"),
            rs.getString("summary"), rs.getString("eligibility"),
            csv(rs.getString("sectors")), csv(rs.getString("states")), csv(rs.getString("categories")),
            rs.getBigDecimal("min_turnover"), rs.getBigDecimal("max_turnover"),
            rs.getBigDecimal("min_funding"), rs.getBigDecimal("max_funding"),
            rs.getString("benefit"), rs.getString("url"), rs.getString("status"), rs.getString("review_note"),
            rs.getLong("created"));

    private final JdbcTemplate jdbc;
    private final RegionService regions;
    private final Notifier notifier;

    public SchemeService(JdbcTemplate jdbc, RegionService regions, Notifier notifier) {
        this.jdbc = jdbc;
        this.regions = regions;
        this.notifier = notifier;
    }

    // ---------- sector inference ----------
    private static final Map<String, String[]> KEYWORDS = new LinkedHashMap<>();
    static {
        KEYWORDS.put("dairy", new String[]{"dairy", "milk", "paneer", "ghee", "curd", "cattle"});
        KEYWORDS.put("poultry", new String[]{"poultry", "layer", "egg", "hatch", "broiler", "goat", "sheep"});
        KEYWORDS.put("food", new String[]{"flour", "rice", "dal ", "mill", "oil", "food", "pickle", "spice", "bakery", "juice", "snack", "processing", "papad"});
        KEYWORDS.put("textile", new String[]{"handloom", "weav", "textile", "garment", "tailor", "stitch", "khadi", "yarn"});
        KEYWORDS.put("handicraft", new String[]{"craft", "pottery", "bamboo", "artisan", "carpent", "blacksmith", "leather", "jewel", "cane"});
        KEYWORDS.put("agri", new String[]{"farm", "crop", "agri", "nursery", "vegetable", "fruit", "horti", "seed", "cold storage", "organic", "mushroom", "fish"});
        KEYWORDS.put("trade", new String[]{"shop", "retail", "trading", "kirana", "store", "wholesale"});
        KEYWORDS.put("service", new String[]{"service", "repair", "salon", "transport", "tour", "clinic", "training", "photo", "cyber", "laundry"});
        KEYWORDS.put("manufacturing", new String[]{"unit", "plant", "manufactur", "making", "extraction", "production", "mill", "press"});
    }

    /** Sector tags for a free-text business description. */
    public static Set<String> inferSectors(String text) {
        Set<String> out = new LinkedHashSet<>();
        if (text == null) return out;
        String t = " " + text.toLowerCase() + " ";
        for (var e : KEYWORDS.entrySet())
            for (String k : e.getValue()) if (t.contains(k)) { out.add(e.getKey()); break; }
        if (out.contains("dairy") || out.contains("food")) out.add("manufacturing");
        return out;
    }

    private static String norm(String s) { return s == null ? "" : s.trim().toLowerCase().replaceAll("\\(.*\\)", "").trim(); }

    // ---------- catalogue ----------
    public List<Scheme> list(String q, String state, String sector, String kind, boolean lite) {
        List<Scheme> all = jdbc.query("SELECT * FROM schemes WHERE status = 'APPROVED' ORDER BY name", MAP);
        String needle = q == null ? "" : q.trim().toLowerCase();
        List<Scheme> out = new ArrayList<>();
        for (Scheme s : all) {
            if (!needle.isEmpty() && !(s.name() + " " + s.summary() + " " + s.agency()).toLowerCase().contains(needle)) continue;
            if (state != null && !state.isBlank() && !appliesToState(s, state)) continue;
            if (sector != null && !sector.isBlank() && !appliesToSector(s, Set.of(sector.toLowerCase()))) continue;
            if (kind != null && !kind.isBlank() && !s.kind().equalsIgnoreCase(kind)) continue;
            out.add(lite ? s.lite() : s);
        }
        return out;
    }

    public Scheme get(String id, boolean includeUnapproved) {
        List<Scheme> r = jdbc.query("SELECT * FROM schemes WHERE id = ?", MAP, id);
        if (r.isEmpty() || (!includeUnapproved && !"APPROVED".equals(r.get(0).status()))) throw ApiException.notFound("Scheme");
        return r.get(0);
    }

    public List<Scheme> byIds(Collection<String> ids) {
        List<Scheme> out = new ArrayList<>();
        for (String id : ids) {
            List<Scheme> r = jdbc.query("SELECT * FROM schemes WHERE id = ? AND status = 'APPROVED'", MAP, id);
            if (!r.isEmpty()) out.add(r.get(0));
        }
        return out;
    }

    // ---------- matching ----------
    private static boolean appliesToState(Scheme s, String state) {
        if (s.states().isEmpty() || s.states().stream().anyMatch(x -> x.equalsIgnoreCase("ALL"))) return true;
        String n = norm(state);
        return s.states().stream().anyMatch(x -> norm(x).equals(n));
    }

    private static boolean appliesToSector(Scheme s, Set<String> sectors) {
        if (s.sectors().isEmpty() || s.sectors().stream().anyMatch(x -> x.equalsIgnoreCase("any"))) return true;
        for (String x : s.sectors()) if (sectors.contains(x.toLowerCase())) return true;
        return false;
    }

    private static String lakh(BigDecimal v) {
        if (v == null) return "";
        double d = v.doubleValue();
        if (d >= 10_000_000) return "Rs " + trim(d / 10_000_000) + " crore";
        if (d >= 100_000) return "Rs " + trim(d / 100_000) + " lakh";
        return "Rs " + v.toBigInteger();
    }
    private static String trim(double d) { return d == Math.floor(d) ? String.valueOf((long) d) : String.format("%.1f", d); }

    public List<Match> match(MatchRequest r) {
        Set<String> sectors = new LinkedHashSet<>();
        if (r.sector() != null && !r.sector().isBlank()) sectors.add(r.sector().trim().toLowerCase());
        sectors.addAll(inferSectors(r.businessText()));
        Set<String> cats = new HashSet<>();
        if (r.categories() != null) for (String c : r.categories()) if (c != null) cats.add(c.trim().toLowerCase());
        if (cats.isEmpty()) cats.add("general");
        boolean includeAll = Boolean.TRUE.equals(r.includeAll());

        List<Match> out = new ArrayList<>();
        for (Scheme s : jdbc.query("SELECT * FROM schemes WHERE status = 'APPROVED'", MAP)) {
            List<Check> checks = new ArrayList<>();
            int total = 0, got = 0;

            // sector (hard)
            boolean sectorKnown = !sectors.isEmpty();
            boolean sOk = !sectorKnown || appliesToSector(s, sectors);
            checks.add(new Check("Sector", sOk, true, !sectorKnown ? "No sector given - not checked"
                    : sOk ? "Covers " + String.join(", ", sectors) : "Scheme is for " + String.join(", ", s.sectors())));
            total += 3; if (sOk) got += 3;

            // state (hard)
            boolean stKnown = r.state() != null && !r.state().isBlank();
            boolean stOk = !stKnown || appliesToState(s, r.state());
            checks.add(new Check("State", stOk, true, !stKnown ? "No state given - not checked"
                    : stOk ? (s.states().contains("ALL") ? "Available in all states" : "Available in " + r.state())
                    : "Only available in " + String.join(", ", s.states())));
            total += 3; if (stOk) got += 3;

            // category (hard)
            boolean catOpen = s.categories().isEmpty() || s.categories().stream().anyMatch(x -> x.equalsIgnoreCase("ALL"));
            boolean cOk = catOpen || s.categories().stream().anyMatch(x -> cats.contains(x.toLowerCase()));
            checks.add(new Check("Category", cOk, true, catOpen ? "Open to all categories"
                    : cOk ? "Reserved for " + String.join(", ", s.categories()) + " - you qualify"
                    : "Reserved for " + String.join(", ", s.categories())));
            total += 3; if (cOk) got += 3;

            // funding (soft)
            BigDecimal need = r.fundingNeeded();
            if (need != null && need.signum() > 0) {
                boolean tooLow = s.minFunding() != null && need.compareTo(s.minFunding()) < 0;
                boolean tooHigh = s.maxFunding() != null && need.compareTo(s.maxFunding()) > 0;
                boolean fOk = !tooLow && !tooHigh;
                String t = fOk ? "Your need of " + lakh(need) + " is within the scheme range"
                        : tooHigh ? "Your need of " + lakh(need) + " is above the " + lakh(s.maxFunding()) + " limit"
                        : "Your need of " + lakh(need) + " is below the " + lakh(s.minFunding()) + " minimum";
                checks.add(new Check("Funding", fOk, false, t));
                total += 2; if (fOk) got += 2;
            } else {
                checks.add(new Check("Funding", true, false, "No funding amount given - not checked"));
            }

            // turnover (soft)
            BigDecimal tv = r.turnover();
            if (tv != null && tv.signum() >= 0 && (s.minTurnover() != null || s.maxTurnover() != null)) {
                boolean tOk = (s.minTurnover() == null || tv.compareTo(s.minTurnover()) >= 0)
                        && (s.maxTurnover() == null || tv.compareTo(s.maxTurnover()) <= 0);
                checks.add(new Check("Turnover", tOk, false, tOk ? "Turnover " + lakh(tv) + " is within the limit"
                        : "Turnover " + lakh(tv) + " is outside " + (s.minTurnover() != null ? "min " + lakh(s.minTurnover()) + " " : "")
                        + (s.maxTurnover() != null ? "max " + lakh(s.maxTurnover()) : "")));
                total += 1; if (tOk) got += 1;
            }

            boolean hardFail = checks.stream().anyMatch(c -> c.hard() && !c.ok());
            boolean softFail = checks.stream().anyMatch(c -> !c.hard() && !c.ok());
            String fit = hardFail ? "NOT_ELIGIBLE" : softFail ? "POSSIBLE" : "ELIGIBLE";
            if (hardFail && !includeAll) continue;
            out.add(new Match(s, fit, total == 0 ? 0 : Math.round(100f * got / total), checks));
        }
        out.sort(Comparator.comparingInt((Match m) -> switch (m.fit()) { case "ELIGIBLE" -> 0; case "POSSIBLE" -> 1; default -> 2; })
                .thenComparing(Comparator.comparingInt(Match::score).reversed())
                .thenComparing(m -> m.scheme().name()));
        return out;
    }

    /** Region context shown beside the matches (Census 2011). */
    public Map<String, Object> regionContext(MatchRequest r) {
        if (r.district() == null || r.district().isBlank()) return Map.of();
        return regions.context(r.state(), r.district(), r.subdistrict());
    }

    // ---------- approval workflow ----------
    private static String cut(String v, int max) {
        if (v == null) return null;
        String t = v.strip();
        return t.length() > max ? t.substring(0, max) : t;
    }

    private static String join(List<String> l, String dflt, boolean sectorTags) {
        if (l == null || l.isEmpty()) return dflt;
        List<String> clean = new ArrayList<>();
        for (String x : l) {
            if (x == null || x.isBlank()) continue;
            String v = x.trim().replace(",", " ");
            if (sectorTags) { v = v.toLowerCase(); if (!SECTORS.contains(v) && !v.equals("any")) continue; }
            clean.add(v);
        }
        return clean.isEmpty() ? dflt : String.join(",", clean);
    }

    /** Creates a scheme. Admin entries are approved at once, public suggestions wait for moderation. */
    public String create(SchemeSubmit r, String submittedBy, boolean approved) {
        String name = cut(r.name(), 160);
        String summary = cut(r.summary(), 600);
        if (name == null || name.length() < 3) throw ApiException.badRequest("Scheme name is required");
        if (summary == null || summary.length() < 10) throw ApiException.badRequest("Please describe the scheme in a sentence or two");
        String kind = r.kind() == null ? "SUBSIDY" : r.kind().toUpperCase();
        if (!KINDS.contains(kind)) kind = "SUBSIDY";
        String url = cut(r.url(), 300);
        if (url != null && !url.isEmpty() && !url.matches("(?i)^https?://[^\\s]+$")) throw ApiException.badRequest("Link must start with http:// or https://");
        if (!approved) {
            Long open = jdbc.queryForObject("SELECT COUNT(*) FROM schemes WHERE submitted_by = ? AND status = 'PENDING'", Long.class, submittedBy);
            if (open != null && open >= 5) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "You already have 5 suggestions waiting for review");
        }
        String id = (approved ? "s-" : "sx-") + Long.toString(System.nanoTime(), 36);
        jdbc.update("INSERT INTO schemes(id,name,agency,kind,summary,eligibility,sectors,states,categories,min_turnover,max_turnover," +
                        "min_funding,max_funding,benefit,url,status,submitted_by,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                id, name, cut(r.agency(), 160), kind, summary, cut(r.eligibility(), 800),
                join(r.sectors(), "any", true), join(r.states(), "ALL", false), join(r.categories(), "ALL", false),
                r.minTurnover(), r.maxTurnover(), r.minFunding(), r.maxFunding(), cut(r.benefit(), 200),
                url == null || url.isEmpty() ? null : url, approved ? "APPROVED" : "PENDING", submittedBy, System.currentTimeMillis());
        return id;
    }

    /** Replaces a scheme's details; its status stays as it is. */
    public void update(String id, SchemeSubmit r) {
        String name = cut(r.name(), 160);
        String summary = cut(r.summary(), 600);
        if (name == null || name.length() < 3) throw ApiException.badRequest("Scheme name is required");
        if (summary == null || summary.length() < 10) throw ApiException.badRequest("Please describe the scheme in a sentence or two");
        String kind = r.kind() == null ? "SUBSIDY" : r.kind().toUpperCase();
        if (!KINDS.contains(kind)) kind = "SUBSIDY";
        String url = cut(r.url(), 300);
        if (url != null && !url.isEmpty() && !url.matches("(?i)^https?://[^\\s]+$")) throw ApiException.badRequest("Link must start with http:// or https://");
        int n = jdbc.update("UPDATE schemes SET name=?, agency=?, kind=?, summary=?, eligibility=?, sectors=?, states=?, categories=?, " +
                        "min_turnover=?, max_turnover=?, min_funding=?, max_funding=?, benefit=?, url=? WHERE id = ?",
                name, cut(r.agency(), 160), kind, summary, cut(r.eligibility(), 800),
                join(r.sectors(), "any", true), join(r.states(), "ALL", false), join(r.categories(), "ALL", false),
                r.minTurnover(), r.maxTurnover(), r.minFunding(), r.maxFunding(), cut(r.benefit(), 200),
                url == null || url.isEmpty() ? null : url, id);
        if (n == 0) throw ApiException.notFound("Scheme");
    }

    public List<Scheme> byStatus(String status) {
        if ("ALL".equalsIgnoreCase(status)) return jdbc.query("SELECT * FROM schemes ORDER BY created DESC, name", MAP);
        return jdbc.query("SELECT * FROM schemes WHERE status = ? ORDER BY created DESC, name", MAP, status.toUpperCase());
    }

    public void review(String id, String decision, String note) {
        String d = decision == null ? "" : decision.toUpperCase();
        if (!d.equals("APPROVED") && !d.equals("REJECTED")) throw ApiException.badRequest("decision must be APPROVED or REJECTED");
        int n = jdbc.update("UPDATE schemes SET status = ?, review_note = ? WHERE id = ?", d, cut(note, 300), id);
        if (n == 0) throw ApiException.notFound("Scheme");
        String by = jdbc.queryForObject("SELECT submitted_by FROM schemes WHERE id = ?", String.class, id);
        String name = jdbc.queryForObject("SELECT name FROM schemes WHERE id = ?", String.class, id);
        if (by != null) notifier.send(by, "Your scheme suggestion \"" + name + "\" was " + d.toLowerCase() + (note == null || note.isBlank() ? "" : ": " + cut(note, 150)), "schemes");
    }

    public void delete(String id) {
        jdbc.update("DELETE FROM shortlist WHERE item_type = 'SCHEME' AND item_id = ?", id);
        if (jdbc.update("DELETE FROM schemes WHERE id = ?", id) == 0) throw ApiException.notFound("Scheme");
    }
}
