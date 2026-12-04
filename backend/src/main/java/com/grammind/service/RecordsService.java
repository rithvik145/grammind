package com.grammind.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.grammind.service.ReportService.Table;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Saves a full copy of every listing and investor offer once a week, for moderators. Copies are never changed
 * or deleted, so earlier weeks stay as they were. The server checks every hour, so a week that passed while
 * the computer was off is caught up soon after the next start. Browser identifiers and phone numbers are left out.
 */
@Service
public class RecordsService {
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("d MMM yyyy, h:mm a").withZone(ZoneId.of("Asia/Kolkata"));
    private static final String LISTINGS = "SELECT id AS \"ID\", business_type AS \"Business\", state AS \"State\", district AS \"District\", " +
            "village AS \"Village\", funding_required AS \"Funding required (Rs)\", owner_contribution AS \"Owner contribution (Rs)\", " +
            "monthly_surplus AS \"Monthly surplus (Rs)\", dscr AS \"DSCR\", risk_level AS \"Risk\", udyam AS \"Udyam\", status AS \"Status\", " +
            "review_note AS \"Review note\", CASE WHEN verified THEN 'Yes' ELSE 'No' END AS \"Verified\", " +
            "CASE WHEN demo THEN 'Yes' ELSE 'No' END AS \"Sample\", updated AS \"Last changed\" FROM listings ORDER BY id";
    private static final String INTERESTS = "SELECT id AS \"ID\", ts AS \"Date\", listing_id AS \"Listing\", business AS \"Business\", " +
            "supporter AS \"Investor\", amount AS \"Amount (Rs)\", preference AS \"Preference\", status AS \"Stage\", note AS \"Note\", " +
            "status_updated AS \"Stage changed\" FROM interests ORDER BY id";

    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final long everyMs;
    private final ObjectMapper json = new ObjectMapper().enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);

    public RecordsService(JdbcTemplate jdbc, AuditService audit, @Value("${grammind.records.days:7}") int days) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.everyMs = Math.max(1, days) * 86_400_000L;
    }

    @Scheduled(initialDelay = 30_000, fixedDelay = 3_600_000)
    public void weekly() {
        if (System.currentTimeMillis() >= nextDue()) take("WEEKLY", "System");
    }

    /** When the next automatic copy is due; copies made by hand do not move it. */
    public long nextDue() {
        Long last = jdbc.queryForObject("SELECT MAX(taken_at) FROM record_copies WHERE source = 'WEEKLY'", Long.class);
        return last == null ? 0 : last + everyMs;
    }

    @Transactional(isolation = Isolation.REPEATABLE_READ)
    public long take(String source, String actor) {
        Table l = read("Listings", LISTINGS, "Last changed"), i = read("Investor offers", INTERESTS, "Date", "Stage changed");
        Long id = jdbc.queryForObject("INSERT INTO record_copies(taken_at, source, listing_count, interest_count, listings, interests) " +
                        "VALUES (?,?,?,?,?,?) RETURNING id", Long.class,
                System.currentTimeMillis(), source, l.rows().size(), i.rows().size(), write(l), write(i));
        audit.record(actor, "RECORD_COPY", "records", String.valueOf(id), source + " | listings: " + l.rows().size() + " | offers: " + i.rows().size());
        return id;
    }

    public List<Map<String, Object>> list() {
        return jdbc.queryForList("SELECT id, taken_at, source, listing_count, interest_count FROM record_copies ORDER BY taken_at DESC");
    }

    public Table table(long id, String part) {
        if (!part.equals("listings") && !part.equals("interests")) throw ApiException.notFound("Record");
        List<String> found = jdbc.queryForList("SELECT " + part + " FROM record_copies WHERE id = ?", String.class, id);
        if (found.isEmpty()) throw ApiException.notFound("Record");
        try { return json.readValue(found.get(0), Table.class); }
        catch (JsonProcessingException e) { throw new IllegalStateException("Saved record " + id + " cannot be read", e); }
    }

    private Table read(String title, String sql, String... times) {
        List<String> dates = List.of(times);
        List<String> columns = new ArrayList<>();
        List<List<Object>> rows = jdbc.query(sql, rs -> {
            var meta = rs.getMetaData();
            for (int c = 1; c <= meta.getColumnCount(); c++) columns.add(meta.getColumnLabel(c));
            List<List<Object>> out = new ArrayList<>();
            while (rs.next()) {
                List<Object> row = new ArrayList<>();
                for (String name : columns) {
                    Object v = rs.getObject(name);
                    row.add(dates.contains(name) && v instanceof Number n
                            ? (n.longValue() > 0 ? WHEN.format(Instant.ofEpochMilli(n.longValue())) : "") : v);
                }
                out.add(row);
            }
            return out;
        });
        return new Table(title, "Copy saved " + WHEN.format(Instant.now()), columns, rows);
    }

    private String write(Table t) {
        try { return json.writeValueAsString(t); }
        catch (JsonProcessingException e) { throw new IllegalStateException(e); }
    }
}
