package com.grammind.service;

import com.grammind.service.MarketService.ListingRow;
import com.grammind.service.RegionService.Row;
import com.grammind.service.SchemeService.Match;
import com.grammind.service.SchemeService.MatchRequest;
import com.grammind.service.SchemeService.Scheme;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Rule-based Q&A that only states facts it can read from verified records:
 * approved schemes, approved listings and Census 2011 figures. Every fact carries a numbered citation.
 * Anything it cannot ground is refused instead of guessed.
 */
@Service
public class AssistantService {
    public record Citation(int n, String type, String id, String title, String detail, String url) {}
    /** actions: page moves or a person handoff the chat should carry out ("route:/schemes", "human:reason"); ai: written by the AI model. */
    public record Answer(String answer, List<Citation> citations, boolean grounded, List<String> suggestions, boolean specific,
                         List<String> actions, boolean ai) {}
    public record Turn(String role, String text) {}
    /** history: earlier turns of this chat; context: the visitor's saved business details. Both optional. */
    public record Ask(String question, String state, String district, List<Turn> history, String context) {}

    private static final Pattern MONEY = Pattern.compile("(?:rs\\.?|inr|₹)?\\s*(\\d+(?:\\.\\d+)?)\\s*(crore|cr|lakh|lakhs|lac|k|thousand)?", Pattern.CASE_INSENSITIVE);
    private static final Pattern PROMISE = Pattern.compile("guarantee|assured|definitely|for sure|will i get|will it be approved|sure to get|100%", Pattern.CASE_INSENSITIVE);

    private final SchemeService schemes;
    private final RegionService regions;
    private final MarketService market;

    private final AiService ai;

    public AssistantService(SchemeService schemes, RegionService regions, MarketService market, AiService ai) {
        this.ai = ai;
        this.schemes = schemes;
        this.regions = regions;
        this.market = market;
    }

    private static final class Ctx {
        final List<Citation> cites = new ArrayList<>();
        final StringBuilder out = new StringBuilder();
        int cite(String type, String id, String title, String detail, String url) {
            for (Citation c : cites) if (c.type().equals(type) && c.id().equals(id)) return c.n();
            int n = cites.size() + 1;
            cites.add(new Citation(n, type, id, title, detail, url));
            return n;
        }
        void line(String s) { out.append(s).append('\n'); }
    }

    static String money(BigDecimal v) {
        if (v == null) return "-";
        double d = v.doubleValue();
        if (d >= 10_000_000) return "Rs " + t(d / 10_000_000) + " crore";
        if (d >= 100_000) return "Rs " + t(d / 100_000) + " lakh";
        return "Rs " + v.toBigInteger();
    }
    private static String t(double d) { return d == Math.floor(d) ? String.valueOf((long) d) : String.format("%.1f", d); }
    private static String num(long n) { return String.format(Locale.forLanguageTag("en-IN"), "%,d", n); }

    private static BigDecimal parseMoney(String q) {
        Matcher m = MONEY.matcher(q);
        BigDecimal best = null;
        while (m.find()) {
            String unit = m.group(2);
            if (unit == null && (m.group().toLowerCase().matches(".*(rs|inr|₹).*") == false)) {
                // a bare number is only an amount when large enough to not be a year or count
                if (Double.parseDouble(m.group(1)) < 10000) continue;
            }
            double v = Double.parseDouble(m.group(1));
            if (unit != null) {
                String u = unit.toLowerCase();
                v *= u.startsWith("cr") ? 10_000_000 : (u.startsWith("l") ? 100_000 : 1000);
            }
            best = BigDecimal.valueOf(v);
        }
        return best;
    }

    private static boolean has(String q, String... words) {
        for (String w : words) if (q.contains(w)) return true;
        return false;
    }

    /** Lower-case words joined by single spaces; "&" is kept so "Jammu & Kashmir" still matches. */
    static String key(String s) {
        return s == null ? "" : s.toLowerCase().replaceAll("\\(.*?\\)", " ").replaceAll("[^a-z0-9& ]", " ").replaceAll("\\s+", " ").trim();
    }

    /** Every run of 1 to 5 consecutive words in the question, for constant-time name lookups. */
    static Set<String> grams(String q) {
        String[] w = key(q).split(" ");
        Set<String> g = new HashSet<>();
        for (int i = 0; i < w.length; i++) {
            StringBuilder b = new StringBuilder();
            for (int n = 0; n < 5 && i + n < w.length; n++) {
                if (n > 0) b.append(' ');
                b.append(w[i + n]);
                g.add(b.toString());
            }
        }
        return g;
    }

    // ---- lookup index (districts, states, scheme names), rebuilt every minute ----
    private record SchemeKey(Scheme scheme, Set<String> keys) {}
    private record Index(long at, Map<String, List<String[]>> districts, Map<String, String> states, List<SchemeKey> schemes) {}
    private volatile Index index;

    private Index index() {
        Index i = index;
        if (i != null && System.currentTimeMillis() - i.at() < 60_000) return i;
        Map<String, List<String[]>> d = new HashMap<>();
        for (String[] x : regions.districtNames()) {
            String k = key(x[0]);
            if (k.length() >= 4) d.computeIfAbsent(k, z -> new ArrayList<>()).add(x);
        }
        Map<String, String> st = new HashMap<>();
        for (String x : regions.stateNames()) st.put(key(x), x);
        List<SchemeKey> sk = new ArrayList<>();
        for (Scheme s : schemes.list(null, null, null, null, false)) {
            String id = s.id().toLowerCase();
            Set<String> keys = new HashSet<>();
            keys.add(key(s.name().split(" - ")[0]));
            keys.add(key(id.replace("-", " ")));
            keys.add(id.replace("-", ""));
            String first = id.contains("-") ? id.substring(0, id.indexOf('-')) : id;
            if (first.length() >= 4) keys.add(first);
            switch (id) {
                case "pm-vishwakarma" -> keys.add("vishwakarma");
                case "pmfme" -> { keys.add("pm fme"); keys.add("fme"); }
                case "standup-india" -> { keys.add("stand up"); keys.add("standup"); keys.add("stand up india"); }
                case "day-nrlm" -> keys.add("nrlm");
                case "nlm-ed" -> { keys.add("nlm"); keys.add("national livestock mission"); }
                case "aif" -> keys.add("agriculture infrastructure fund");
                default -> { }
            }
            keys.removeIf(String::isBlank);
            sk.add(new SchemeKey(s, keys));
        }
        i = new Index(System.currentTimeMillis(), d, st, sk);
        index = i;
        return i;
    }

    // ---- short-lived answer cache: repeated questions come back instantly ----
    private record Cached(long at, Answer answer) {}
    private final Map<String, Cached> cache = new java.util.concurrent.ConcurrentHashMap<>();

    public Answer ask(Ask a, String clientId) {
        String raw = a.question() == null ? "" : a.question().strip();
        if (raw.isEmpty()) throw ApiException.badRequest("Question is empty");
        if (raw.length() > 500) raw = raw.substring(0, 500);
        if (ai.enabled()) {                       // the AI model first; the rules below are the fallback
            Answer smart = ai.ask(new Ask(raw, a.state(), a.district(), a.history(), a.context()), clientId);
            if (smart != null) return smart;
        }
        String ck = key(raw) + "|" + key(a.state()) + "|" + key(a.district());
        long now = System.currentTimeMillis();
        Cached hit = cache.get(ck);
        if (hit != null && now - hit.at() < 60_000) return hit.answer();
        Answer ans = compute(raw, a, clientId);
        if (cache.size() > 500) cache.entrySet().removeIf(e -> now - e.getValue().at() > 60_000);
        if (cache.size() > 500) cache.clear();
        cache.put(ck, new Cached(now, ans));
        return ans;
    }

    private Answer compute(String raw, Ask a, String clientId) {
        String q = raw.toLowerCase();
        Set<String> g = grams(raw);
        Index ix = index();
        Ctx c = new Ctx();

        // ---- detect entities ----
        List<Scheme> named = new ArrayList<>();
        for (SchemeKey sk : ix.schemes())
            if (sk.keys().stream().anyMatch(g::contains) || q.contains(sk.scheme().name().toLowerCase())) named.add(sk.scheme());
        String state = null, district = null;
        // states first, so "Aurangabad, Bihar" picks the Bihar district
        String bestS = "";
        for (String gram : g) {
            String st = ix.states().get(gram);
            if (st != null && gram.length() > bestS.length()) { bestS = gram; state = st; }
        }
        String bestD = "";
        String[] pick = null;
        for (String gram : g) {
            List<String[]> ds = ix.districts().get(gram);
            if (ds == null || gram.length() <= bestD.length()) continue;
            if (gram.equals(bestS)) continue;   // "Goa" or "Delhi" asked as a state, not a district
            String want = state != null ? state : a.state();
            String[] chosen = ds.get(0);
            for (String[] d : ds) if (want != null && d[1].equalsIgnoreCase(want)) chosen = d;
            bestD = gram;
            pick = chosen;
        }
        if (pick != null) { district = pick[0]; state = pick[1]; }
        boolean namedPlace = district != null || state != null;
        if (state == null && a.state() != null && !a.state().isBlank()) state = a.state();
        if (district == null && state != null && a.district() != null && !a.district().isBlank() && q.contains("here")) district = a.district();
        Set<String> sectors = SchemeService.inferSectors(raw);
        BigDecimal amount = parseMoney(raw);
        List<String> cats = new ArrayList<>();
        if (has(q, "women", "woman", "female", "mahila")) cats.add("Women");
        if (g.contains("sc") || has(q, "scheduled caste", "dalit")) cats.add("SC");
        if (g.contains("st") || has(q, "scheduled tribe", "tribal", "adivasi")) cats.add("ST");
        if (g.contains("obc")) cats.add("OBC");

        boolean askedPopulation = has(q, "population", "people live", "how many people", "populous", "census", "inhabitants", "sub-district", "subdistrict", "tehsil", "taluk", "mandal");
        boolean askedListings = has(q, "listing", "listed", "invest", "enterprise", "who needs", "opportunit", "business in", "businesses");
        boolean askedOpportunity = has(q, "best district", "top district", "high potential", "highest potential", "rank", "where should", "which district", "most promising", "scorecard");
        boolean askedScheme = has(q, "scheme", "subsid", "loan", "credit", "eligib", "fund", "financ", "grant", "apply", "qualify", "benefit", "interest rate", "guarantee fund", "collateral");

        boolean specific = !named.isEmpty() || namedPlace || (!sectors.isEmpty() && askedScheme) || askedOpportunity;

        // ---- 1. named schemes ----
        if (!named.isEmpty()) {
            for (Scheme s : named.stream().limit(3).toList()) {
                int n = c.cite("SCHEME", s.id(), s.name(), s.benefit(), s.url());
                c.line("**" + s.name() + "** [" + n + "]");
                c.line("- " + s.summary());
                if (s.benefit() != null) c.line("- Benefit: " + s.benefit());
                if (s.eligibility() != null) c.line("- Who can apply: " + s.eligibility());
                if (s.maxFunding() != null || s.minFunding() != null)
                    c.line("- Loan range: " + (s.minFunding() != null ? money(s.minFunding()) : "no minimum") + " to " + (s.maxFunding() != null ? money(s.maxFunding()) : "no fixed maximum"));
                if (!s.states().contains("ALL")) c.line("- Only in: " + String.join(", ", s.states()));
                if (!s.categories().contains("ALL")) c.line("- Reserved for: " + String.join(", ", s.categories()));
            }
        }

        // ---- 2. scheme recommendation from sector / state / category / amount ----
        if (named.isEmpty() && (askedScheme || (!sectors.isEmpty() && !askedListings && !askedPopulation && !askedOpportunity))) {
            MatchRequest mr = new MatchRequest(sectors.isEmpty() ? null : sectors.iterator().next(), raw, state, district, null, null, amount, cats, false);
            List<Match> ms = schemes.match(mr);
            List<Match> good = ms.stream().filter(m -> !m.fit().equals("NOT_ELIGIBLE")).limit(4).toList();
            if (!good.isEmpty()) {
                c.line("Schemes that fit what you described" + (state != null ? " in " + state : "") + (sectors.isEmpty() ? "" : " for " + String.join("/", sectors)) + ":");
                for (Match m : good) {
                    Scheme s = m.scheme();
                    int n = c.cite("SCHEME", s.id(), s.name(), s.benefit(), s.url());
                    String notes = m.checks().stream().filter(k -> !k.ok()).map(k -> k.text()).findFirst().map(x -> " (note: " + x + ")").orElse("");
                    c.line("- " + s.name() + " - " + (s.benefit() == null ? s.kind().toLowerCase() : s.benefit()) + " [" + n + "]" + notes);
                }
                if (amount == null) c.line("Tell me the amount you need and your category for a tighter match.");
            }
        }

        // ---- 3. census ----
        if (district != null && (askedPopulation || (named.isEmpty() && !askedListings && !askedScheme && !askedOpportunity))) {
            Map<String, Object> ctx = regions.context(state, district, null);
            if (!ctx.isEmpty()) {
                String title = ctx.get("district") + ", " + ctx.get("state");
                int n = c.cite("CENSUS", RegionService.norm(title), title, "Population " + num((Long) ctx.get("districtPopulation")), null);
                c.line("**" + title + "** had a population of " + num((Long) ctx.get("districtPopulation")) + " in Census 2011 (" + ctx.get("shareOfState") + "% of the state, "
                        + ctx.get("subdistricts") + " sub-districts) [" + n + "].");
                if (ctx.get("listingsInDistrict") != null)
                    c.line("On GRAMMIND it has " + ctx.get("listingsInDistrict") + " approved listing(s) and an opportunity score of " + ctx.get("opportunityScore") + "/100 [" + n + "].");
                if (has(q, "sub-district", "subdistrict", "tehsil", "taluk", "mandal", "largest", "biggest")) {
                    List<Row> subs = regions.subdistricts((String) ctx.get("state"), (String) ctx.get("district")).stream()
                            .sorted(Comparator.comparingLong(Row::population).reversed()).limit(5).toList();
                    if (!subs.isEmpty()) {
                        c.line("Largest sub-districts:");
                        for (Row r : subs) c.line("- " + r.name() + ": " + num(r.population()) + " [" + n + "]");
                    }
                }
            }
        } else if (state != null && askedPopulation) {
            for (Row r : regions.states()) if (RegionService.norm(r.state()).equals(RegionService.norm(state))) {
                int n = c.cite("CENSUS", RegionService.norm(r.state()), r.state(), "Population " + num(r.population()), null);
                c.line("**" + r.state() + "** had a population of " + num(r.population()) + " across " + r.children() + " districts in Census 2011 [" + n + "].");
            }
        }

        // ---- 4. top districts ----
        if (askedOpportunity) {
            List<Row> top = regions.scorecard("district", state, null, "score", 3, true);
            if (!top.isEmpty()) {
                c.line("Highest opportunity scores" + (state != null ? " in " + state : " across India") + " (population, listings and investor interest):");
                for (Row r : top) {
                    int n = c.cite("CENSUS", RegionService.norm(r.state() + " " + r.name()), r.name() + ", " + r.state(), "Score " + r.score() + "/100", null);
                    c.line("- " + r.name() + ", " + r.state() + ": score " + r.score() + "/100, population " + num(r.population()) + " [" + n + "]");
                }
                c.line("The score is relative to the places compared, not an absolute forecast.");
            }
        }

        // ---- 5. listings ----
        if (askedListings) {
            MarketService.Filter f = new MarketService.Filter(null, state, district, null, null, null,
                    sectors.isEmpty() ? null : sectors.iterator().next(), "newest", 5, false);
            List<ListingRow> ls = market.listings(f, clientId != null && clientId.matches("[A-Za-z0-9_-]{8,64}") ? clientId : null, false);
            if (!ls.isEmpty()) {
                c.line("Approved listings" + (district != null ? " in " + district : state != null ? " in " + state : "") + ":");
                for (ListingRow l : ls) {
                    int n = c.cite("LISTING", l.id(), l.businessType(), money(l.fundingRequired()) + " needed, " + l.district() + ", " + l.state(), null);
                    c.line("- " + l.businessType() + ", " + l.district() + " (" + l.state() + "): needs " + money(l.fundingRequired())
                            + (l.dscr() != null ? ", DSCR " + l.dscr().stripTrailingZeros().toPlainString() : "") + (l.riskLevel() != null ? ", " + l.riskLevel() + " risk" : "") + " [" + n + "]");
                }
            } else {
                c.line("There are no approved listings" + (district != null ? " in " + district : state != null ? " in " + state : "") + " matching that yet.");
            }
        }

        // ---- finish ----
        boolean grounded = !c.cites.isEmpty();
        StringBuilder text = c.out;
        if (PROMISE.matcher(raw).find()) {
            text.append("\nI cannot confirm that anyone will be approved. Banks and agencies decide each application - check the official page cited above.\n");
        }
        if (!grounded && text.toString().isBlank()) {
            text.append("I could not find a verified scheme, listing or Census figure that answers this, so I will not guess. ")
                    .append("Try naming a scheme (for example PMEGP or MUDRA), a district, or a business type - or ask a person.");
        } else if (c.cites.stream().anyMatch(x -> x.type().equals("SCHEME"))) {
            text.append("\nSchemes change often - confirm the latest rules on the linked official page before applying.");
        }
        List<String> sug = grounded ? List.of() : List.of("Which schemes fit a dairy unit in Tamil Nadu?", "What is the population of Thane?", "Tell me about PMEGP");
        return new Answer(text.toString().strip(), c.cites, grounded, sug, specific && grounded, List.of(), false);
    }
}
