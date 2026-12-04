package com.grammind.web;

import com.grammind.service.ApiException;
import com.grammind.service.SchemeService;
import com.grammind.service.SchemeService.Match;
import com.grammind.service.SchemeService.MatchRequest;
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
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

/**
 * POST /api/report/readiness: a one-file "Business and Scheme Readiness" PDF to take to a bank or investor.
 * The figures are the visitor's own; sums are done here so the report is consistent. Nothing is stored.
 */
@RestController
@RequestMapping("/api/report")
public class ReadinessController {
    private final SchemeService schemes;

    public ReadinessController(SchemeService schemes) { this.schemes = schemes; }

    public record Figures(String name, String businessType, String state, String district, String village, String pin,
                          String udyam, double capital, double projectCost, double unitPrice, double dailyVolume,
                          double dailyCost, double loanRate, int months) {}

    private record Sums(double revenue, double cost, double surplus, double dscr) {}

    private static Sums sums(Figures f, double emi, double priceChange, double costChange) {
        double rev = f.unitPrice() * f.dailyVolume() * 30 * (1 + priceChange), cost = f.dailyCost() * 30 * (1 + costChange);
        return new Sums(rev, cost, rev - cost, emi > 0 ? (rev - cost) / emi : 0);
    }

    @PostMapping("/readiness")
    public ResponseEntity<byte[]> readiness(@RequestBody Figures f) {
        if (f.businessType() == null || f.businessType().isBlank()) throw ApiException.badRequest("Choose a business first");
        for (double v : new double[]{f.capital(), f.projectCost(), f.unitPrice(), f.dailyVolume(), f.dailyCost()})
            if (!Double.isFinite(v) || v < 0 || v > 1e10) throw ApiException.badRequest("Check the business figures");
        if (!(f.loanRate() >= 0 && f.loanRate() <= 36) || f.months() < 6 || f.months() > 360)
            throw ApiException.badRequest("Check the interest rate and loan term");

        double loan = Math.max(0, f.projectCost() - f.capital()), r = f.loanRate() / 1200;
        double emi = loan == 0 ? 0 : r == 0 ? loan / f.months() : loan * r * Math.pow(1 + r, f.months()) / (Math.pow(1 + r, f.months()) - 1);
        Sums normal = sums(f, emi, 0, 0), stress = sums(f, emi, -0.2, 0.2);
        List<Match> matches = schemes.match(new MatchRequest(null, f.businessType(), blank(f.state()), blank(f.district()), null,
                null, loan > 0 ? BigDecimal.valueOf(Math.round(loan)) : null, null, false));

        Font title = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 17), head = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 12),
                text = FontFactory.getFont(FontFactory.HELVETICA, 9.5f), bold = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9.5f),
                small = FontFactory.getFont(FontFactory.HELVETICA_OBLIQUE, 8);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4, 40, 40, 40, 40);
        PdfWriter.getInstance(doc, out);
        doc.open();
        doc.add(new Paragraph("Business and Scheme Readiness Report", title));
        doc.add(new Paragraph("Prepared with GRAMMIND on " + LocalDate.now(ZoneId.of("Asia/Kolkata")).format(DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.ENGLISH)), text));
        doc.add(new Paragraph("All business figures are declared by the applicant and have not been verified or audited. This is not a loan approval or a guarantee.", small));

        section(doc, head, "Applicant and business");
        doc.add(table(text, bold, new String[][]{
                {"Entrepreneur", latin(f.name())}, {"Business", latin(f.businessType())},
                {"Location", latin(f.village()) + ", " + latin(f.district()) + ", " + latin(f.state()) + "  " + latin(f.pin())},
                {"Udyam number (as entered)", latin(f.udyam())}}));

        section(doc, head, "Funding");
        doc.add(table(text, bold, new String[][]{
                {"Project cost", rs(f.projectCost())}, {"Own capital", rs(f.capital())}, {"Loan required", rs(loan)},
                {"Assumed interest and term", f.loanRate() + "% a year, " + f.months() + " months"},
                {"Monthly instalment (EMI)", rs(emi)}, {"Total interest over the term", rs(Math.max(0, emi * f.months() - loan))}}));

        section(doc, head, "Monthly performance and repayment capacity");
        doc.add(table(text, bold, new String[][]{
                {"", "Expected", "Stress (price -20%, cost +20%)"},
                {"Revenue", rs(normal.revenue()), rs(stress.revenue())}, {"Costs", rs(normal.cost()), rs(stress.cost())},
                {"Surplus", rs(normal.surplus()), rs(stress.surplus())},
                {"Debt service cover (DSCR)", dscr(normal.dscr(), emi), dscr(stress.dscr(), emi)},
                {"Left after EMI", rs(normal.surplus() - emi), rs(stress.surplus() - emi)}}));
        doc.add(new Paragraph("Based on " + trim(f.dailyVolume()) + " units a day at " + rs(f.unitPrice()) + ", daily costs " + rs(f.dailyCost())
                + ", 30 days a month." + (f.unitPrice() > 0 ? " Break-even: " + (long) Math.ceil(f.dailyCost() / f.unitPrice()) + " units a day." : ""), small));

        section(doc, head, "Government schemes that may fit");
        if (matches.isEmpty()) doc.add(new Paragraph("No scheme in the GRAMMIND catalogue matched these details.", text));
        else {
            String[][] rows = new String[Math.min(8, matches.size()) + 1][];
            rows[0] = new String[]{"Scheme", "Benefit", "Fit", "Official page"};
            for (int i = 1; i < rows.length; i++) {
                Match m = matches.get(i - 1);
                rows[i] = new String[]{latin(m.scheme().name()), latin(m.scheme().benefit()),
                        "ELIGIBLE".equals(m.fit()) ? "Matches rules checked" : "Check conditions", latin(m.scheme().url())};
            }
            doc.add(table(text, bold, rows));
        }
        doc.add(new Paragraph("Scheme matching is indicative and checks only sector, state, category and amount. Social category was assumed to be General. Confirm eligibility on the official page; banks and agencies decide each application.", small));
        doc.close();

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"grammind-readiness-report.pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(out.toByteArray());
    }

    private static void section(Document doc, Font font, String name) {
        Paragraph p = new Paragraph(name, font);
        p.setSpacingBefore(12);
        p.setSpacingAfter(6);
        doc.add(p);
    }

    private static PdfPTable table(Font text, Font bold, String[][] rows) {
        PdfPTable t = new PdfPTable(rows[0].length);
        t.setWidthPercentage(100);
        for (int i = 0; i < rows.length; i++)
            for (int c = 0; c < rows[i].length; c++) {
                boolean strong = c == 0 || (i == 0 && rows[i].length > 2);
                PdfPCell cell = new PdfPCell(new Phrase(rows[i][c], strong ? bold : text));
                cell.setPadding(5);
                cell.setBorderColor(new Color(190, 200, 205));
                cell.setVerticalAlignment(Element.ALIGN_MIDDLE);
                t.addCell(cell);
            }
        return t;
    }

    /** The built-in PDF fonts only draw Latin letters, so other scripts are marked rather than silently dropped. */
    private static String latin(String s) {
        if (s == null || s.isBlank()) return "-";
        String v = s.length() > 200 ? s.substring(0, 200) : s;
        v = v.replace("₹", "Rs ").replace('–', '-').replace('—', '-');
        return v.chars().anyMatch(ch -> ch > 255) ? v.replaceAll("[^\\x20-\\xFF]+", "[non-English text]") : v;
    }

    private static String blank(String s) { return s == null || s.isBlank() ? null : s; }
    private static String rs(double v) { return (v < 0 ? "-Rs " : "Rs ") + NumberFormat.getIntegerInstance(new Locale("en", "IN")).format(Math.abs(Math.round(v))); }
    private static String dscr(double d, double emi) {
        return emi == 0 ? "No loan" : d <= 0 ? "No surplus to pay with" : String.format(Locale.ENGLISH, "%.2f times", d);
    }
    private static String trim(double d) { return d == Math.floor(d) ? String.valueOf((long) d) : String.valueOf(d); }
}
