package com.grammind.web;

import com.grammind.service.AdminAuth;
import com.grammind.service.AdminAuth.Role;
import com.grammind.service.AssistantService;
import com.grammind.service.Notifier;
import com.grammind.service.AssistantService.Answer;
import com.grammind.service.AssistantService.Ask;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

/**
 * Chat: grounded answers with citations, plus questions saved for a person to reply to.
 *   POST /api/chat/ask                  grounded answer {question, state?, district?} -> answer + citations
 *   POST /api/chat/questions            save a question   (header X-Client-Id)
 *   GET  /api/chat/mine                 this browser's questions and replies
 *   GET  /api/chat/admin?status=PENDING|ANSWERED|ALL        (admin sign-in)
 *   POST /api/chat/admin/{id}/answer    body {"answer":"..."}  (admin sign-in)
 */
@RestController
@RequestMapping("/api/chat")
public class ChatController {
    private static final String CLIENT = "X-Client-Id";
    private final JdbcTemplate jdbc;
    private final AdminAuth auth;
    private final AssistantService assistant;
    private final Notifier notifier;

    public ChatController(JdbcTemplate jdbc, AdminAuth auth, AssistantService assistant, Notifier notifier) {
        this.notifier = notifier;
        this.jdbc = jdbc;
        this.auth = auth;
        this.assistant = assistant;
    }

    private static String clean(String s, int max) {
        if (s == null) return null;
        s = s.strip();
        return s.length() > max ? s.substring(0, max) : s;
    }

    private static String client(String c) {
        if (c == null || !c.matches("[A-Za-z0-9_-]{6,64}")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Missing client id");
        return c;
    }

    @PostMapping("/ask")
    public Answer ask(@RequestHeader(value = CLIENT, required = false) String c, @RequestBody Ask body) {
        return assistant.ask(body, c);
    }

    @PostMapping("/questions")
    public Map<String, Object> askPerson(@RequestHeader(value = CLIENT, required = false) String c, @RequestBody Map<String, String> body) {
        String id = client(c);
        String q = clean(body.get("question"), 1000);
        if (q == null || q.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Question is empty");
        Long pending = jdbc.queryForObject("SELECT COUNT(*) FROM chat_questions WHERE client_id=? AND status='PENDING'", Long.class, id);
        if (pending != null && pending >= 20) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many open questions");
        Long newId = jdbc.queryForObject(
            "INSERT INTO chat_questions(client_id,name,question,context,asked_at) VALUES (?,?,?,?,?) RETURNING id", Long.class,
            id, clean(body.get("name"), 80), q, clean(body.get("context"), 2000), System.currentTimeMillis());
        return Map.of("id", newId, "status", "PENDING");
    }

    @GetMapping("/mine")
    public List<Map<String, Object>> mine(@RequestHeader(value = CLIENT, required = false) String c) {
        return jdbc.queryForList("SELECT id, question, answer, status, asked_at, answered_at FROM chat_questions WHERE client_id=? ORDER BY asked_at", client(c));
    }

    @GetMapping("/admin")
    public List<Map<String, Object>> list(@RequestParam(defaultValue = "PENDING") String status, HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        if ("ALL".equalsIgnoreCase(status))
            return jdbc.queryForList("SELECT * FROM chat_questions ORDER BY asked_at DESC LIMIT 500");
        return jdbc.queryForList("SELECT * FROM chat_questions WHERE status=? ORDER BY asked_at LIMIT 500", status.toUpperCase());
    }

    /** Deletes every chat question and reply. Users and listings are not touched. */
    @PostMapping("/admin/reset")
    public Map<String, Object> reset(HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        int n = jdbc.update("DELETE FROM chat_questions");
        return Map.of("deleted", n);
    }

    @PostMapping("/admin/{id}/answer")
    public Map<String, Object> answer(@PathVariable long id, @RequestBody Map<String, String> body, HttpServletRequest req) {
        auth.require(req, Role.ADMIN);
        String a = clean(body.get("answer"), 2000);
        if (a == null || a.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Answer is empty");
        int n = jdbc.update("UPDATE chat_questions SET answer=?, status='ANSWERED', answered_at=? WHERE id=?", a, System.currentTimeMillis(), id);
        if (n == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No such question");
        jdbc.queryForList("SELECT client_id FROM chat_questions WHERE id=?", String.class, id)
                .forEach(to -> notifier.send(to, "The team replied to your question. Open Gigi to read it.", "chat"));
        return Map.of("id", id, "status", "ANSWERED");
    }
}
