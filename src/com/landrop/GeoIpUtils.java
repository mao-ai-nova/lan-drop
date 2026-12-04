package com.landrop;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

/**
 * Detects the user's public IP and country/region via zero-dependency HTTP geolocation APIs
 * with multi-provider fallback, caching, and non-blocking background warm-up.
 */
public final class GeoIpUtils {

    private static final long CACHE_TTL_MS = 15L * 60L * 1000L;
    private static final int CONNECT_TIMEOUT_MS = 2000;
    private static final int READ_TIMEOUT_MS = 2500;

    private static final Set<String> CHINESE_REGION_CODES = new HashSet<>(Arrays.asList(
        "CN", "HK", "MO", "TW"
    ));

    private static final Object LOCK = new Object();
    private static volatile GeoResult cachedResult = GeoResult.undetected();
    private static CountDownLatch inFlightLatch = null;

    private GeoIpUtils() {
    }

    public static final class GeoResult {
        public final String ip;
        public final String countryCode;
        public final String country;
        public final String language;
        public final String provider;
        public final boolean detected;
        public final long checkedAt;

        public GeoResult(String ip, String countryCode, String country, String language,
                         String provider, boolean detected, long checkedAt) {
            this.ip = ip != null ? ip : "";
            this.countryCode = countryCode != null ? countryCode : "";
            this.country = country != null ? country : "";
            this.language = language != null ? language : "";
            this.provider = provider != null ? provider : "";
            this.detected = detected;
            this.checkedAt = checkedAt;
        }

        public static GeoResult undetected() {
            return new GeoResult("", "", "", "", "", false, 0L);
        }

        public Map<String, Object> toMap() {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("ip", ip);
            m.put("countryCode", countryCode);
            m.put("country", country);
            m.put("language", language);
            m.put("provider", provider);
            m.put("detected", detected);
            m.put("checkedAt", checkedAt);
            return m;
        }
    }

    /**
     * Maps ISO 3166-1 alpha-2 country code to UI language ("zh" or "en").
     */
    public static String mapCountryCodeToLanguage(String countryCode) {
        if (countryCode == null) {
            return "";
        }
        String code = countryCode.trim().toUpperCase(Locale.ROOT);
        if (code.isEmpty()) {
            return "";
        }
        if (CHINESE_REGION_CODES.contains(code)) {
            return "zh";
        }
        return "en";
    }

    /**
     * Starts an asynchronous background probe if needed and invokes callback once resolved.
     */
    public static void warmUpAsync(final Consumer<GeoResult> onResolved) {
        triggerProbe(false, onResolved);
    }

    /**
     * Returns cached GeoIP result or waits up to maxWaitMs for an active/fresh probe.
     */
    public static GeoResult getGeo(boolean forceRefresh, long maxWaitMs) {
        GeoResult current = cachedResult;
        long now = System.currentTimeMillis();
        if (!forceRefresh && current.detected && (now - current.checkedAt) < CACHE_TTL_MS) {
            return current;
        }

        CountDownLatch latch = triggerProbe(forceRefresh, null);
        if (latch != null && maxWaitMs > 0) {
            try {
                latch.await(maxWaitMs, TimeUnit.MILLISECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
        return cachedResult;
    }

    private static CountDownLatch triggerProbe(boolean forceRefresh, final Consumer<GeoResult> onResolved) {
        final CountDownLatch latch;
        synchronized (LOCK) {
            long now = System.currentTimeMillis();
            if (!forceRefresh && cachedResult.detected && (now - cachedResult.checkedAt) < CACHE_TTL_MS) {
                if (onResolved != null) {
                    onResolved.accept(cachedResult);
                }
                return null;
            }
            if (inFlightLatch != null && !forceRefresh) {
                return inFlightLatch;
            }
            latch = new CountDownLatch(1);
            inFlightLatch = latch;
        }

        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                GeoResult resolved = null;
                try {
                    resolved = probeAllProviders();
                    if (resolved != null && resolved.detected) {
                        cachedResult = resolved;
                    } else if (!cachedResult.detected) {
                        cachedResult = new GeoResult("", "", "", "", "", false, System.currentTimeMillis());
                    }
                } finally {
                    synchronized (LOCK) {
                        if (inFlightLatch == latch) {
                            inFlightLatch = null;
                        }
                    }
                    latch.countDown();
                    if (onResolved != null && resolved != null && resolved.detected) {
                        try {
                            onResolved.accept(resolved);
                        } catch (Exception ignored) {
                        }
                    }
                }
            }
        }, "landrop-geoip");
        t.setDaemon(true);
        t.start();
        return latch;
    }

    private static GeoResult probeAllProviders() {
        GeoResult r = queryProvider("ip-api", "http://ip-api.com/json/?fields=status,countryCode,country,query");
        if (r != null) {
            return r;
        }
        r = queryProvider("ipwho", "http://ipwho.is/");
        if (r != null) {
            return r;
        }
        r = queryProvider("country.is", "https://api.country.is/");
        return r;
    }

    private static GeoResult queryProvider(String provider, String urlStr) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestProperty("User-Agent", "LANDrop/1.0");
            conn.setRequestProperty("Accept", "application/json");

            int status = conn.getResponseCode();
            if (status < 200 || status >= 300) {
                return null;
            }
            String body = readUtf8(conn.getInputStream());
            return parseProviderResponse(provider, body);
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    /**
     * Parses raw JSON from a supported geolocation provider into a GeoResult.
     */
    public static GeoResult parseProviderResponse(String provider, String json) {
        if (json == null || json.trim().isEmpty()) {
            return null;
        }
        try {
            Map<String, Object> m = JsonUtils.parseObject(json);
            String ip = "";
            String countryCode = "";
            String country = "";

            if ("ip-api".equals(provider)) {
                Object status = m.get("status");
                if (!"success".equals(status)) {
                    return null;
                }
                ip = asString(m.get("query"));
                countryCode = asString(m.get("countryCode"));
                country = asString(m.get("country"));
            } else if ("ipwho".equals(provider)) {
                Object success = m.get("success");
                if (!Boolean.TRUE.equals(success)) {
                    return null;
                }
                ip = asString(m.get("ip"));
                countryCode = asString(m.get("country_code"));
                country = asString(m.get("country"));
            } else if ("country.is".equals(provider)) {
                ip = asString(m.get("ip"));
                countryCode = asString(m.get("country"));
                country = countryCode;
            } else {
                return null;
            }

            countryCode = countryCode.trim().toUpperCase(Locale.ROOT);
            if (countryCode.isEmpty()) {
                return null;
            }
            String lang = mapCountryCodeToLanguage(countryCode);
            return new GeoResult(ip.trim(), countryCode, country.trim(), lang,
                provider, true, System.currentTimeMillis());
        } catch (Exception e) {
            return null;
        }
    }

    private static String asString(Object val) {
        return val instanceof String ? (String) val : "";
    }

    private static String readUtf8(InputStream in) throws IOException {
        if (in == null) {
            return "";
        }
        try (InputStream stream = in;
             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[2048];
            int n;
            while ((n = stream.read(buf)) != -1) {
                baos.write(buf, 0, n);
                if (baos.size() > 64 * 1024) {
                    break;
                }
            }
            return new String(baos.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
