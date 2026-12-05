package com.grammind.web;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.junit.jupiter.api.Assertions.*;

class ClientIpTest {

    private static MockHttpServletRequest from(String remote, String forwarded) {
        MockHttpServletRequest r = new MockHttpServletRequest();
        r.setRemoteAddr(remote);
        if (forwarded != null) r.addHeader("X-Forwarded-For", forwarded);
        return r;
    }

    @Test
    void directVisitorIsTheRemoteAddress() {
        assertEquals("203.0.113.9", ClientIp.of(from("203.0.113.9", null)));
    }

    @Test
    void behindAPrivateProxyTheForwardedVisitorIsUsed() {
        assertEquals("198.51.100.7", ClientIp.of(from("10.0.0.5", "198.51.100.7")));
    }

    @Test
    void aSpoofedLeftHopCannotReplaceTheAddressTheProxySaw() {
        // the visitor sent "1.2.3.4" themselves; the proxy appended their real address on the right
        assertEquals("198.51.100.7", ClientIp.of(from("10.0.0.5", "1.2.3.4, 198.51.100.7")));
    }

    @Test
    void forwardedHeaderFromAPublicAddressIsIgnored() {
        assertEquals("203.0.113.9", ClientIp.of(from("203.0.113.9", "1.2.3.4")));
    }

    @Test
    void garbageInTheHeaderFallsBackToTheProxy() {
        assertEquals("10.0.0.5", ClientIp.of(from("10.0.0.5", "not-an-ip")));
    }

    @Test
    void hostNamesAreNeverResolved() {
        assertTrue(ClientIp.isLocal("face.bad"));      // looks like hex, but is not an IP literal
        assertFalse(ClientIp.isLocal("8.8.8.8"));
        assertTrue(ClientIp.isLocal("192.168.1.20"));
        assertTrue(ClientIp.isLocal("::1"));
    }
}
