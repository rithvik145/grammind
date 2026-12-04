package com.grammind.web;

import com.grammind.service.MarketService;
import com.grammind.service.MarketService.*;
import jakarta.servlet.http.HttpServletRequest;
import com.grammind.service.AdminAuth;
import com.grammind.service.AdminAuth.Role;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/** Marketplace: filtered listings, interest tracking, notifications, shortlist and comparison. */
@RestController
@RequestMapping("/api")
public class MarketController {
    private static final String CLIENT = "X-Client-Id";
    private final MarketService market;
    private final AdminAuth auth;

    public MarketController(MarketService market, AdminAuth auth) {
        this.market = market;
        this.auth = auth;
    }

    private static String viewer(String c) { return c != null && c.matches("[A-Za-z0-9_-]{8,64}") ? c : null; }

    @GetMapping("/market/listings")
    public List<ListingRow> listings(@RequestHeader(value = CLIENT, required = false) String client,
                                     @RequestParam(required = false) String q, @RequestParam(required = false) String state,
                                     @RequestParam(required = false) String district, @RequestParam(required = false) String risk,
                                     @RequestParam(required = false) String sector, @RequestParam(required = false) BigDecimal minFunding,
                                     @RequestParam(required = false) BigDecimal maxFunding, @RequestParam(defaultValue = "newest") String sort,
                                     @RequestParam(defaultValue = "100") int limit, @RequestParam(defaultValue = "false") boolean lite) {
        Filter f = new Filter(q, state, district, risk, minFunding, maxFunding, sector, sort, Math.max(1, Math.min(limit, 500)), false);
        return market.listings(f, viewer(client), lite);
    }

    @GetMapping("/market/listings/{id}")
    public ListingRow listing(@RequestHeader(value = CLIENT, required = false) String client, @PathVariable String id) {
        return market.listing(id, viewer(client));
    }

    // ---- interest workflow ----
    @GetMapping("/interests/made")
    public List<InterestRow> made(@RequestHeader(value = CLIENT, required = false) String client) { return market.interestsMade(client); }

    @GetMapping("/interests/received")
    public List<InterestRow> received(@RequestHeader(value = CLIENT, required = false) String client) { return market.interestsReceived(client); }

    public record StatusRequest(String status, String note) {}

    @PutMapping("/interests/{id}/status")
    public Map<String, Object> status(@RequestHeader(value = CLIENT, required = false) String client, @PathVariable long id,
                                      @RequestBody StatusRequest r, HttpServletRequest req) {
        Role role = auth.roleOf(req);
        boolean admin = role != Role.NONE;
        String actor = admin ? auth.actor(req) : "Listing owner";
        market.setInterestStatus(id, r.status(), r.note(), client, admin, actor);
        return Map.of("ok", true);
    }

    // ---- notifications ----
    @GetMapping("/notifications")
    public Map<String, Object> notifications(@RequestHeader(value = CLIENT, required = false) String client) {
        List<Note> n = market.notifications(client);
        return Map.of("unread", n.stream().filter(x -> !x.read()).count(), "items", n);
    }

    @PostMapping("/notifications/read")
    public Map<String, Object> read(@RequestHeader(value = CLIENT, required = false) String client) {
        market.markRead(client);
        return Map.of("ok", true);
    }

    // ---- shortlist and comparison ----
    @GetMapping("/shortlist")
    public Map<String, Object> shortlist(@RequestHeader(value = CLIENT, required = false) String client,
                                         @RequestParam(defaultValue = "false") boolean lite) {
        return market.shortlist(client, lite);
    }

    @PutMapping("/shortlist/{type}/{id}")
    public Map<String, Object> add(@RequestHeader(value = CLIENT, required = false) String client, @PathVariable String type, @PathVariable String id) {
        market.shortlistAdd(client, type, id);
        return Map.of("ok", true);
    }

    @DeleteMapping("/shortlist/{type}/{id}")
    public Map<String, Object> remove(@RequestHeader(value = CLIENT, required = false) String client, @PathVariable String type, @PathVariable String id) {
        market.shortlistRemove(client, type, id);
        return Map.of("ok", true);
    }

    @PostMapping("/compare")
    public Map<String, Object> compare(@RequestHeader(value = CLIENT, required = false) String client, @RequestBody CompareRequest r) {
        return market.compare(client, r);
    }
}
