package com.grammind.web;

import com.grammind.service.PlatformService;
import com.grammind.service.Views.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api")
public class ApiController {
    private static final String CLIENT = "X-Client-Id";
    private final PlatformService service;

    private final org.springframework.jdbc.core.JdbcTemplate jdbc;

    public ApiController(PlatformService service, org.springframework.jdbc.core.JdbcTemplate jdbc) {
        this.service = service;
        this.jdbc = jdbc;
    }

    @GetMapping("/health")
    public Map<String, Object> health() { return Map.of("ok", true); }

    @GetMapping("/bootstrap")
    public Bootstrap bootstrap(@RequestHeader(value = CLIENT, required = false) String client) {
        return service.bootstrap(client);
    }

    @PutMapping("/investor")
    public Map<String, Object> investor(@RequestHeader(value = CLIENT, required = false) String client,
                                        @RequestBody InvestorRequest body) {
        service.saveInvestor(client, body);
        return Map.of("ok", true);
    }

    @PutMapping("/listing")
    public Map<String, Object> putListing(@RequestHeader(value = CLIENT, required = false) String client,
                                          @RequestBody ListingRequest body) {
        service.saveListing(client, body);
        // an edited listing has to be verified again
        jdbc.update("UPDATE listings SET verified = FALSE, verified_note = NULL, verified_at = NULL WHERE owner = ?", client);
        return Map.of("ok", true);
    }

    @DeleteMapping("/listing")
    public Map<String, Object> deleteListing(@RequestHeader(value = CLIENT, required = false) String client) {
        service.deleteListing(client);
        return Map.of("ok", true);
    }

    @PostMapping("/interests")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> interest(@RequestHeader(value = CLIENT, required = false) String client,
                                        @RequestBody InterestRequest body) {
        service.addInterest(client, body);
        return Map.of("ok", true);
    }
}
