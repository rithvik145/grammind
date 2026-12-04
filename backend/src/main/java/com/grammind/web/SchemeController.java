package com.grammind.web;

import com.grammind.service.MarketService;
import com.grammind.service.SchemeService;
import com.grammind.service.SchemeService.Match;
import com.grammind.service.SchemeService.MatchRequest;
import com.grammind.service.SchemeService.Scheme;
import com.grammind.service.SchemeService.SchemeSubmit;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Scheme catalogue, eligibility matcher and public scheme suggestions (held for moderation). */
@RestController
@RequestMapping("/api/schemes")
public class SchemeController {
    private static final String CLIENT = "X-Client-Id";
    private final SchemeService schemes;

    public SchemeController(SchemeService schemes) { this.schemes = schemes; }

    @GetMapping
    public List<Scheme> list(@RequestParam(required = false) String q, @RequestParam(required = false) String state,
                             @RequestParam(required = false) String sector, @RequestParam(required = false) String kind,
                             @RequestParam(defaultValue = "false") boolean lite) {
        return schemes.list(q, state, sector, kind, lite);
    }

    @GetMapping("/options")
    public Map<String, Object> options() {
        return Map.of("sectors", SchemeService.SECTORS, "categories", SchemeService.CATEGORIES, "kinds", SchemeService.KINDS);
    }

    @GetMapping("/{id}")
    public Scheme one(@PathVariable String id) { return schemes.get(id, false); }

    @PostMapping("/match")
    public Map<String, Object> match(@RequestBody MatchRequest r, @RequestParam(defaultValue = "false") boolean lite) {
        List<Match> ms = schemes.match(r);
        if (lite) ms = ms.stream().map(m -> new Match(m.scheme().lite(), m.fit(), m.score(), m.checks())).toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("matches", ms);
        out.put("region", schemes.regionContext(r));
        out.put("disclaimer", "Indicative match from published scheme rules. Banks and agencies decide each application - check the official page.");
        return out;
    }

    @PostMapping("/suggest")
    public Map<String, Object> suggest(@RequestHeader(value = CLIENT, required = false) String client, @RequestBody SchemeSubmit r) {
        String id = schemes.create(r, MarketService.owner(client), false);
        return Map.of("id", id, "status", "PENDING");
    }
}
