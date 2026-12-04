package com.landrop;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * Automated unit and end-to-end HTTP/SSE integration tests for LAN Drop.
 */
public class SelfTest {

    public static void main(String[] args) throws Exception {
        System.out.println("Running LAN Drop SelfTest...");
        testJsonUtils();
        testQrCodeGenerator();
        testNetworkUtils();
        testGeoIpUtils();
        testFileNameSanitization();
        testEndToEndHttpAndSse();
        System.out.println("ALL TESTS PASSED!");
    }

    private static void assertTrue(boolean cond, String msg) {
        if (!cond) {
            throw new AssertionError("Assertion failed: " + msg);
        }
    }

    private static void assertEquals(Object expected, Object actual, String msg) {
        if (expected == null ? actual != null : !expected.equals(actual)) {
            throw new AssertionError(msg + " | expected=" + expected + ", actual=" + actual);
        }
    }

    private static void testJsonUtils() {
        String raw = "{\"a\":123,\"b\":\"中文\\\"换行\\n测试\",\"c\":[true,false,null,3.5]}";
        Map<String, Object> parsed = JsonUtils.parseObject(raw);
        assertEquals(123L, parsed.get("a"), "JSON integer");
        assertEquals("中文\"换行\n测试", parsed.get("b"), "JSON escaped string");
        @SuppressWarnings("unchecked")
        List<Object> arr = (List<Object>) parsed.get("c");
        assertEquals(4, arr.size(), "JSON array size");
        assertEquals(Boolean.TRUE, arr.get(0), "JSON true");
        assertEquals(Boolean.FALSE, arr.get(1), "JSON false");
        assertEquals(null, arr.get(2), "JSON null");

        String roundTrip = JsonUtils.toJson(parsed);
        Map<String, Object> reparsed = JsonUtils.parseObject(roundTrip);
        assertEquals("中文\"换行\n测试", reparsed.get("b"), "JSON round-trip");
        System.out.println("[PASS] JsonUtils");
    }

    private static void testQrCodeGenerator() {
        // 1. Verify Reed-Solomon syndrome over GF(256)
        byte[] sampleData = new byte[] { 0x40, 0x1A, 0x68, 0x74, 0x74, 0x70, (byte) 0xEC, 0x11 };
        int ecCount = 16;
        int[] gen = QrCodeGenerator.buildGeneratorPoly(ecCount);
        byte[] ec = QrCodeGenerator.computeReedSolomon(sampleData, gen, ecCount);
        byte[] codeword = new byte[sampleData.length + ecCount];
        System.arraycopy(sampleData, 0, codeword, 0, sampleData.length);
        System.arraycopy(ec, 0, codeword, sampleData.length, ecCount);

        // Evaluate codeword(alpha^k) == 0 for k = 0..ecCount-1
        int alpha = 1;
        for (int k = 0; k < ecCount; k++) {
            int eval = 0;
            for (byte b : codeword) {
                eval = QrCodeGenerator.gfMul(eval, alpha) ^ (b & 0xFF);
            }
            assertEquals(0, eval, "RS syndrome at alpha^" + k);
            alpha = QrCodeGenerator.gfMul(alpha, 2);
        }

        // 2. Verify Version 1-6 sizes, finder patterns, timing patterns, dark module, format BCH(15,5)
        int[] lengths = { 10, 26, 42, 62, 84, 100 };
        int[] expectedVersions = { 1, 2, 3, 4, 5, 6 };

        for (int i = 0; i < lengths.length; i++) {
            StringBuilder sb = new StringBuilder();
            for (int j = 0; j < lengths[i]; j++) {
                sb.append('a');
            }
            verifyQrMatrix(sb.toString(), expectedVersions[i]);
        }

        String lanUrl = "http://192.168.71.205:8899";
        boolean[][] m = verifyQrMatrix(lanUrl, 2);
        int expectedSvgSize = m.length + 8;
        String svg = QrCodeGenerator.toSvg(lanUrl);
        assertTrue(svg.contains("viewBox=\"0 0 " + expectedSvgSize + " " + expectedSvgSize + "\""),
            "SVG viewBox with 4-module quiet zone");
        assertTrue(svg.contains("<path fill=\"#0f172a\""), "SVG contains dark path");
        System.out.println("[PASS] QrCodeGenerator (V1-V6, RS syndrome, BCH format, SVG)");
    }

    private static boolean[][] verifyQrMatrix(String text, int expectedVersion) {
        boolean[][] m = QrCodeGenerator.encode(text);
        int size = 17 + 4 * expectedVersion;
        assertEquals(size, m.length, "QR matrix size for V" + expectedVersion);

        // Check 3 finder patterns
        verifyFinder(m, 0, 0);
        verifyFinder(m, 0, size - 7);
        verifyFinder(m, size - 7, 0);

        // Check timing patterns
        for (int i = 8; i < size - 8; i++) {
            boolean expected = (i % 2 == 0);
            assertEquals(expected, m[6][i], "Timing row 6 col " + i);
            assertEquals(expected, m[i][6], "Timing col 6 row " + i);
        }

        // Fixed dark module
        assertTrue(m[size - 8][8], "Fixed dark module");

        // Read back format info from both locations
        int fmt1 = 0;
        for (int i = 0; i <= 5; i++) fmt1 = (fmt1 << 1) | (m[8][i] ? 1 : 0);
        fmt1 = (fmt1 << 1) | (m[8][7] ? 1 : 0);
        fmt1 = (fmt1 << 1) | (m[8][8] ? 1 : 0);
        fmt1 = (fmt1 << 1) | (m[7][8] ? 1 : 0);
        for (int i = 5; i >= 0; i--) fmt1 = (fmt1 << 1) | (m[i][8] ? 1 : 0);

        int fmt2 = 0;
        for (int i = 0; i < 7; i++) fmt2 = (fmt2 << 1) | (m[size - 1 - i][8] ? 1 : 0);
        for (int i = 0; i < 8; i++) fmt2 = (fmt2 << 1) | (m[8][size - 8 + i] ? 1 : 0);

        assertEquals(fmt1, fmt2, "Format info copy 1 == copy 2");

        int unmasked = fmt1 ^ 0x5412;
        int ecLevel = (unmasked >>> 13) & 0b11;
        assertEquals(0, ecLevel, "Format EC level M (00)");

        // Verify BCH(15,5) parity check
        int rem = unmasked;
        for (int bit = 14; bit >= 10; bit--) {
            if (((rem >>> bit) & 1) != 0) {
                rem ^= (0x537 << (bit - 10));
            }
        }
        assertEquals(0, rem, "Format info BCH(15,5) syndrome == 0");
        return m;
    }

    private static void verifyFinder(boolean[][] m, int top, int left) {
        for (int dr = 0; dr < 7; dr++) {
            for (int dc = 0; dc < 7; dc++) {
                int dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
                boolean expected = (dist != 2);
                assertEquals(expected, m[top + dr][left + dc], "Finder at (" + top + "," + left + ")");
            }
        }
    }

    private static void testNetworkUtils() {
        List<NetworkUtils.LanInterface> ifaces = NetworkUtils.listLanInterfaces();
        System.out.println("Detected LAN interfaces (" + ifaces.size() + "):");
        boolean hasWlan192 = false;
        for (NetworkUtils.LanInterface iface : ifaces) {
            System.out.println("  - " + iface.ip + " | " + iface.displayName
                + " | score=" + iface.score + " | rec=" + iface.recommended);
            if ("192.168.71.205".equals(iface.ip)) {
                hasWlan192 = true;
            }
        }
        assertTrue(!ifaces.isEmpty(), "At least one LAN interface detected");
        assertTrue(ifaces.get(0).recommended, "Top interface marked recommended");
        if (hasWlan192) {
            assertEquals("192.168.71.205", ifaces.get(0).ip, "Real WLAN IP ranked first over WSL/TUN");
        }
        assertTrue(NetworkUtils.isLocalClient("127.0.0.1"), "127.0.0.1 is local");
        assertTrue(NetworkUtils.isLocalClient("::1"), "::1 is local");
        assertTrue(!NetworkUtils.isLocalClient("203.0.113.55"), "External IP is not local");
        System.out.println("[PASS] NetworkUtils");
    }

    private static void testFileNameSanitization() throws IOException {
        assertEquals("evil.txt", LanDropServer.sanitizeFileName("../../evil.txt"), "Path traversal stripped");
        assertEquals("a_b_c_.png", LanDropServer.sanitizeFileName("C:\\dir\\a:b*c?.png"), "Illegal chars replaced");
        assertEquals("_CON.txt", LanDropServer.sanitizeFileName("CON.txt"), "Reserved Windows name guarded");
        assertEquals("测试照片_你好🎉.jpg", LanDropServer.sanitizeFileName("测试照片_你好🎉.jpg"), "UTF-8 & emoji preserved");

        Path tmp = Files.createTempDirectory("landrop-name-");
        try {
            Path p1 = LanDropServer.allocateUniqueFile(tmp, "photo.jpg");
            assertEquals("photo.jpg", p1.getFileName().toString(), "First unique name");
            Files.write(p1, new byte[] { 1 });

            Path p2 = LanDropServer.allocateUniqueFile(tmp, "photo.jpg");
            assertEquals("photo (1).jpg", p2.getFileName().toString(), "Second unique name");
            Files.write(p2, new byte[] { 2 });

            Path p3 = LanDropServer.allocateUniqueFile(tmp, "photo.jpg");
            assertEquals("photo (2).jpg", p3.getFileName().toString(), "Third unique name");
        } finally {
            deleteRecursively(tmp);
        }
        System.out.println("[PASS] Sanitization & Unique Collision");
    }

    private static void testGeoIpUtils() {
        assertEquals("zh", GeoIpUtils.mapCountryCodeToLanguage("CN"), "CN -> zh");
        assertEquals("zh", GeoIpUtils.mapCountryCodeToLanguage("hk"), "hk -> zh");
        assertEquals("zh", GeoIpUtils.mapCountryCodeToLanguage("MO"), "MO -> zh");
        assertEquals("zh", GeoIpUtils.mapCountryCodeToLanguage("TW"), "TW -> zh");
        assertEquals("en", GeoIpUtils.mapCountryCodeToLanguage("US"), "US -> en");
        assertEquals("en", GeoIpUtils.mapCountryCodeToLanguage("JP"), "JP -> en");
        assertEquals("en", GeoIpUtils.mapCountryCodeToLanguage("GB"), "GB -> en");
        assertEquals("en", GeoIpUtils.mapCountryCodeToLanguage("SG"), "SG -> en");
        assertEquals("en", GeoIpUtils.mapCountryCodeToLanguage("DE"), "DE -> en");
        assertEquals("", GeoIpUtils.mapCountryCodeToLanguage(""), "Empty -> empty");
        assertEquals("", GeoIpUtils.mapCountryCodeToLanguage(null), "Null -> empty");

        GeoIpUtils.GeoResult r1 = GeoIpUtils.parseProviderResponse("ip-api",
            "{\"status\":\"success\",\"country\":\"China\",\"countryCode\":\"CN\",\"query\":\"1.2.3.4\"}");
        assertTrue(r1 != null && r1.detected, "ip-api success parsed");
        assertEquals("CN", r1.countryCode, "ip-api countryCode");
        assertEquals("zh", r1.language, "ip-api zh");
        assertEquals("1.2.3.4", r1.ip, "ip-api ip");

        GeoIpUtils.GeoResult r1Fail = GeoIpUtils.parseProviderResponse("ip-api",
            "{\"status\":\"fail\",\"message\":\"private range\"}");
        assertEquals(null, r1Fail, "ip-api fail returns null");

        GeoIpUtils.GeoResult r2 = GeoIpUtils.parseProviderResponse("ipwho",
            "{\"ip\":\"13.197.44.40\",\"success\":true,\"country\":\"Japan\",\"country_code\":\"JP\"}");
        assertTrue(r2 != null && r2.detected, "ipwho success parsed");
        assertEquals("JP", r2.countryCode, "ipwho countryCode");
        assertEquals("en", r2.language, "ipwho en");

        GeoIpUtils.GeoResult r2Fail = GeoIpUtils.parseProviderResponse("ipwho", "{\"success\":false}");
        assertEquals(null, r2Fail, "ipwho fail returns null");

        GeoIpUtils.GeoResult r3 = GeoIpUtils.parseProviderResponse("country.is",
            "{\"ip\":\"8.8.8.8\",\"country\":\"US\"}");
        assertTrue(r3 != null && r3.detected, "country.is parsed");
        assertEquals("US", r3.countryCode, "country.is code");
        assertEquals("en", r3.language, "country.is en");

        System.out.println("[PASS] GeoIpUtils");
    }

    private static void testEndToEndHttpAndSse() throws Exception {
        Path tempBase = Files.createTempDirectory("landrop-e2e-");
        Path webDir = Paths.get("web").toAbsolutePath().normalize();
        Path saveDir = tempBase.resolve("received");

        LanDropServer server = new LanDropServer(tempBase, webDir, saveDir, 0);
        server.start(true);
        int port = server.getActualPort();
        String baseUrl = "http://127.0.0.1:" + port;

        final BlockingQueue<String> sseQueue = new LinkedBlockingQueue<>();
        final HttpURLConnection[] sseConnHolder = new HttpURLConnection[1];
        Thread sseThread = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    HttpURLConnection conn = (HttpURLConnection) new URL(baseUrl + "/api/events").openConnection();
                    sseConnHolder[0] = conn;
                    conn.setReadTimeout(10000);
                    try (BufferedReader br = new BufferedReader(
                        new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                        String line;
                        String currentEvent = "";
                        while ((line = br.readLine()) != null) {
                            if (line.startsWith("event:")) {
                                currentEvent = line.substring(6).trim();
                            } else if (line.startsWith("data:")) {
                                sseQueue.offer(currentEvent + "|" + line.substring(5).trim());
                            }
                        }
                    }
                } catch (Exception ignored) {
                }
            }
        });
        sseThread.setDaemon(true);
        sseThread.start();

        try {
            // Wait for SSE connected event
            String connectedEvt = waitForSseEvent(sseQueue, "connected", 3000);
            assertTrue(connectedEvt != null, "SSE connected event received");

            // Static assets
            HttpResult rootRes = httpGet(baseUrl + "/");
            assertEquals(200, rootRes.status, "GET /");
            String rootHtml = rootRes.bodyAsString();
            assertTrue(rootHtml.contains("局域网快传"), "HTML title present");
            assertTrue(rootHtml.contains("langSelect"), "Language selector present");
            assertTrue(rootHtml.contains("geoStatusRow"), "GeoIP status row present");

            assertEquals(200, httpGet(baseUrl + "/style.css").status, "GET /style.css");
            assertEquals(200, httpGet(baseUrl + "/app.js").status, "GET /app.js");

            // Info, GeoIP & QR
            HttpResult infoRes = httpGet(baseUrl + "/api/info");
            assertEquals(200, infoRes.status, "GET /api/info");
            Map<String, Object> info = JsonUtils.parseObject(infoRes.bodyAsString());
            assertEquals(Boolean.TRUE, info.get("isLocalPc"), "isLocalPc true");
            assertTrue(((String) info.get("recommendedUrl")).startsWith("http://"), "recommendedUrl present");
            assertTrue(info.get("geo") instanceof Map, "geo object present in /api/info");

            HttpResult geoRes = httpGet(baseUrl + "/api/geo");
            assertEquals(200, geoRes.status, "GET /api/geo");
            Map<String, Object> geoMap = JsonUtils.parseObject(geoRes.bodyAsString());
            assertTrue(geoMap.containsKey("detected"), "GET /api/geo contains detected flag");

            HttpResult qrRes = httpGet(baseUrl + "/api/qrcode?text=" + URLEncoder.encode("http://192.168.71.205:8899", "UTF-8"));
            assertEquals(200, qrRes.status, "GET /api/qrcode");
            assertTrue(qrRes.contentType.contains("image/svg+xml"), "QR Content-Type SVG");
            assertTrue(qrRes.bodyAsString().contains("<svg"), "QR SVG payload");

            // Upload binary file with Chinese name
            byte[] payload = new byte[4096];
            for (int i = 0; i < payload.length; i++) {
                payload[i] = (byte) (i & 0xFF);
            }
            String fileName = "测试照片_你好.jpg";
            String uploadUrl = baseUrl + "/api/upload?name=" + URLEncoder.encode(fileName, "UTF-8")
                + "&device=" + URLEncoder.encode("iPhone测试", "UTF-8") + "&id=test-up-1";
            HttpResult upRes1 = httpPostBytes(uploadUrl, payload);
            assertEquals(200, upRes1.status, "First upload 200");
            Map<String, Object> fileObj1 = JsonUtils.parseObject(upRes1.bodyAsString());
            String fileId1 = (String) fileObj1.get("id");
            assertEquals("测试照片_你好.jpg", fileObj1.get("storedName"), "First storedName");

            Path saved1 = saveDir.resolve("测试照片_你好.jpg");
            assertTrue(Files.isRegularFile(saved1), "Uploaded file exists on disk");
            assertTrue(Arrays.equals(payload, Files.readAllBytes(saved1)), "Uploaded file bytes identical");

            String addedEvt = waitForSseEvent(sseQueue, "file_added", 2000);
            assertTrue(addedEvt != null && addedEvt.contains(fileId1), "SSE file_added received within 2s");

            // Duplicate filename upload
            byte[] payload2 = "second-file-content".getBytes(StandardCharsets.UTF_8);
            HttpResult upRes2 = httpPostBytes(uploadUrl.replace("test-up-1", "test-up-2"), payload2);
            assertEquals(200, upRes2.status, "Second upload 200");
            Map<String, Object> fileObj2 = JsonUtils.parseObject(upRes2.bodyAsString());
            assertEquals("测试照片_你好 (1).jpg", fileObj2.get("storedName"), "Duplicate auto-numbered");
            assertTrue(Arrays.equals(payload, Files.readAllBytes(saved1)), "Original file intact");

            // Full download & HTTP Range 206
            HttpResult dlFull = httpGet(baseUrl + "/api/files/" + fileId1 + "/content?download=1");
            assertEquals(200, dlFull.status, "Full content download 200");
            assertTrue(Arrays.equals(payload, dlFull.body), "Downloaded bytes exact");

            HttpResult dlRange = httpGetRange(baseUrl + "/api/files/" + fileId1 + "/content", "bytes=0-9");
            assertEquals(206, dlRange.status, "Range download 206 Partial Content");
            assertEquals(10, dlRange.body.length, "Range byte length 10");
            for (int i = 0; i < 10; i++) {
                assertEquals((byte) i, dlRange.body[i], "Range byte " + i);
            }

            // Shared text + SSE
            String textPayload = "{\"text\":\"hello 局域网 https://example.com\",\"device\":\"iPhone\"}";
            HttpResult txtRes = httpPostJson(baseUrl + "/api/texts", textPayload);
            assertEquals(200, txtRes.status, "POST /api/texts");
            String textAddedEvt = waitForSseEvent(sseQueue, "text_added", 2000);
            assertTrue(textAddedEvt != null && textAddedEvt.contains("hello 局域网"), "SSE text_added received");

            // Delete file + SSE
            HttpResult delRes = httpDelete(baseUrl + "/api/files/" + fileId1);
            assertEquals(200, delRes.status, "DELETE /api/files/{id}");
            assertTrue(!Files.exists(saved1), "File deleted from disk");
            String delEvt = waitForSseEvent(sseQueue, "file_deleted", 2000);
            assertTrue(delEvt != null && delEvt.contains(fileId1), "SSE file_deleted received");

            System.out.println("[PASS] End-to-End HTTP + SSE Integration Test");
        } finally {
            if (sseConnHolder[0] != null) {
                sseConnHolder[0].disconnect();
            }
            server.stop();
            deleteRecursively(tempBase);
        }
    }

    private static String waitForSseEvent(BlockingQueue<String> queue, String eventName, long timeoutMs)
            throws InterruptedException {
        long deadline = System.currentTimeMillis() + timeoutMs;
        while (System.currentTimeMillis() < deadline) {
            long remain = Math.max(1L, deadline - System.currentTimeMillis());
            String item = queue.poll(remain, TimeUnit.MILLISECONDS);
            if (item == null) {
                return null;
            }
            if (item.startsWith(eventName + "|")) {
                return item.substring(eventName.length() + 1);
            }
        }
        return null;
    }

    private static final class HttpResult {
        final int status;
        final String contentType;
        final byte[] body;

        HttpResult(int status, String contentType, byte[] body) {
            this.status = status;
            this.contentType = contentType != null ? contentType : "";
            this.body = body;
        }

        String bodyAsString() {
            return new String(body, StandardCharsets.UTF_8);
        }
    }

    private static HttpResult httpGet(String url) throws IOException {
        return httpGetRange(url, null);
    }

    private static HttpResult httpGetRange(String url, String rangeHeader) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setRequestMethod("GET");
        if (rangeHeader != null) {
            conn.setRequestProperty("Range", rangeHeader);
        }
        return readResponse(conn);
    }

    private static HttpResult httpPostBytes(String url, byte[] data) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setRequestMethod("POST");
        conn.setDoOutput(true);
        conn.setFixedLengthStreamingMode(data.length);
        conn.setRequestProperty("Content-Type", "application/octet-stream");
        try (OutputStream os = conn.getOutputStream()) {
            os.write(data);
        }
        return readResponse(conn);
    }

    private static HttpResult httpPostJson(String url, String json) throws IOException {
        byte[] data = json.getBytes(StandardCharsets.UTF_8);
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setRequestMethod("POST");
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
        try (OutputStream os = conn.getOutputStream()) {
            os.write(data);
        }
        return readResponse(conn);
    }

    private static HttpResult httpDelete(String url) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setRequestMethod("DELETE");
        return readResponse(conn);
    }

    private static HttpResult readResponse(HttpURLConnection conn) throws IOException {
        int status = conn.getResponseCode();
        InputStream is = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        if (is != null) {
            try (InputStream in = is) {
                byte[] buf = new byte[4096];
                int n;
                while ((n = in.read(buf)) != -1) {
                    baos.write(buf, 0, n);
                }
            }
        }
        String ct = conn.getContentType();
        conn.disconnect();
        return new HttpResult(status, ct, baos.toByteArray());
    }

    private static void deleteRecursively(Path root) throws IOException {
        if (!Files.exists(root)) {
            return;
        }
        Files.walkFileTree(root, new SimpleFileVisitor<Path>() {
            @Override
            public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) throws IOException {
                Files.deleteIfExists(file);
                return FileVisitResult.CONTINUE;
            }

            @Override
            public FileVisitResult postVisitDirectory(Path dir, IOException exc) throws IOException {
                Files.deleteIfExists(dir);
                return FileVisitResult.CONTINUE;
            }
        });
    }
}
