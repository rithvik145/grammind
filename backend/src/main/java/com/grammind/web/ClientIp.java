package com.grammind.web;

import jakarta.servlet.http.HttpServletRequest;

import java.net.InetAddress;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * The visitor's IP address. Behind a hosting proxy (Render, nginx) every request arrives from the proxy, so
 * rate limits and sign-in lockouts keyed on getRemoteAddr() would put all visitors in one bucket.
 * A forwarded address is trusted only when the request came from this machine or a private network (the proxy).
 * Proxies append on the right, so the right-most public hop is the one the first trusted proxy saw;
 * anything further left was sent by the visitor and could be made up.
 */
public final class ClientIp {
    private static final Pattern IP_LITERAL = Pattern.compile("[0-9]{1,3}(\\.[0-9]{1,3}){3}|[0-9a-fA-F:]{2,45}");

    private ClientIp() {}

    public static String of(HttpServletRequest req) {
        String remote = strip(req.getRemoteAddr());
        String fwd = req.getHeader("X-Forwarded-For");
        if (fwd != null && !fwd.isBlank() && isLocal(remote)) {
            String[] hops = fwd.split(",");
            for (int i = hops.length - 1; i >= 0; i--) {
                String hop = strip(hops[i]);
                if (!IP_LITERAL.matcher(hop).matches()) break;
                if (!isLocal(hop) || i == 0) return hop;
            }
        }
        return remote;
    }

    private static String strip(String ip) {
        return ip == null ? "" : ip.strip().replaceFirst("^::ffff:", "");
    }

    /** Loopback, private or link-local. Only IP literals are parsed, so this never triggers a DNS lookup. */
    public static boolean isLocal(String ip) {
        if (ip == null || ip.isBlank() || !IP_LITERAL.matcher(ip).matches()) return true;
        try {
            InetAddress a = InetAddress.getByName(ip);
            String low = ip.toLowerCase(Locale.ROOT);
            return a.isLoopbackAddress() || a.isSiteLocalAddress() || a.isLinkLocalAddress() || a.isAnyLocalAddress()
                    || low.startsWith("fc") || low.startsWith("fd");
        } catch (Exception e) {
            return true;
        }
    }
}
