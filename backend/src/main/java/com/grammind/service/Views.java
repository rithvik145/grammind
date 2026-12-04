package com.grammind.service;

import com.grammind.domain.Interest;
import com.grammind.domain.Investor;
import com.grammind.domain.Listing;

import java.math.BigDecimal;
import java.util.List;

/** JSON shapes the frontend expects (camelCase). */
public final class Views {
    private Views() {}

    public record InvestorView(String name, BigDecimal budget, String risk) {
        public static InvestorView of(Investor i) { return new InvestorView(i.getName(), i.getBudget(), i.getRisk()); }
    }

    public record ListingView(String id, String businessType, String state, String district, String village,
                              BigDecimal dscr, BigDecimal monthlySurplus, BigDecimal fundingRequired,
                              BigDecimal ownerContribution, BigDecimal breakEven, String riskLevel,
                              String decisionKey, String udyam, boolean demo,
                              String status, String reviewNote) {
        /** mine=true -> id is "me" so the frontend recognises its own listing. */
        public static ListingView of(Listing l, boolean mine) {
            return new ListingView(mine ? "me" : l.getId(), l.getBusinessType(), l.getState(), l.getDistrict(),
                    l.getVillage(), l.getDscr(), l.getMonthlySurplus(), l.getFundingRequired(),
                    l.getOwnerContribution(), l.getBreakEven(), l.getRiskLevel(), l.getDecisionKey(),
                    l.getUdyam(), l.isDemo(), l.getStatus(), l.getReviewNote());
        }
    }

    public record InterestView(Long id, String status, long ts, String listingId, String business, String supporter,
                               BigDecimal amount, String preference) {
        public static InterestView ofMine(Interest i) {
            return new InterestView(i.getId(), i.getStatus(), i.getTs(), "me", i.getBusiness(), i.getSupporter(), i.getAmount(), i.getPreference());
        }
    }

    public record Bootstrap(InvestorView investor, ListingView listing,
                            List<ListingView> listings, List<InterestView> interests) {}

    // ---- request bodies ----
    public record InvestorRequest(String name, BigDecimal budget, String risk) {}

    public record ListingRequest(String businessType, String state, String district, String village,
                                 BigDecimal dscr, BigDecimal monthlySurplus, BigDecimal fundingRequired,
                                 BigDecimal ownerContribution, BigDecimal breakEven, String riskLevel,
                                 String decisionKey, String udyam) {}

    public record InterestRequest(String listingId, String supporter, BigDecimal amount, String preference) {}
}
