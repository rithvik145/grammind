package com.grammind.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;

/**
 * Imports the India Post "All India Pincode Directory" CSV placed in the PIN folder, so every PIN code
 * can be looked up on this machine. The most recently modified file is used, and it replaces earlier data.
 */
@Component
public class PinImporter implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(PinImporter.class);

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final String dir;

    public PinImporter(JdbcTemplate jdbc, PlatformTransactionManager txm, @Value("${grammind.pincode-dir}") String dir) {
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(txm);
        this.dir = dir;
    }

    @Override
    public void run(String... args) {
        Path folder = Path.of(dir);
        if (Files.isDirectory(folder)) {
            try (Stream<Path> files = Files.list(folder)) {
                files.filter(f -> f.getFileName().toString().toLowerCase().endsWith(".csv"))
                        .max(Comparator.comparingLong(f -> f.toFile().lastModified()))
                        .ifPresent(this::importFile);
            } catch (IOException e) {
                log.warn("Could not read PIN folder: {}", e.getMessage());
            }
        }
        log.info("Post offices available offline: {}", jdbc.queryForObject("SELECT COUNT(*) FROM pin_offices", Long.class));
    }

    private void importFile(Path file) {
        String fname = file.getFileName().toString();
        long size = file.toFile().length();
        Integer done = jdbc.queryForObject("SELECT COUNT(*) FROM pin_files WHERE file_name = ? AND size = ?", Integer.class, fname, size);
        if (done != null && done > 0) return;
        try {
            List<Object[]> rows = parse(readLines(file));
            if (rows.isEmpty()) {
                log.warn("{}: no usable rows (needs officename, pincode, district and statename columns) - skipped", fname);
                return;
            }
            tx.executeWithoutResult(s -> {
                jdbc.update("DELETE FROM pin_offices");
                jdbc.update("DELETE FROM pin_files");
                jdbc.batchUpdate("INSERT INTO pin_offices (pin,name,name_norm,branch_type,delivery,block,district,state,state_norm) VALUES (?,?,?,?,?,?,?,?,?)", rows);
                jdbc.update("INSERT INTO pin_files (file_name,size,row_count,imported_at) VALUES (?,?,?,?)",
                        fname, size, rows.size(), System.currentTimeMillis());
            });
            log.info("Imported {} post offices from {}", rows.size(), fname);
        } catch (Exception e) {
            log.warn("Failed to import {}: {}", fname, e.getMessage());
        }
    }

    static List<Object[]> parse(List<String> lines) {
        List<Object[]> rows = new ArrayList<>();
        if (lines.isEmpty()) return rows;
        int name = -1, pin = -1, type = -1, delivery = -1, block = -1, district = -1, state = -1;
        List<String> head = CensusImporter.parseCsv(lines.get(0));
        for (int c = 0; c < head.size(); c++) {
            switch (norm(head.get(c))) {
                case "officename" -> name = c;
                case "pincode" -> pin = c;
                case "officetype" -> type = c;
                case "delivery", "deliverystatus" -> delivery = c;
                case "taluk", "block" -> block = c;
                case "district", "districtname" -> district = c;
                case "statename", "state" -> state = c;
                default -> { }
            }
        }
        if (name < 0 || pin < 0 || district < 0 || state < 0) return rows;
        for (int i = 1; i < lines.size(); i++) {
            List<String> r = CensusImporter.parseCsv(lines.get(i));
            String p = cell(r, pin);
            String n = cell(r, name).replaceAll("(?i)\\s+(B\\.?O|S\\.?O|H\\.?O|G\\.?P\\.?O)\\.?$", "").strip();
            if (!p.matches("[1-9][0-9]{5}") || n.isEmpty()) continue;
            String st = title(cell(r, state));
            rows.add(new Object[]{p, n, norm(n),
                    cell(r, type).toUpperCase().startsWith("B") ? "Branch Post Office" : "Post Office",
                    cell(r, delivery).toLowerCase().startsWith("non") ? "Non-Delivery" : "Delivery",
                    title(cell(r, block)), title(cell(r, district)), st, norm(st)});
        }
        return rows;
    }

    private static String cell(List<String> r, int c) {
        if (c < 0 || c >= r.size()) return "";
        String v = r.get(c).strip();
        return v.equalsIgnoreCase("NA") ? "" : v;
    }

    private static String norm(String s) { return s.toLowerCase().replaceAll("[^a-z0-9]", ""); }

    /** The directory writes places in capitals: "ANDHRA PRADESH" becomes "Andhra Pradesh". */
    private static String title(String s) {
        if (!s.equals(s.toUpperCase())) return s;
        StringBuilder b = new StringBuilder();
        boolean start = true;
        for (char c : s.toLowerCase().toCharArray()) {
            b.append(start ? Character.toUpperCase(c) : c);
            start = !Character.isLetter(c);
        }
        return b.toString().replace(" And ", " and ");
    }

    private static List<String> readLines(Path f) throws IOException {
        List<String> l;
        try { l = Files.readAllLines(f, StandardCharsets.UTF_8); }
        catch (CharacterCodingException e) { l = Files.readAllLines(f, StandardCharsets.ISO_8859_1); }
        if (!l.isEmpty() && l.get(0).startsWith("﻿")) l.set(0, l.get(0).substring(1));
        return l;
    }
}
