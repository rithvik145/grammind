package com.grammind.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

/**
 * State -> district -> sub-district drill-down and opportunity scorecards built from
 * Census 2011 Table A-1 (census_places) combined with live listings and investor interest.
 */
@Service
public class RegionService {
    public static final String SOURCE = "Census of India 2011, Table A-1 (population) + GRAMMIND listings and investor interest";
    public static final String METHOD_DISTRICT =
            "Score 0-100, relative to the places listed: population 40% (percentile rank), approved listings 25%, " +
            "open investor interest in Rs 25%, administrative reach (number of sub-districts) 10%.";
    public static final String METHOD_SUB =
            "Score 0-100, relative to the places listed: population 50% (percentile rank), approved listings 25%, " +
            "open investor interest in Rs 25%.";

    public record Row(String level, String state, String district, String name, long population,
                      int children, double share, int listings, BigDecimal fundingAsked, int interests,
                      BigDecimal interestAmount, int score, Map<String, Integer> components) {}

    private record D(String state, String name, long pop) {}
    private record S(String state, String district, String name, long pop) {}
    private record Cache(long at, List<D> districts, List<S> subs) {}
    private record ListingLoc(String state, String district, String village, BigDecimal funding) {}
    private record InterestLoc(String state, String district, String village, BigDecimal amount) {}

    private final JdbcTemplate jdbc;
    private volatile Cache cache;

    public RegionService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    static String norm(String s) { return s == null ? "" : s.trim().toLowerCase().replaceAll("\\(.*\\)", "").replaceAll("\\s+", " ").trim(); }

    private Cache census() {
        Cache c = cache;
        if (c != null && System.currentTimeMillis() - c.at() < 300_000) return c;
        List<D> d = jdbc.query("SELECT state, district, population FROM census_places WHERE level = 'DISTRICT' ORDER BY state, district",
                (rs, i) -> new D(rs.getString(1), rs.getString(2), rs.getLong(3)));
        List<S> s = jdbc.query("SELECT state, district, name, population FROM census_places WHERE level = 'SUBDIST' ORDER BY state, district, name",
                (rs, i) -> new S(rs.getString(1), rs.getString(2), rs.getString(3), rs.getLong(4)));
        c = new Cache(System.currentTimeMillis(), d, s);
        cache = c;
        return c;
    }

    /** Finds the census district for a listing's (state, district); falls back to the name alone (e.g. Telangana vs 2011 Andhra Pradesh). */
    private D resolve(List<D> districts, String state, String district) {
        String dn = norm(district);
        if (dn.isEmpty()) return null;
        D any = null;
        for (D d : districts) {
            if (!norm(d.name()).equals(dn)) continue;
            if (!norm(state).isEmpty() && norm(d.state()).equals(norm(state))) return d;
            if (any == null || d.pop() > any.pop()) any = d;
        }
        return any;
    }

    // -------- live data --------
    private List<ListingLoc> listingsLive() {
        return jdbc.query("SELECT state, district, village, funding_required FROM listings WHERE status = 'APPROVED'",
                (rs, i) -> new ListingLoc(rs.getString(1), rs.getString(2), rs.getString(3), rs.getBigDecimal(4)));
    }

    private List<InterestLoc> interestsLive() {
        return jdbc.query("SELECT l.state, l.district, l.village, i.amount FROM interests i JOIN listings l ON l.id = i.listing_id " +
                        "WHERE i.status <> 'CLOSED' AND l.status = 'APPROVED'",
                (rs, i) -> new InterestLoc(rs.getString(1), rs.getString(2), rs.getString(3), rs.getBigDecimal(4)));
    }

    private static final class Agg {
        int listings, interests;
        BigDecimal funding = BigDecimal.ZERO, amount = BigDecimal.ZERO;
    }

    private static String dkey(D d) { return norm(d.state()) + "|" + norm(d.name()); }
    private static String skey(S s) { return norm(s.state()) + "|" + norm(s.district()) + "|" + norm(s.name()); }

    private record Aggs(Map<String, Agg> byDistrict, Map<String, Agg> bySub, Map<String, Agg> byState) {}

    private Aggs aggregate(Cache c) {
        Map<String, Agg> dist = new HashMap<>(), sub = new HashMap<>(), st = new HashMap<>();
        Set<String> subKeys = c.subs().stream().map(RegionService::skey).collect(Collectors.toSet());
        for (ListingLoc l : listingsLive()) {
            D d = resolve(c.districts(), l.state(), l.district());
            if (d == null) continue;
            Agg da = dist.computeIfAbsent(dkey(d), k -> new Agg());
            da.listings++;
            da.funding = da.funding.add(l.funding() == null ? BigDecimal.ZERO : l.funding());
            Agg sa = st.computeIfAbsent(norm(d.state()), k -> new Agg()); sa.listings++; sa.funding = sa.funding.add(l.funding() == null ? BigDecimal.ZERO : l.funding());
            String sk = norm(d.state()) + "|" + norm(d.name()) + "|" + norm(l.village());
            if (subKeys.contains(sk)) { Agg a = sub.computeIfAbsent(sk, k -> new Agg()); a.listings++; a.funding = a.funding.add(l.funding() == null ? BigDecimal.ZERO : l.funding()); }
        }
        for (InterestLoc l : interestsLive()) {
            D d = resolve(c.districts(), l.state(), l.district());
            if (d == null) continue;
            BigDecimal amt = l.amount() == null ? BigDecimal.ZERO : l.amount();
            Agg a = dist.computeIfAbsent(dkey(d), k -> new Agg()); a.interests++; a.amount = a.amount.add(amt);
            Agg sa = st.computeIfAbsent(norm(d.state()), k -> new Agg()); sa.interests++; sa.amount = sa.amount.add(amt);
            String sk = norm(d.state()) + "|" + norm(d.name()) + "|" + norm(l.village());
            if (subKeys.contains(sk)) { Agg b = sub.computeIfAbsent(sk, k -> new Agg()); b.interests++; b.amount = b.amount.add(amt); }
        }
        return new Aggs(dist, sub, st);
    }

    // -------- rows --------
    private static Row build(String level, String state, String district, String name, long pop, int children, long parentPop, Agg a) {
        Agg x = a == null ? new Agg() : a;
        return new Row(level, state, district, name, pop, children, parentPop <= 0 ? 0 : Math.round(10000.0 * pop / parentPop) / 100.0,
                x.listings, x.funding, x.interests, x.amount, 0, null);
    }

    private static List<Row> score(List<Row> rows, boolean reach) {
        int n = rows.size();
        if (n == 0) return rows;
        int maxL = rows.stream().mapToInt(Row::listings).max().orElse(0);
        double maxA = rows.stream().mapToDouble(r -> r.interestAmount().doubleValue()).max().orElse(0);
        int maxC = rows.stream().mapToInt(Row::children).max().orElse(0);
        long[] pops = rows.stream().mapToLong(Row::population).sorted().toArray();
        List<Row> out = new ArrayList<>(n);
        for (Row r : rows) {
            int below = 0;
            for (long p : pops) if (p < r.population()) below++;
            double popIdx = n == 1 ? 1 : (double) below / (n - 1);
            double supply = maxL == 0 ? 0 : (double) r.listings() / maxL;
            double demand = maxA == 0 ? 0 : r.interestAmount().doubleValue() / maxA;
            double reachIdx = maxC == 0 ? 0 : (double) r.children() / maxC;
            double wPop = reach ? 40 : 50;
            int cPop = (int) Math.round(wPop * popIdx), cSup = (int) Math.round(25 * supply), cDem = (int) Math.round(25 * demand);
            int cReach = reach ? (int) Math.round(10 * reachIdx) : 0;
            Map<String, Integer> comp = new LinkedHashMap<>();
            comp.put("population", cPop); comp.put("listings", cSup); comp.put("interest", cDem);
            if (reach) comp.put("reach", cReach);
            out.add(new Row(r.level(), r.state(), r.district(), r.name(), r.population(), r.children(), r.share(), r.listings(),
                    r.fundingAsked(), r.interests(), r.interestAmount(), cPop + cSup + cDem + cReach, comp));
        }
        return out;
    }

    public List<Row> states() {
        Cache c = census();
        Aggs ag = aggregate(c);
        Map<String, List<D>> byState = new TreeMap<>();
        for (D d : c.districts()) byState.computeIfAbsent(d.state(), k -> new ArrayList<>()).add(d);
        long total = c.districts().stream().mapToLong(D::pop).sum();
        List<Row> rows = new ArrayList<>();
        for (var e : byState.entrySet()) {
            long pop = e.getValue().stream().mapToLong(D::pop).sum();
            rows.add(build("STATE", e.getKey(), null, e.getKey(), pop, e.getValue().size(), total, ag.byState().get(norm(e.getKey()))));
        }
        return score(rows, true);
    }

    public List<Row> districts(String state) {
        Cache c = census();
        Aggs ag = aggregate(c);
        String st = norm(state);
        List<D> ds = c.districts().stream().filter(d -> st.isEmpty() || norm(d.state()).equals(st)).toList();
        Map<String, Integer> subCount = new HashMap<>();
        for (S s : c.subs()) subCount.merge(norm(s.state()) + "|" + norm(s.district()), 1, Integer::sum);
        long parent = ds.stream().mapToLong(D::pop).sum();
        List<Row> rows = new ArrayList<>();
        for (D d : ds)
            rows.add(build("DISTRICT", d.state(), d.name(), d.name(), d.pop(), subCount.getOrDefault(dkey(d), 0), parent, ag.byDistrict().get(dkey(d))));
        return score(rows, true);
    }

    public List<Row> subdistricts(String state, String district) {
        Cache c = census();
        Aggs ag = aggregate(c);
        String st = norm(state), di = norm(district);
        List<S> ss = c.subs().stream().filter(s -> (st.isEmpty() || norm(s.state()).equals(st)) && (di.isEmpty() || norm(s.district()).equals(di))).toList();
        Map<String, Long> parentPop = new HashMap<>();
        for (S s : ss) parentPop.merge(norm(s.state()) + "|" + norm(s.district()), s.pop(), Long::sum);
        List<Row> rows = new ArrayList<>();
        for (S s : ss)
            rows.add(build("SUBDISTRICT", s.state(), s.district(), s.name(), s.pop(), 0, parentPop.getOrDefault(norm(s.state()) + "|" + norm(s.district()), 0L), ag.bySub().get(skey(s))));
        return score(rows, false);
    }

    /** Ranked scorecard. level = district | subdistrict. */
    public List<Row> scorecard(String level, String state, String district, String sort, int limit, boolean lite) {
        List<Row> rows = "subdistrict".equalsIgnoreCase(level) ? subdistricts(state, district) : districts(state);
        Comparator<Row> cmp = switch (sort == null ? "score" : sort.toLowerCase()) {
            case "population" -> Comparator.comparingLong(Row::population).reversed();
            case "listings" -> Comparator.comparingInt(Row::listings).reversed();
            case "demand" -> Comparator.comparing(Row::interestAmount).reversed();
            case "name" -> Comparator.comparing(Row::name);
            default -> Comparator.comparingInt(Row::score).reversed().thenComparing(Comparator.comparingLong(Row::population).reversed());
        };
        List<Row> out = rows.stream().sorted(cmp).limit(Math.max(1, Math.min(limit, 1000))).toList();
        if (!lite) return out;
        return out.stream().map(r -> new Row(r.level(), r.state(), r.district(), r.name(), r.population(), r.children(), r.share(),
                r.listings(), r.fundingAsked(), r.interests(), r.interestAmount(), r.score(), null)).toList();
    }

    public static String method(String level) { return "subdistrict".equalsIgnoreCase(level) ? METHOD_SUB : METHOD_DISTRICT; }

    /** Location metrics for one place (used by comparison, matcher and the assistant). Empty map if the district is unknown. */
    public Map<String, Object> context(String state, String district, String subdistrict) {
        Cache c = census();
        D d = resolve(c.districts(), state, district);
        if (d == null) return Map.of();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("state", d.state());
        m.put("district", d.name());
        m.put("districtPopulation", d.pop());
        long statePop = c.districts().stream().filter(x -> norm(x.state()).equals(norm(d.state()))).mapToLong(D::pop).sum();
        m.put("shareOfState", statePop == 0 ? 0 : Math.round(10000.0 * d.pop() / statePop) / 100.0);
        int subs = (int) c.subs().stream().filter(s -> norm(s.state()).equals(norm(d.state())) && norm(s.district()).equals(norm(d.name()))).count();
        m.put("subdistricts", subs);
        if (subdistrict != null && !subdistrict.isBlank()) {
            for (S s : c.subs())
                if (norm(s.state()).equals(norm(d.state())) && norm(s.district()).equals(norm(d.name())) && norm(s.name()).equals(norm(subdistrict))) {
                    m.put("subdistrict", s.name());
                    m.put("subdistrictPopulation", s.pop());
                    break;
                }
        }
        districts(d.state()).stream().filter(r -> norm(r.name()).equals(norm(d.name()))).findFirst().ifPresent(r -> {
            m.put("listingsInDistrict", r.listings());
            m.put("interestInDistrictRs", r.interestAmount());
            m.put("opportunityScore", r.score());
        });
        m.put("source", "Census of India 2011");
        return m;
    }

    /** Every district name known to the census (used by the assistant to spot place names). */
    public List<String[]> districtNames() {
        return census().districts().stream().map(d -> new String[]{d.name(), d.state()}).toList();
    }

    public List<String> stateNames() {
        return census().districts().stream().map(D::state).distinct().sorted().toList();
    }
}
