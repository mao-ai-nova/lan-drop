package com.landrop;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Discovers and ranks local IPv4 network interfaces so real LAN/Wi-Fi adapters
 * are prioritized over virtual interfaces (WSL, Hyper-V, VPN TUN/TAP, etc.).
 */
public final class NetworkUtils {

    private static final String[] VIRTUAL_KEYWORDS = {
        "wsl", "hyper-v", "vethernet", "virtual", "vmware", "vbox", "virtualbox",
        "docker", "tun", "tap", "singbox", "wintun", "clash", "v2ray",
        "wireguard", "zerotier", "tailscale", "vpn", "bluetooth", "teredo",
        "isatap", "km-test", "loopback"
    };

    private static final String[] WIFI_KEYWORDS = {
        "wi-fi", "wifi", "wlan", "wireless", "802.11", "无线"
    };

    private static final String[] ETHERNET_KEYWORDS = {
        "ethernet", "以太网", "realtek", "intel", "gigabit"
    };

    private NetworkUtils() {
    }

    public static final class LanInterface {
        public final String name;
        public final String displayName;
        public final String ip;
        public final int score;
        public final boolean recommended;

        public LanInterface(String name, String displayName, String ip, int score, boolean recommended) {
            this.name = name;
            this.displayName = displayName;
            this.ip = ip;
            this.score = score;
            this.recommended = recommended;
        }

        public Map<String, Object> toMap() {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("name", name);
            map.put("displayName", displayName);
            map.put("ip", ip);
            map.put("score", score);
            map.put("recommended", recommended);
            return map;
        }
    }

    /**
     * Lists active non-loopback IPv4 interfaces ranked by suitability for LAN phone access.
     */
    public static List<LanInterface> listLanInterfaces() {
        List<LanInterface> candidates = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            if (ifaces == null) {
                return candidates;
            }
            while (ifaces.hasMoreElements()) {
                NetworkInterface ni = ifaces.nextElement();
                try {
                    if (!ni.isUp() || ni.isLoopback()) {
                        continue;
                    }
                    String name = ni.getName() != null ? ni.getName() : "";
                    String displayName = ni.getDisplayName() != null ? ni.getDisplayName() : name;
                    boolean p2p = ni.isPointToPoint();

                    Enumeration<InetAddress> addrs = ni.getInetAddresses();
                    while (addrs.hasMoreElements()) {
                        InetAddress addr = addrs.nextElement();
                        if (!(addr instanceof Inet4Address)) {
                            continue;
                        }
                        if (addr.isLoopbackAddress() || addr.isLinkLocalAddress()) {
                            continue;
                        }
                        String ip = addr.getHostAddress();
                        if (ip == null || ip.startsWith("127.") || ip.startsWith("169.254.")) {
                            continue;
                        }
                        int score = scoreInterface(name, displayName, ip, p2p);
                        candidates.add(new LanInterface(name, displayName, ip, score, false));
                    }
                } catch (SocketException ignored) {
                    // Skip interfaces that fail state inspection
                }
            }
        } catch (SocketException ignored) {
            return candidates;
        }

        Collections.sort(candidates, new Comparator<LanInterface>() {
            @Override
            public int compare(LanInterface a, LanInterface b) {
                int cmp = Integer.compare(b.score, a.score);
                if (cmp != 0) {
                    return cmp;
                }
                return a.ip.compareTo(b.ip);
            }
        });

        List<LanInterface> result = new ArrayList<>(candidates.size());
        for (int i = 0; i < candidates.size(); i++) {
            LanInterface c = candidates.get(i);
            result.add(new LanInterface(c.name, c.displayName, c.ip, c.score, i == 0));
        }
        return result;
    }

    private static int scoreInterface(String name, String displayName, String ip, boolean isPointToPoint) {
        int score = 0;
        String combined = (name + " " + displayName).toLowerCase(Locale.ROOT);

        boolean hasVirtual = containsAny(combined, VIRTUAL_KEYWORDS);
        if (hasVirtual) {
            score -= 100;
        }
        if (isPointToPoint) {
            score -= 80;
        }

        if (containsAny(combined, WIFI_KEYWORDS)) {
            score += 50;
        } else if (!hasVirtual && containsAny(combined, ETHERNET_KEYWORDS)) {
            score += 40;
        }

        if (ip.startsWith("192.168.")) {
            score += 30;
        } else if (ip.startsWith("10.")) {
            score += 20;
        } else if (isRfc1918_172(ip)) {
            score += 10;
        }
        return score;
    }

    private static boolean containsAny(String haystack, String[] needles) {
        for (String needle : needles) {
            if (haystack.contains(needle)) {
                return true;
            }
        }
        return false;
    }

    private static boolean isRfc1918_172(String ip) {
        if (!ip.startsWith("172.")) {
            return false;
        }
        int secondDot = ip.indexOf('.', 4);
        if (secondDot < 0) {
            return false;
        }
        try {
            int secondOctet = Integer.parseInt(ip.substring(4, secondDot));
            return secondOctet >= 16 && secondOctet <= 31;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /**
     * Checks whether a remote client IP belongs to the local PC itself.
     */
    public static boolean isLocalClient(String remoteIp) {
        if (remoteIp == null || remoteIp.trim().isEmpty()) {
            return false;
        }
        String ip = normalizeIp(remoteIp);
        if ("127.0.0.1".equals(ip) || "::1".equals(ip) || "0:0:0:0:0:0:0:1".equals(ip)) {
            return true;
        }
        return getAllLocalIps().contains(ip);
    }

    private static String normalizeIp(String rawIp) {
        String ip = rawIp.trim();
        int pct = ip.indexOf('%');
        if (pct > 0) {
            ip = ip.substring(0, pct);
        }
        if (ip.startsWith("[") && ip.endsWith("]") && ip.length() > 2) {
            ip = ip.substring(1, ip.length() - 1);
        }
        return ip;
    }

    private static Set<String> getAllLocalIps() {
        Set<String> ips = new HashSet<>();
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            if (ifaces == null) {
                return ips;
            }
            while (ifaces.hasMoreElements()) {
                NetworkInterface ni = ifaces.nextElement();
                Enumeration<InetAddress> addrs = ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    if (addr.getHostAddress() != null) {
                        ips.add(normalizeIp(addr.getHostAddress()));
                    }
                }
            }
        } catch (SocketException ignored) {
        }
        return ips;
    }

    /**
     * Returns the machine's hostname with a sensible fallback.
     */
    public static String getHostname() {
        try {
            String host = InetAddress.getLocalHost().getHostName();
            if (host != null && !host.trim().isEmpty()) {
                return host.trim();
            }
        } catch (Exception ignored) {
        }
        String envHost = System.getenv("COMPUTERNAME");
        if (envHost != null && !envHost.trim().isEmpty()) {
            return envHost.trim();
        }
        return "My-PC";
    }
}
