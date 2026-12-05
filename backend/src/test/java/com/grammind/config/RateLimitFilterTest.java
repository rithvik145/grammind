package com.grammind.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.*;

class RateLimitFilterTest {
    private final RateLimitFilter filter = new RateLimitFilter();

    private MockHttpServletResponse login(String visitor) throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/admin/login");
        req.setRemoteAddr("10.0.0.5");                 // every request comes through the same hosting proxy
        req.addHeader("X-Forwarded-For", visitor);
        MockHttpServletResponse res = new MockHttpServletResponse();
        filter.doFilter(req, res, new MockFilterChain());
        return res;
    }

    @Test
    void limitIsPerVisitorNotPerProxy() throws Exception {
        for (int i = 0; i < 20; i++) assertEquals(200, login("198.51.100.1").getStatus());
        MockHttpServletResponse blocked = login("198.51.100.1");
        assertEquals(429, blocked.getStatus());
        assertTrue(blocked.getContentAsString().contains("\"message\""), "429 uses the same error key as the rest of the API");
        assertEquals(200, login("198.51.100.2").getStatus(), "another visitor behind the same proxy is not blocked");
    }

    @Test
    void unlistedPathsAreNotCounted() throws Exception {
        for (int i = 0; i < 200; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/schemes");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, new MockFilterChain());
            assertEquals(200, res.getStatus());
        }
    }
}
