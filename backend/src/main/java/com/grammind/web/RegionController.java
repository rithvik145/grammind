package com.grammind.web;

import com.grammind.service.RegionService;
import com.grammind.service.RegionService.Row;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** State -> district -> sub-district drill-down and opportunity scorecards. */
@RestController
@RequestMapping("/api/regions")
public class RegionController {
    private final RegionService regions;

    public RegionController(RegionService regions) { this.regions = regions; }

    private static Row slim(Row r) {
        return new Row(r.level(), r.state(), r.district(), r.name(), r.population(), r.children(), r.share(),
                r.listings(), r.fundingAsked(), r.interests(), r.interestAmount(), r.score(), null);
    }

    private static Map<String, Object> wrap(List<Row> rows, String level, boolean lite) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("rows", lite ? rows.stream().map(RegionController::slim).toList() : rows);
        m.put("source", RegionService.SOURCE);
        m.put("method", RegionService.method(level));
        return m;
    }

    @GetMapping("/states")
    public Map<String, Object> states(@RequestParam(defaultValue = "false") boolean lite) {
        return wrap(regions.states(), "district", lite);
    }

    @GetMapping("/districts")
    public Map<String, Object> districts(@RequestParam(defaultValue = "") String state, @RequestParam(defaultValue = "false") boolean lite) {
        return wrap(regions.districts(state), "district", lite);
    }

    @GetMapping("/subdistricts")
    public Map<String, Object> subdistricts(@RequestParam(defaultValue = "") String state, @RequestParam(defaultValue = "") String district,
                                            @RequestParam(defaultValue = "false") boolean lite) {
        return wrap(regions.subdistricts(state, district), "subdistrict", lite);
    }

    @GetMapping("/scorecard")
    public Map<String, Object> scorecard(@RequestParam(defaultValue = "district") String level, @RequestParam(defaultValue = "") String state,
                                         @RequestParam(defaultValue = "") String district, @RequestParam(defaultValue = "score") String sort,
                                         @RequestParam(defaultValue = "20") int limit, @RequestParam(defaultValue = "false") boolean lite) {
        return wrap(regions.scorecard(level, state, district, sort, limit, lite), level, false);
    }

    @GetMapping("/context")
    public Map<String, Object> context(@RequestParam(defaultValue = "") String state, @RequestParam(defaultValue = "") String district,
                                       @RequestParam(defaultValue = "") String subdistrict) {
        return regions.context(state, district, subdistrict);
    }
}
