package com.grammind.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "listings")
public class Listing {
    @Id
    @Column(length = 40)
    private String id;
    @Column(nullable = false, unique = true) private String owner;
    @Column(nullable = false) private boolean demo;
    @Column(name = "business_type", nullable = false) private String businessType;
    private String state;
    private String district;
    private String village;
    private BigDecimal dscr;
    @Column(name = "monthly_surplus") private BigDecimal monthlySurplus;
    @Column(name = "funding_required", nullable = false) private BigDecimal fundingRequired;
    @Column(name = "owner_contribution") private BigDecimal ownerContribution;
    @Column(name = "break_even") private BigDecimal breakEven;
    @Column(name = "risk_level") private String riskLevel;
    @Column(name = "decision_key") private String decisionKey;
    private String udyam;
    @Column(nullable = false) private long updated;
    @Column(nullable = false) private String status = "APPROVED";
    @Column(name = "review_note") private String reviewNote;

    protected Listing() {}
    public Listing(String id, String owner) { this.id = id; this.owner = owner; }

    public String getId() { return id; }
    public String getOwner() { return owner; }
    public boolean isDemo() { return demo; }
    public String getBusinessType() { return businessType; }
    public void setBusinessType(String v) { this.businessType = v; }
    public String getState() { return state; }
    public void setState(String v) { this.state = v; }
    public String getDistrict() { return district; }
    public void setDistrict(String v) { this.district = v; }
    public String getVillage() { return village; }
    public void setVillage(String v) { this.village = v; }
    public BigDecimal getDscr() { return dscr; }
    public void setDscr(BigDecimal v) { this.dscr = v; }
    public BigDecimal getMonthlySurplus() { return monthlySurplus; }
    public void setMonthlySurplus(BigDecimal v) { this.monthlySurplus = v; }
    public BigDecimal getFundingRequired() { return fundingRequired; }
    public void setFundingRequired(BigDecimal v) { this.fundingRequired = v; }
    public BigDecimal getOwnerContribution() { return ownerContribution; }
    public void setOwnerContribution(BigDecimal v) { this.ownerContribution = v; }
    public BigDecimal getBreakEven() { return breakEven; }
    public void setBreakEven(BigDecimal v) { this.breakEven = v; }
    public String getRiskLevel() { return riskLevel; }
    public void setRiskLevel(String v) { this.riskLevel = v; }
    public String getDecisionKey() { return decisionKey; }
    public void setDecisionKey(String v) { this.decisionKey = v; }
    public String getUdyam() { return udyam; }
    public void setUdyam(String v) { this.udyam = v; }
    public long getUpdated() { return updated; }
    public void setUpdated(long v) { this.updated = v; }
    public String getStatus() { return status; }
    public void setStatus(String v) { this.status = v; }
    public String getReviewNote() { return reviewNote; }
    public void setReviewNote(String v) { this.reviewNote = v; }
}
