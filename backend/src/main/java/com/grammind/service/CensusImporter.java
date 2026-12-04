package com.grammind.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * Imports Census of India 2011 Primary Census Abstract (village/town-wise) CSV files
 * placed in the census folder. Each file is imported once (tracked in census_files).
 * Handles the official layout: rows with Level = STATE / DISTRICT / SUB-DISTRICT / TOWN / VILLAGE,
 * a Name column and a total-population column (TOT_P).
 */
@Component
public class CensusImporter implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(CensusImporter.class);

    private static final Map<String, String> STATE_CODES = Map.ofEntries(
        Map.entry("1", "Jammu & Kashmir"), Map.entry("2", "Himachal Pradesh"), Map.entry("3", "Punjab"),
        Map.entry("4", "Chandigarh"), Map.entry("5", "Uttarakhand"), Map.entry("6", "Haryana"),
        Map.entry("7", "NCT of Delhi"), Map.entry("8", "Rajasthan"), Map.entry("9", "Uttar Pradesh"),
        Map.entry("10", "Bihar"), Map.entry("11", "Sikkim"), Map.entry("12", "Arunachal Pradesh"),
        Map.entry("13", "Nagaland"), Map.entry("14", "Manipur"), Map.entry("15", "Mizoram"),
        Map.entry("16", "Tripura"), Map.entry("17", "Meghalaya"), Map.entry("18", "Assam"),
        Map.entry("19", "West Bengal"), Map.entry("20", "Jharkhand"), Map.entry("21", "Odisha"),
        Map.entry("22", "Chhattisgarh"), Map.entry("23", "Madhya Pradesh"), Map.entry("24", "Gujarat"),
        Map.entry("25", "Daman & Diu"), Map.entry("26", "Dadra & Nagar Haveli"), Map.entry("27", "Maharashtra"),
        Map.entry("28", "Andhra Pradesh"), Map.entry("29", "Karnataka"), Map.entry("30", "Goa"),
        Map.entry("31", "Lakshadweep"), Map.entry("32", "Kerala"), Map.entry("33", "Tamil Nadu"),
        Map.entry("34", "Puducherry"), Map.entry("35", "Andaman & Nicobar Islands"));

    private final JdbcTemplate jdbc;
    private final String dir;

    public CensusImporter(JdbcTemplate jdbc, @Value("${grammind.census-dir}") String dir) {
        this.jdbc = jdbc;
        this.dir = dir;
    }

    @Override
    public void run(String... args) {
        Path folder = Path.of(dir);
        if (!Files.isDirectory(folder)) {
            log.info("Census folder '{}' not found - skipping census import", folder.toAbsolutePath());
            return;
        }
        try (Stream<Path> files = Files.list(folder)) {
            files.filter(f -> f.getFileName().toString().toLowerCase().endsWith(".csv")).sorted().forEach(this::importFile);
        } catch (IOException e) {
            log.warn("Could not read census folder: {}", e.getMessage());
        }
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM census_places", Long.class);
        log.info("Census places available: {}", total);
    }

    private void importFile(Path file) {
        String fname = file.getFileName().toString();
        Integer done = jdbc.queryForObject("SELECT COUNT(*) FROM census_files WHERE file_name=?", Integer.class, fname);
        if (done != null && done > 0) return;
        try {
            List<String> lines = readLines(file);
            int headerAt = -1;
            int cName = -1, cLevel = -1, cPop = -1, cState = -1, cDistrict = -1;
            for (int i = 0; i < Math.min(lines.size(), 15); i++) {
                List<String> cells = parseCsv(lines.get(i));
                int n = -1, lv = -1, p = -1, st = -1, di = -1;
                for (int c = 0; c < cells.size(); c++) {
                    String h = cells.get(c).toLowerCase().replaceAll("[^a-z0-9]", "");
                    switch (h) {
                        case "name", "townvillagename", "placename" -> n = c;
                        case "level" -> lv = c;
                        case "totp", "totalpopulationperson", "totalpopulation", "population", "persons" -> p = c;
                        case "state", "statename" -> st = c;
                        case "district", "districtname" -> di = c;
                        default -> { }
                    }
                }
                if (n >= 0 && p >= 0) {
                    headerAt = i; cName = n; cLevel = lv; cPop = p; cState = st; cDistrict = di;
                    break;
                }
            }
            if (headerAt < 0) {
                log.warn("{}: could not find Name and TOT_P (total population) columns - skipped", fname);
                return;
            }
            String curState = null, curDistrict = null;
            List<Object[]> batch = new ArrayList<>();
            List<Object[]> areas = new ArrayList<>();
            for (int i = headerAt + 1; i < lines.size(); i++) {
                List<String> r = parseCsv(lines.get(i));
                if (r.size() <= Math.max(cName, cPop)) continue;
                String name = r.get(cName).trim();
                String level = cLevel >= 0 && cLevel < r.size() ? r.get(cLevel).trim().toUpperCase() : "VILLAGE";
                if (name.isEmpty()) continue;
                if (cState >= 0 && cState < r.size() && !r.get(cState).isBlank()) curState = stateName(r.get(cState).trim(), curState);
                if (cDistrict >= 0 && cDistrict < r.size() && !r.get(cDistrict).isBlank()
                        && !r.get(cDistrict).trim().matches("\\d+")) curDistrict = r.get(cDistrict).trim();
                if (level.equals("STATE")) { curState = name; continue; }
                boolean isDistrict = level.equals("DISTRICT");
                boolean isSub = level.equals("SUB-DISTRICT") || level.equals("SUBDISTRICT");
                if (isDistrict) curDistrict = name;
                boolean village = level.contains("VILLAGE");
                boolean town = level.contains("TOWN") && !isSub;
                if (!village && !town && !isDistrict && !isSub) continue;
                long pop;
                try { pop = Long.parseLong(r.get(cPop).replace(",", "").replace("\"", "").trim()); }
                catch (NumberFormatException e) { continue; }
                if (isDistrict || isSub) {
                    areas.add(new Object[]{curState, curDistrict, name, isDistrict ? "DISTRICT" : "SUBDIST", pop, fname});
                    continue;
                }
                batch.add(new Object[]{curState, curDistrict, name, village ? "VILLAGE" : "TOWN", pop, fname});
            }
            // District / sub-district totals are stored only from summary files (A-1). Village-level
            // files repeat them, so skip those to avoid duplicates.
            if (batch.isEmpty()) batch = areas;
            jdbc.batchUpdate("INSERT INTO census_places (state,district,name,level,population,source_file) VALUES (?,?,?,?,?,?)", batch);
            jdbc.update("INSERT INTO census_files (file_name,row_count,imported_at) VALUES (?,?,?)",
                    fname, batch.size(), System.currentTimeMillis());
            log.info("Imported {} census rows from {}", batch.size(), fname);
        } catch (Exception e) {
            log.warn("Failed to import {}: {}", fname, e.getMessage());
        }
    }

    private static String stateName(String v, String fallback) {
        if (v.matches("\\d+")) return STATE_CODES.getOrDefault(String.valueOf(Integer.parseInt(v)), fallback);
        return v;
    }

    private static List<String> readLines(Path f) throws IOException {
        try {
            List<String> l = Files.readAllLines(f, StandardCharsets.UTF_8);
            if (!l.isEmpty() && l.get(0).startsWith("﻿")) l.set(0, l.get(0).substring(1));
            return l;
        } catch (CharacterCodingException e) {
            return Files.readAllLines(f, StandardCharsets.ISO_8859_1);
        }
    }

    /** Minimal CSV line parser (handles quoted cells with commas). */
    static List<String> parseCsv(String line) {
        List<String> out = new ArrayList<>();
        StringBuilder sb = new StringBuilder();
        boolean q = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (c == '"') {
                if (q && i + 1 < line.length() && line.charAt(i + 1) == '"') { sb.append('"'); i++; }
                else q = !q;
            } else if (c == ',' && !q) { out.add(sb.toString()); sb.setLength(0); }
            else sb.append(c);
        }
        out.add(sb.toString());
        return out;
    }
}
