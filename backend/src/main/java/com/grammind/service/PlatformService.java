package com.grammind.service;

import com.grammind.domain.Interest;
import com.grammind.domain.Investor;
import com.grammind.domain.Listing;
import com.grammind.repo.InterestRepository;
import com.grammind.repo.InvestorRepository;
import com.grammind.repo.ListingRepository;
import com.grammind.service.Views.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.regex.Pattern;

@Service
public class PlatformService {
    private static final Pattern OWNER = Pattern.compile("^[A-Za-z0-9_-]{8,64}$");

    private final InvestorRepository investors;
    private final ListingRepository listings;
    private final InterestRepository interests;
    private final Notifier notifier;

    public PlatformService(InvestorRepository investors, ListingRepository listings, InterestRepository interests, Notifier notifier) {
        this.notifier = notifier;
        this.investors = investors;
        this.listings = listings;
        this.interests = interests;
    }

    private static String owner(String clientId) {
        if (clientId == null || !OWNER.matcher(clientId).matches())
            throw ApiException.badRequest("Missing or invalid X-Client-Id");
        return clientId;
    }
    private static String cut(String v, int max) {
        if (v == null) return null;
        return v.length() > max ? v.substring(0, max) : v;
    }
    private static BigDecimal nz(BigDecimal v) { return v == null ? BigDecimal.ZERO : v; }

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
        inv.setBudget(r.budget() == null || r.budget().signum() <= 0 ? BigDecimal.valueOf(50000) : r.budget());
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
        l.setDscr(nz(r.dscr()));
        l.setMonthlySurplus(nz(r.monthlySurplus()));
        l.setFundingRequired(nz(r.fundingRequired()));
        l.setOwnerContribution(nz(r.ownerContribution()));
        l.setBreakEven(nz(r.breakEven()));
        l.setRiskLevel(cut(r.riskLevel(), 20));
        l.setDecisionKey(cut(r.decisionKey(), 20));
        l.setUdyam(cut(r.udyam(), 40));
        l.setUpdated(System.currentTimeMillis());
        // every new or edited listing goes back to the moderation queue before it is shown to investors
        l.setStatus("PENDING");
        l.setReviewNote(null);
        listings.save(l);
    }

    @Transactional
    public void deleteListing(String clientId) {
        listings.deleteByOwnerNotDemo(owner(clientId));
    }

    @Transactional
    public void addInterest(String clientId, InterestRequest r) {
        String o = owner(clientId);
        if (r.amount() == null || r.amount().signum() <= 0) throw ApiException.badRequest("Invalid amount");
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
