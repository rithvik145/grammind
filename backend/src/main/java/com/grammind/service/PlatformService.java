package com.grammind.service;

import com.grammind.domain.Interest;
import com.grammind.domain.Investor;
import com.grammind.domain.Listing;
import com.grammind.repo.InterestRepository;
import com.grammind.repo.InvestorRepository;
import com.grammind.repo.ListingRepository;
import com.grammind.service.Views.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

/** The classic page's own data: the visitor's investor profile, their one listing, and interest in listings. */
@Service
public class PlatformService {
    private final InvestorRepository investors;
    private final ListingRepository listings;
    private final InterestRepository interests;
    private final Notifier notifier;
    private final JdbcTemplate jdbc;

    public PlatformService(InvestorRepository investors, ListingRepository listings, InterestRepository interests,
                           Notifier notifier, JdbcTemplate jdbc) {
        this.notifier = notifier;
        this.jdbc = jdbc;
        this.investors = investors;
        this.listings = listings;
        this.interests = interests;
    }

    /** Rs 1,000 crore: far above any rural listing, and inside the NUMERIC(14,2) columns. */
    private static final BigDecimal MAX_RUPEES = new BigDecimal("10000000000");
    /** DSCR and break-even are small ratios / month counts (NUMERIC(8,2) and NUMERIC(10,2)). */
    private static final BigDecimal MAX_RATIO = new BigDecimal("999999");

    private static String owner(String clientId) { return MarketService.owner(clientId); }

    private static String cut(String v, int max) {
        if (v == null) return null;
        return v.length() > max ? v.substring(0, max) : v;
    }

    /** null becomes 0; out-of-range values are refused with a clear message instead of a database error. */
    private static BigDecimal amount(BigDecimal v, String field, boolean allowNegative, BigDecimal max) {
        if (v == null) return BigDecimal.ZERO;
        if (!allowNegative && v.signum() < 0) throw ApiException.badRequest(field + " cannot be negative");
        if (v.abs().compareTo(max) > 0) throw ApiException.badRequest(field + " is too large");
        return v;
    }

    @Transactional(readOnly = true)
    public Bootstrap bootstrap(String clientId) {
        String o = owner(clientId);
        InvestorView inv = investors.findById(o).map(InvestorView::of).orElse(null);
        Listing mine = listings.findByOwner(o).orElse(null);
        List<ListingView> others = listings.findOthers(o).stream().map(l -> ListingView.of(l, false)).toList();
        List<InterestView> received = mine == null ? List.of()
                : interests.findByListingIdOrderByTsAsc(mine.getId()).stream().map(InterestView::ofMine).toList();
        return new Bootstrap(inv, mine == null ? null : ListingView.of(mine, true), others, received);
    }

    @Transactional
    public void saveInvestor(String clientId, InvestorRequest r) {
        String o = owner(clientId);
        Investor inv = investors.findById(o).orElseGet(() -> new Investor(o));
        String name = r.name() == null ? "" : r.name().trim();
        inv.setName(name.isEmpty() ? "Supporter" : cut(name, 80));
        inv.setBudget(r.budget() == null || r.budget().signum() <= 0 ? BigDecimal.valueOf(50000) : amount(r.budget(), "budget", false, MAX_RUPEES));
        inv.setRisk(r.risk() == null || r.risk().isBlank() ? "Moderate" : cut(r.risk(), 20));
        inv.setUpdated(System.currentTimeMillis());
        investors.save(inv);
    }

    @Transactional
    public void saveListing(String clientId, ListingRequest r) {
        String o = owner(clientId);
        if (r.businessType() == null || r.businessType().isBlank())
            throw ApiException.badRequest("businessType required");
        Listing l = listings.findByOwner(o)
                .orElseGet(() -> new Listing("u_" + o.substring(0, Math.min(12, o.length())), o));
        l.setBusinessType(cut(r.businessType(), 200));
        l.setState(cut(r.state(), 60));
        l.setDistrict(cut(r.district(), 60));
        l.setVillage(cut(r.village(), 80));
        l.setDscr(amount(r.dscr(), "dscr", true, MAX_RATIO));
        l.setMonthlySurplus(amount(r.monthlySurplus(), "monthlySurplus", true, MAX_RUPEES)); // a loss-making month is negative
        l.setFundingRequired(amount(r.fundingRequired(), "fundingRequired", false, MAX_RUPEES));
        l.setOwnerContribution(amount(r.ownerContribution(), "ownerContribution", false, MAX_RUPEES));
        l.setBreakEven(amount(r.breakEven(), "breakEven", true, MAX_RATIO));
        l.setRiskLevel(cut(r.riskLevel(), 20));
        l.setDecisionKey(cut(r.decisionKey(), 20));
        l.setUdyam(cut(r.udyam(), 40));
        l.setUpdated(System.currentTimeMillis());
        // every new or edited listing goes back to the moderation queue before it is shown to investors
        l.setStatus("PENDING");
        l.setReviewNote(null);
        listings.saveAndFlush(l);
        // an edited listing has to be verified again; same transaction, so a failed save leaves the badge as it was
        jdbc.update("UPDATE listings SET verified = FALSE, verified_note = NULL, verified_at = NULL WHERE owner = ?", o);
    }

    @Transactional
    public void deleteListing(String clientId) {
        listings.deleteByOwnerNotDemo(owner(clientId));
    }

    @Transactional
    public void addInterest(String clientId, InterestRequest r) {
        String o = owner(clientId);
        if (r.amount() == null || r.amount().signum() <= 0) throw ApiException.badRequest("Invalid amount");
        amount(r.amount(), "amount", false, MAX_RUPEES);
        Listing l = listings.findById(r.listingId() == null ? "" : r.listingId())
                .orElseThrow(() -> ApiException.notFound("Listing"));
        if (!"APPROVED".equals(l.getStatus())) throw ApiException.badRequest("This listing is not open for interest yet");
        if (o.equals(l.getOwner())) throw ApiException.badRequest("You cannot express interest in your own listing");
        String sup = r.supporter() == null || r.supporter().isBlank() ? "Supporter" : cut(r.supporter().trim(), 80);
        String pref = r.preference() == null || r.preference().isBlank() ? "Discuss Terms" : cut(r.preference(), 40);
        interests.save(new Interest(l.getId(), o, l.getBusinessType(), sup, r.amount(), pref));
        if (!l.isDemo())
            notifier.send(l.getOwner(), sup + " is interested in " + l.getBusinessType() + " (Rs " + r.amount().toBigInteger() + ", " + pref + ")", "interests");
    }
}
