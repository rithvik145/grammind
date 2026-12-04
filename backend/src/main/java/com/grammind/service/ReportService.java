package com.grammind.service;

import com.grammind.service.MarketService.Filter;
import com.grammind.service.MarketService.InterestRow;
import com.grammind.service.MarketService.ListingRow;
import com.grammind.service.RegionService.Row;
import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.*;

/** Builds filtered tables and writes them as CSV, Excel (.xlsx) or PDF. */
@Service
public class ReportService {
    public static final Set<String> FORMATS = Set.of("csv", "xlsx", "pdf");
    public static final Set<String> REPORTS = Set.of("listings", "interests", "census", "users", "chats");

    public record Table(String title, String subtitle, List<String> columns, List<List<Object>> rows) {}

    private final MarketService market;
    private final RegionService regions;
    private final JdbcTemplate jdbc;

    public ReportService(MarketService market, RegionService regions, JdbcTemplate jdbc) {
        this.market = market;
        this.regions = regions;
        this.jdbc = jdbc;
    }

    private static String p(Map<String, String> f, String k) {
        String v = f.get(k);
        return v == null || v.isBlank() ? null : v.trim();
    }
    private static BigDecimal num(Map<String, String> f, String k) {
        String v = p(f, k);
        if (v == null) return null;
        try { return new BigDecimal(v); } catch (NumberFormatException e) { throw ApiException.badRequest(k + " must be a number"); }
    }
    private static String ts(long t) { return t <= 0 ? "" : new SimpleDateFormat("yyyy-MM-dd HH:mm").format(new Date(t)); }

    private static String describe(Map<String, String> f, String... keys) {
        List<String> parts = new ArrayList<>();
        for (String k : keys) if (p(f, k) != null) parts.add(k + " = " + p(f, k));
        return parts.isEmpty() ? "No filters" : "Filters: " + String.join(", ", parts);
    }

    public Table listings(Map<String, String> f, boolean allStatuses, String viewer) {
        Filter flt = new Filter(p(f, "q"), p(f, "state"), p(f, "district"), p(f, "risk"), num(f, "minFunding"), num(f, "maxFunding"),
                p(f, "sector"), p(f, "sort"), 5000, allStatuses);
        List<ListingRow> ls = market.listings(flt, allStatuses ? null : viewer, false);
        List<List<Object>> rows = new ArrayList<>();
        for (ListingRow l : ls) {
            if (!allStatuses && !"APPROVED".equals(l.status())) continue;
            if (allStatuses && p(f, "status") != null && !p(f, "status").equalsIgnoreCase(l.status())) continue;
            rows.add(Arrays.asList(l.id(), l.businessType(), l.state(), l.district(), l.village(), l.fundingRequired(), l.ownerContribution(),
                    l.monthlySurplus(), l.dscr(), l.breakEven(), l.riskLevel(), l.decisionKey(), l.udyam(), l.status(), l.interests(), l.interestAmount()));
        }
        return new Table("Listings", describe(f, "q", "state", "district", "risk", "sector", "minFunding", "maxFunding", "status"),
                List.of("ID", "Business", "State", "District", "Village / sub-district", "Funding required (Rs)", "Owner contribution (Rs)",
                        "Monthly surplus (Rs)", "DSCR", "Break-even (units)", "Risk", "Decision", "Udyam", "Status", "Open interests", "Open interest (Rs)"), rows);
    }

    public Table interests(Map<String, String> f, boolean all, String client) {
        List<InterestRow> src;
        if (all) src = market.allInterests(p(f, "status"));
        else {
            Map<Long, InterestRow> m = new LinkedHashMap<>();
            for (InterestRow r : market.interestsMade(client)) m.put(r.id(), r);
            for (InterestRow r : market.interestsReceived(client)) m.put(r.id(), r);
            src = new ArrayList<>(m.values());
            src.sort(Comparator.comparingLong(InterestRow::ts).reversed());
        }
        String st = p(f, "status"), state = p(f, "state"), dist = p(f, "district");
        BigDecimal min = num(f, "minAmount"), max = num(f, "maxAmount");
        List<List<Object>> rows = new ArrayList<>();
        for (InterestRow r : src) {
            if (st != null && !st.equalsIgnoreCase("ALL") && !st.toUpperCase().replace(' ', '_').equals(r.status())) continue;
            if (state != null && !state.equalsIgnoreCase(r.state())) continue;
            if (dist != null && !dist.equalsIgnoreCase(r.district())) continue;
            if (min != null && r.amount().compareTo(min) < 0) continue;
            if (max != null && r.amount().compareTo(max) > 0) continue;
            rows.add(Arrays.asList(r.id(), ts(r.ts()), r.business(), r.state(), r.district(), r.supporter(), r.amount(),
                    r.preference(), MarketService.label(r.status()), r.note(), ts(r.statusUpdated() == null ? 0 : r.statusUpdated())));
        }
        return new Table("Investor interests", describe(f, "status", "state", "district", "minAmount", "maxAmount"),
                List.of("ID", "Date", "Business", "State", "District", "Investor", "Amount (Rs)", "Preference", "Stage", "Note", "Stage changed"), rows);
    }

    public Table census(Map<String, String> f) {
        String level = "subdistrict".equalsIgnoreCase(p(f, "level")) ? "subdistrict" : "district";
        int limit = 500;
        try { if (p(f, "limit") != null) limit = Math.max(1, Math.min(2000, Integer.parseInt(p(f, "limit")))); } catch (NumberFormatException e) { throw ApiException.badRequest("limit must be a number"); }
        List<Row> src = regions.scorecard(level, p(f, "state"), p(f, "district"), p(f, "sort"), 1000, false);
        Set<String> wanted = new HashSet<>();
        if (p(f, "places") != null) for (String s : p(f, "places").split(",")) wanted.add(RegionService.norm(s));
        List<List<Object>> rows = new ArrayList<>();
        for (Row r : src) {
            if (!wanted.isEmpty() && !wanted.contains(RegionService.norm(r.name()))) continue;
            if (rows.size() >= limit) break;
            rows.add(Arrays.asList(r.state(), r.district() == null ? "" : r.district(), r.name(), r.population(), r.share(),
                    "district".equals(level) ? r.children() : null, r.listings(), r.fundingAsked(), r.interests(), r.interestAmount(), r.score()));
        }
        return new Table("Census 2011 comparison (" + level + "s)",
                describe(f, "state", "district", "places", "sort") + ". Source: " + RegionService.SOURCE + ". " + RegionService.method(level),
                List.of("State", "District", "Name", "Population (2011)", level.equals("district") ? "Share of state %" : "Share of district %",
                        "Sub-districts", "Approved listings", "Funding asked (Rs)", "Open interests", "Open interest (Rs)", "Opportunity score"), rows);
    }

    public Table users() {
        return fromSql("Users", "SELECT i.owner AS client_id, i.name, i.budget, i.risk AS risk_appetite, " +
                "to_char(to_timestamp(i.updated / 1000.0), 'YYYY-MM-DD HH24:MI') AS profile_updated, " +
                "l.business_type, l.state, l.district, l.village, l.udyam, l.funding_required, l.owner_contribution, " +
                "l.monthly_surplus, l.dscr, l.break_even, l.risk_level, l.decision_key " +
                "FROM investors i LEFT JOIN listings l ON l.owner = i.owner ORDER BY i.updated DESC");
    }

    public Table chats() {
        return fromSql("Chat questions", "SELECT id, client_id, name, question, answer, status, " +
                "to_char(to_timestamp(asked_at / 1000.0), 'YYYY-MM-DD HH24:MI') AS asked, " +
                "to_char(to_timestamp(answered_at / 1000.0), 'YYYY-MM-DD HH24:MI') AS answered FROM chat_questions ORDER BY asked_at DESC");
    }

    private Table fromSql(String title, String sql) {
        List<Map<String, Object>> data = jdbc.queryForList(sql);
        List<String> cols = data.isEmpty() ? List.of() : new ArrayList<>(data.get(0).keySet());
        List<List<Object>> rows = new ArrayList<>();
        for (Map<String, Object> m : data) rows.add(new ArrayList<>(m.values()));
        return new Table(title, "", cols, rows);
    }

    // ---------------- writers ----------------
    private static String text(Object v) {
        if (v == null) return "";
        if (v instanceof BigDecimal b) return b.stripTrailingZeros().toPlainString();
        return v.toString();
    }

    /** Stops spreadsheet apps running a cell as a formula. */
    private static String safe(String s) {
        if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0 && !s.matches("-?\\d+(\\.\\d+)?")) return "'" + s;
        return s;
    }

    public byte[] csv(Table t) {
        StringBuilder sb = new StringBuilder("﻿");
        sb.append(String.join(",", t.columns().stream().map(ReportService::csvCell).toList())).append("\r\n");
        for (List<Object> r : t.rows()) {
            boolean first = true;
            for (Object v : r) {
                if (!first) sb.append(',');
                first = false;
                sb.append(csvCell(safe(text(v))));
            }
            sb.append("\r\n");
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static String csvCell(String s) {
        if (s.contains(",") || s.contains("\"") || s.contains("\n") || s.contains("\r")) return "\"" + s.replace("\"", "\"\"") + "\"";
        return s;
    }

    public byte[] xlsx(Table t) throws IOException {
        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sh = wb.createSheet(t.title().length() > 30 ? "Report" : t.title().replaceAll("[\\\\/?*\\[\\]:]", " "));
            CellStyle head = wb.createCellStyle();
            org.apache.poi.ss.usermodel.Font bold = wb.createFont();
            bold.setBold(true);
            head.setFont(bold);
            head.setFillForegroundColor(IndexedColors.LIGHT_YELLOW.getIndex());
            head.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            int r = 0;
            if (t.subtitle() != null && !t.subtitle().isBlank()) {
                sh.createRow(r++).createCell(0).setCellValue(t.subtitle());
                r++;
            }
            org.apache.poi.ss.usermodel.Row hr = sh.createRow(r++);
            for (int i = 0; i < t.columns().size(); i++) {
                Cell c = hr.createCell(i);
                c.setCellValue(t.columns().get(i));
                c.setCellStyle(head);
            }
            int headerRow = r - 1;
            for (List<Object> data : t.rows()) {
                org.apache.poi.ss.usermodel.Row row = sh.createRow(r++);
                for (int i = 0; i < data.size(); i++) {
                    Object v = data.get(i);
                    if (v == null) continue;
                    Cell c = row.createCell(i);
                    if (v instanceof Number n) c.setCellValue(n.doubleValue());
                    else c.setCellValue(safe(v.toString()));
                }
            }
            for (int i = 0; i < t.columns().size(); i++) { sh.autoSizeColumn(i); if (sh.getColumnWidth(i) > 12000) sh.setColumnWidth(i, 12000); }
            sh.createFreezePane(0, headerRow + 1);
            wb.write(out);
            return out.toByteArray();
        }
    }

    public byte[] pdf(Table t) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4.rotate(), 24, 24, 28, 28);
        PdfWriter.getInstance(doc, out);
        doc.open();
        Font h1 = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 15);
        Font small = FontFactory.getFont(FontFactory.HELVETICA, 8);
        Font hd = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 7);
        Font body = FontFactory.getFont(FontFactory.HELVETICA, 7);
        doc.add(new Paragraph("GRAMMIND - " + t.title(), h1));
        doc.add(new Paragraph(pdfText(t.subtitle() + "  Generated " + new SimpleDateFormat("yyyy-MM-dd HH:mm").format(new Date()) + ". " + t.rows().size() + " rows."), small));
        doc.add(new Paragraph(" ", small));
        if (!t.columns().isEmpty()) {
            PdfPTable table = new PdfPTable(t.columns().size());
            table.setWidthPercentage(100);
            table.setHeaderRows(1);
            for (String c : t.columns()) {
                PdfPCell cell = new PdfPCell(new Phrase(pdfText(c), hd));
                cell.setBackgroundColor(new java.awt.Color(245, 222, 160));
                cell.setPadding(3);
                table.addCell(cell);
            }
            int n = 0;
            for (List<Object> r : t.rows()) {
                if (n++ >= 2000) break;
                for (Object v : r) {
                    PdfPCell cell = new PdfPCell(new Phrase(pdfText(text(v)), body));
                    cell.setPadding(2.5f);
                    if (v instanceof Number) cell.setHorizontalAlignment(Element.ALIGN_RIGHT);
                    table.addCell(cell);
                }
            }
            doc.add(table);
            if (t.rows().size() > 2000) doc.add(new Paragraph("Showing the first 2000 rows. Use Excel or CSV for the full table.", small));
        }
        doc.close();
        return out.toByteArray();
    }

    /** The built-in PDF font covers Latin-1 only. */
    private static String pdfText(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder();
        for (char c : s.toCharArray()) b.append(c < 256 ? c : '?');
        return b.toString();
    }
}
