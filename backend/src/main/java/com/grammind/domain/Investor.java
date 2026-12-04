package com.grammind.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "investors")
public class Investor {
    @Id
    @Column(length = 64)
    private String owner;
    @Column(nullable = false) private String name;
    @Column(nullable = false) private BigDecimal budget;
    @Column(nullable = false) private String risk;
    @Column(nullable = false) private long updated;

    protected Investor() {}
    public Investor(String owner) { this.owner = owner; }

    public String getOwner() { return owner; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public BigDecimal getBudget() { return budget; }
    public void setBudget(BigDecimal budget) { this.budget = budget; }
    public String getRisk() { return risk; }
    public void setRisk(String risk) { this.risk = risk; }
    public long getUpdated() { return updated; }
    public void setUpdated(long updated) { this.updated = updated; }
}
