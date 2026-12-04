package com.grammind.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "interests")
public class Interest {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false) private long ts;
    @Column(name = "listing_id", nullable = false) private String listingId;
    @Column(name = "supporter_owner", nullable = false) private String supporterOwner;
    private String business;
    @Column(nullable = false) private String supporter;
    @Column(nullable = false) private BigDecimal amount;
    @Column(nullable = false) private String preference;
    @Column(nullable = false) private String status = "NEW";
    @Column(name = "status_updated") private Long statusUpdated;
    private String note;

    protected Interest() {}
    public Interest(String listingId, String supporterOwner, String business,
                    String supporter, BigDecimal amount, String preference) {
        this.ts = System.currentTimeMillis();
        this.listingId = listingId;
        this.supporterOwner = supporterOwner;
        this.business = business;
        this.supporter = supporter;
        this.amount = amount;
        this.preference = preference;
    }

    public Long getId() { return id; }
    public long getTs() { return ts; }
    public String getListingId() { return listingId; }
    public String getSupporterOwner() { return supporterOwner; }
    public String getBusiness() { return business; }
    public String getSupporter() { return supporter; }
    public BigDecimal getAmount() { return amount; }
    public String getPreference() { return preference; }
    public String getStatus() { return status; }
    public Long getStatusUpdated() { return statusUpdated; }
    public String getNote() { return note; }
    public void changeStatus(String status, String note) {
        this.status = status;
        this.note = note;
        this.statusUpdated = System.currentTimeMillis();
    }
}
