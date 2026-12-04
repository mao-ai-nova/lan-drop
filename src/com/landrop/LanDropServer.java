package com.landrop;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;

import java.awt.Desktop;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * LAN Drop HTTP & SSE Server.
 * Provides unified responsive UI serving, streaming uploads, HTTP Range downloads,
 * real-time SSE synchronization, shared text snippets, and PC-local folder controls.
 */
public class LanDropServer {

    private static final int DEFAULT_PORT = 8899;
    private static final int MAX_PORT_TRY = 8910;
    private static final int MAX_TEXT_ITEMS = 50;
    private static final int UPLOAD_BUFFER_SIZE = 64 * 1024;

    private static final Set<String> RESERVED_WIN_NAMES = new HashSet<>(Arrays.asList(
        "CON", "PRN", "AUX", "NUL",
        "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
        "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9"
    ));

    private static final Map<String, String> MIME_TYPES = createMimeMap();

    private final Path baseDir;
    private final Path webDir;
    private final Path configFile;
    private final Path stateFile;

    private final Object stateLock = new Object();
    private final List<FileEntry> files = new ArrayList<>();
    private final List<TextEntry> texts = new ArrayList<>();
    private final Map<String, UploadProgress> activeUploads = new ConcurrentHashMap<>();
    private final CopyOnWriteArrayList<SseClient> sseClients = new CopyOnWriteArrayList<>();

    private volatile Path saveDir;
    private volatile int configuredPort = DEFAULT_PORT;
    private volatile int actualPort = DEFAULT_PORT;
    private volatile boolean autoDownloadOnPc = false;
    private volatile boolean soundEnabled = true;

    private HttpServer server;
    private ExecutorService httpExecutor;
    private ScheduledExecutorService heartbeatExecutor;

    public LanDropServer(Path baseDir, Path webDir, Path initialSaveDir, int port) throws IOException {
        this.baseDir = baseDir.toAbsolutePath().normalize();
        this.webDir = webDir.toAbsolutePath().normalize();
        this.configFile = this.baseDir.resolve("config.json");
        this.stateFile = this.baseDir.resolve(".landrop-state.json");
        this.configuredPort = port;

        loadConfig(initialSaveDir);
        Files.createDirectories(this.saveDir);
        loadState();
        reconcileSaveDir();
    }

    public static void main(String[] args) {
        int port = DEFAULT_PORT;
        boolean explicitPort = false;
        Path baseDir = Paths.get("").toAbsolutePath().normalize();
        Path webDir = baseDir.resolve("web");
        Path customSaveDir = null;
        boolean openBrowser = false;

        for (int i = 0; i < args.length; i++) {
            String arg = args[i];
            if ("--port".equals(arg) && i + 1 < args.length) {
                port = Integer.parseInt(args[++i]);
                explicitPort = true;
            } else if ("--dir".equals(arg) && i + 1 < args.length) {
                customSaveDir = Paths.get(args[++i]);
            } else if ("--web".equals(arg) && i + 1 < args.length) {
                webDir = Paths.get(args[++i]);
            } else if ("--open-browser".equals(arg)) {
                openBrowser = true;
            }
        }

        try {
            LanDropServer app = new LanDropServer(baseDir, webDir, customSaveDir, port);
            app.start(explicitPort);

            List<NetworkUtils.LanInterface> ifaces = NetworkUtils.listLanInterfaces();
            String lanUrl = ifaces.isEmpty()
                ? "http://127.0.0.1:" + app.getActualPort()
                : "http://" + ifaces.get(0).ip + ":" + app.getActualPort();
            String localUrl = "http://127.0.0.1:" + app.getActualPort();

            System.out.println("====================================================");
            System.out.println("  局域网文件快传服务已启动 (LAN Drop)");
            System.out.println("----------------------------------------------------");
            System.out.println("  电脑端访问: " + localUrl);
            System.out.println("  手机端访问: " + lanUrl);
            System.out.println("  文件接收目录: " + app.getSaveDir().toString());
            System.out.println("----------------------------------------------------");
            System.out.println("  提示: 保持本窗口运行，按 Ctrl+C 可停止服务");
            System.out.println("====================================================");

            if (openBrowser) {
                openUrlInBrowser(localUrl);
            }

            Runtime.getRuntime().addShutdownHook(new Thread(new Runnable() {
                @Override
                public void run() {
                    app.stop();
                }
            }));
        } catch (Exception e) {
            System.err.println("启动失败: " + e.getMessage());
            e.printStackTrace();
            System.exit(1);
        }
    }

    public void start(boolean strictPort) throws IOException {
        if (strictPort) {
            this.server = HttpServer.create(new InetSocketAddress("0.0.0.0", configuredPort), 128);
            this.actualPort = server.getAddress().getPort();
        } else {
            IOException lastEx = null;
            int startPort = configuredPort > 0 ? configuredPort : DEFAULT_PORT;
            int endPort = Math.max(startPort, MAX_PORT_TRY);
            for (int p = startPort; p <= endPort; p++) {
                try {
                    this.server = HttpServer.create(new InetSocketAddress("0.0.0.0", p), 128);
                    this.actualPort = server.getAddress().getPort();
                    break;
                } catch (IOException ex) {
                    lastEx = ex;
                }
            }
            if (this.server == null) {
                throw lastEx != null ? lastEx : new IOException("No available port");
            }
        }

        httpExecutor = Executors.newCachedThreadPool();
        server.setExecutor(httpExecutor);
        server.createContext("/", new RootRouter());
        server.start();

        System.setProperty("java.net.useSystemProxies", "true");
        GeoIpUtils.warmUpAsync(new java.util.function.Consumer<GeoIpUtils.GeoResult>() {
            @Override
            public void accept(GeoIpUtils.GeoResult geo) {
                if (geo != null && geo.detected) {
                    broadcastEvent("geo_updated", geo.toMap());
                }
            }
        });

        heartbeatExecutor = Executors.newSingleThreadScheduledExecutor();
        heartbeatExecutor.scheduleAtFixedRate(new Runnable() {
            @Override
            public void run() {
                sendHeartbeats();
            }
        }, 15, 15, TimeUnit.SECONDS);
    }

    public void stop() {
        if (heartbeatExecutor != null) {
            heartbeatExecutor.shutdownNow();
        }
        for (SseClient client : sseClients) {
            client.closeQuietly();
        }
        sseClients.clear();
        if (server != null) {
            server.stop(0);
        }
        if (httpExecutor != null) {
            httpExecutor.shutdownNow();
        }
    }

    public int getActualPort() {
        return actualPort;
    }

    public Path getSaveDir() {
        return saveDir;
    }

    private static void openUrlInBrowser(String url) {
        try {
            if (Desktop.isDesktopSupported() && Desktop.getDesktop().isSupported(Desktop.Action.BROWSE)) {
                Desktop.getDesktop().browse(URI.create(url));
                return;
            }
        } catch (Exception ignored) {
        }
        try {
            new ProcessBuilder("cmd", "/c", "start", "", url).start();
        } catch (IOException ignored) {
        }
    }

    // =========================================================================
    // Configuration & State Persistence
    // =========================================================================

    private void loadConfig(Path cliSaveDir) {
        Path defaultDir = baseDir.resolve("received_files").toAbsolutePath().normalize();
        this.saveDir = defaultDir;

        if (Files.isRegularFile(configFile)) {
            try {
                String raw = new String(Files.readAllBytes(configFile), StandardCharsets.UTF_8);
                Map<String, Object> cfg = JsonUtils.parseObject(raw);
                Object dirVal = cfg.get("saveDir");
                if (dirVal instanceof String && !((String) dirVal).trim().isEmpty()) {
                    Path p = Paths.get(((String) dirVal).trim());
                    if (!p.isAbsolute()) {
                        p = baseDir.resolve(p);
                    }
                    this.saveDir = p.toAbsolutePath().normalize();
                }
                Object autoDl = cfg.get("autoDownloadOnPc");
                if (autoDl instanceof Boolean) {
                    this.autoDownloadOnPc = (Boolean) autoDl;
                }
                Object sound = cfg.get("soundEnabled");
                if (sound instanceof Boolean) {
                    this.soundEnabled = (Boolean) sound;
                }
                Object portVal = cfg.get("port");
                if (portVal instanceof Number && this.configuredPort == DEFAULT_PORT) {
                    int p = ((Number) portVal).intValue();
                    if (p > 0 && p <= 65535) {
                        this.configuredPort = p;
                    }
                }
            } catch (Exception ignored) {
            }
        }

        if (cliSaveDir != null) {
            Path p = cliSaveDir.isAbsolute() ? cliSaveDir : baseDir.resolve(cliSaveDir);
            this.saveDir = p.toAbsolutePath().normalize();
        }
        saveConfig();
    }

    private void saveConfig() {
        synchronized (stateLock) {
            Map<String, Object> cfg = new LinkedHashMap<>();
            cfg.put("saveDir", saveDir.toString());
            cfg.put("port", configuredPort);
            cfg.put("autoDownloadOnPc", autoDownloadOnPc);
            cfg.put("soundEnabled", soundEnabled);
            try {
                Files.write(configFile, JsonUtils.toPrettyJson(cfg).getBytes(StandardCharsets.UTF_8));
            } catch (IOException ignored) {
            }
        }
    }

    @SuppressWarnings("unchecked")
    private void loadState() {
        synchronized (stateLock) {
            files.clear();
            texts.clear();
            if (!Files.isRegularFile(stateFile)) {
                return;
            }
            try {
                String raw = new String(Files.readAllBytes(stateFile), StandardCharsets.UTF_8);
                Map<String, Object> root = JsonUtils.parseObject(raw);
                Object fileList = root.get("files");
                if (fileList instanceof List<?>) {
                    for (Object item : (List<?>) fileList) {
                        if (item instanceof Map<?, ?>) {
                            FileEntry entry = FileEntry.fromMap((Map<String, Object>) item);
                            if (entry != null) {
                                files.add(entry);
                            }
                        }
                    }
                }
                Object textList = root.get("texts");
                if (textList instanceof List<?>) {
                    for (Object item : (List<?>) textList) {
                        if (item instanceof Map<?, ?>) {
                            TextEntry entry = TextEntry.fromMap((Map<String, Object>) item);
                            if (entry != null) {
                                texts.add(entry);
                            }
                        }
                    }
                }
            } catch (Exception ignored) {
            }
        }
    }

    private void saveState() {
        synchronized (stateLock) {
            Map<String, Object> root = new LinkedHashMap<>();
            List<Map<String, Object>> fList = new ArrayList<>(files.size());
            for (FileEntry f : files) {
                fList.add(f.toMap());
            }
            List<Map<String, Object>> tList = new ArrayList<>(texts.size());
            for (TextEntry t : texts) {
                tList.add(t.toMap());
            }
            root.put("files", fList);
            root.put("texts", tList);
            try {
                Files.write(stateFile, JsonUtils.toPrettyJson(root).getBytes(StandardCharsets.UTF_8));
            } catch (IOException ignored) {
            }
        }
    }

    /**
     * Reconciles in-memory metadata with actual files on disk inside saveDir.
     */
    public void reconcileSaveDir() {
        synchronized (stateLock) {
            try {
                Files.createDirectories(saveDir);
            } catch (IOException ignored) {
                return;
            }

            Map<String, Path> diskFiles = new HashMap<>();
            try (DirectoryStream<Path> stream = Files.newDirectoryStream(saveDir)) {
                for (Path p : stream) {
                    if (!Files.isRegularFile(p)) {
                        continue;
                    }
                    String name = p.getFileName().toString();
                    if (name.startsWith(".landrop-") || name.endsWith(".part")) {
                        continue;
                    }
                    diskFiles.put(name, p);
                }
            } catch (IOException ignored) {
                return;
            }

            boolean changed = false;
            Set<String> knownStoredNames = new HashSet<>();
            Iterator<FileEntry> it = files.iterator();
            while (it.hasNext()) {
                FileEntry entry = it.next();
                Path onDisk = diskFiles.get(entry.storedName);
                if (onDisk == null) {
                    it.remove();
                    changed = true;
                } else {
                    try {
                        long actualSize = Files.size(onDisk);
                        if (actualSize != entry.size) {
                            entry.size = actualSize;
                            changed = true;
                        }
                    } catch (IOException ignored) {
                    }
                    knownStoredNames.add(entry.storedName);
                }
            }

            // Discover files manually placed in saveDir via Windows Explorer
            for (Map.Entry<String, Path> disk : diskFiles.entrySet()) {
                String storedName = disk.getKey();
                if (!knownStoredNames.contains(storedName)) {
                    Path path = disk.getValue();
                    try {
                        long size = Files.size(path);
                        long mtime = Files.getLastModifiedTime(path).toMillis();
                        FileEntry discovered = new FileEntry(
                            UUID.randomUUID().toString(),
                            storedName,
                            storedName,
                            size,
                            guessMimeType(storedName),
                            "电脑本地目录",
                            "127.0.0.1",
                            mtime,
                            false,
                            "pc_folder"
                        );
                        files.add(discovered);
                        changed = true;
                    } catch (IOException ignored) {
                    }
                }
            }

            Collections.sort(files, new Comparator<FileEntry>() {
                @Override
                public int compare(FileEntry a, FileEntry b) {
                    return Long.compare(b.uploadedAt, a.uploadedAt);
                }
            });

            if (changed) {
                saveState();
            }
        }
    }

    // =========================================================================
    // Filename Sanitization & Collision Prevention
    // =========================================================================

    public static String sanitizeFileName(String raw) {
        if (raw == null) {
            return "unnamed_file";
        }
        String name = raw.trim();
        int slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
        if (slash >= 0) {
            name = name.substring(slash + 1);
        }

        StringBuilder sb = new StringBuilder(name.length());
        for (int i = 0; i < name.length(); i++) {
            char c = name.charAt(i);
            if (c < 0x20 || c == '<' || c == '>' || c == ':' || c == '"'
                || c == '/' || c == '\\' || c == '|' || c == '?' || c == '*') {
                sb.append('_');
            } else {
                sb.append(c);
            }
        }
        name = sb.toString().trim();

        // Strip trailing dots and spaces (Windows restriction)
        while (!name.isEmpty()) {
            char last = name.charAt(name.length() - 1);
            if (last == '.' || last == ' ') {
                name = name.substring(0, name.length() - 1);
            } else {
                break;
            }
        }

        if (name.isEmpty() || ".".equals(name) || "..".equals(name)) {
            return "unnamed_file";
        }

        int dot = name.indexOf('.');
        String stem = (dot > 0 ? name.substring(0, dot) : name).toUpperCase(Locale.ROOT);
        if (RESERVED_WIN_NAMES.contains(stem)) {
            name = "_" + name;
        }
        return name;
    }

    public static Path allocateUniqueFile(Path dir, String rawName) throws IOException {
        Files.createDirectories(dir);
        String safeName = sanitizeFileName(rawName);
        int dotIdx = safeName.lastIndexOf('.');
        String base = dotIdx > 0 ? safeName.substring(0, dotIdx) : safeName;
        String ext = dotIdx > 0 ? safeName.substring(dotIdx) : "";

        Path candidate = dir.resolve(safeName);
        int counter = 1;
        while (Files.exists(candidate)) {
            candidate = dir.resolve(base + " (" + counter + ")" + ext);
            counter++;
        }
        return candidate;
    }

    // =========================================================================
    // HTTP Routing
    // =========================================================================

    private final class RootRouter implements HttpHandler {
        @Override
        public void handle(HttpExchange exchange) throws IOException {
            String path = exchange.getRequestURI().getPath();
            String method = exchange.getRequestMethod().toUpperCase(Locale.ROOT);

            try {
                if ("GET".equals(method) && ("/".equals(path) || "/index.html".equals(path))) {
                    serveStatic(exchange, "index.html", "text/html; charset=UTF-8");
                } else if ("GET".equals(method) && "/style.css".equals(path)) {
                    serveStatic(exchange, "style.css", "text/css; charset=UTF-8");
                } else if ("GET".equals(method) && "/app.js".equals(path)) {
                    serveStatic(exchange, "app.js", "application/javascript; charset=UTF-8");
                } else if ("GET".equals(method) && "/api/info".equals(path)) {
                    handleInfo(exchange);
                } else if ("GET".equals(method) && "/api/geo".equals(path)) {
                    handleGeo(exchange);
                } else if ("GET".equals(method) && "/api/qrcode".equals(path)) {
                    handleQrCode(exchange);
                } else if ("GET".equals(method) && "/api/events".equals(path)) {
                    handleSse(exchange);
                } else if ("POST".equals(method) && "/api/upload".equals(path)) {
                    handleUpload(exchange);
                } else if ("GET".equals(method) && "/api/files".equals(path)) {
                    handleListFiles(exchange);
                } else if ("POST".equals(method) && "/api/files/mark-read".equals(path)) {
                    handleMarkRead(exchange);
                } else if (("GET".equals(method) || "HEAD".equals(method))
                    && path.startsWith("/api/files/") && path.endsWith("/content")) {
                    String id = path.substring("/api/files/".length(), path.length() - "/content".length());
                    handleFileContent(exchange, id, "HEAD".equals(method));
                } else if ("DELETE".equals(method) && path.startsWith("/api/files/")) {
                    String id = path.substring("/api/files/".length());
                    handleDeleteFile(exchange, id);
                } else if ("POST".equals(method) && "/api/texts".equals(path)) {
                    handleAddText(exchange);
                } else if ("DELETE".equals(method) && path.startsWith("/api/texts/")) {
                    String id = path.substring("/api/texts/".length());
                    handleDeleteText(exchange, id);
                } else if ("POST".equals(method) && "/api/open-folder".equals(path)) {
                    handleOpenFolder(exchange);
                } else if ("POST".equals(method) && "/api/reveal-file".equals(path)) {
                    handleRevealFile(exchange);
                } else if ("POST".equals(method) && "/api/pick-folder".equals(path)) {
                    handlePickFolder(exchange);
                } else if ("POST".equals(method) && "/api/settings".equals(path)) {
                    handleUpdateSettings(exchange);
                } else {
                    sendJsonError(exchange, 404, "Not found: " + path);
                }
            } catch (Exception e) {
                e.printStackTrace();
                try {
                    sendJsonError(exchange, 500, "Internal error: " + e.getMessage());
                } catch (IOException ignored) {
                }
            }
        }
    }

    private void serveStatic(HttpExchange exchange, String fileName, String contentType) throws IOException {
        Path file = webDir.resolve(fileName).normalize();
        if (!file.startsWith(webDir) || !Files.isRegularFile(file)) {
            sendJsonError(exchange, 404, "Missing asset: " + fileName);
            return;
        }
        byte[] bytes = Files.readAllBytes(file);
        Headers h = exchange.getResponseHeaders();
        h.set("Content-Type", contentType);
        h.set("Cache-Control", "no-cache, no-store, must-revalidate");
        exchange.sendResponseHeaders(200, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private void handleInfo(HttpExchange exchange) throws IOException {
        List<NetworkUtils.LanInterface> ifaces = NetworkUtils.listLanInterfaces();
        String recommendedIp = ifaces.isEmpty() ? "127.0.0.1" : ifaces.get(0).ip;
        String recommendedUrl = "http://" + recommendedIp + ":" + actualPort;

        List<Map<String, Object>> ifaceMaps = new ArrayList<>(ifaces.size());
        for (NetworkUtils.LanInterface iface : ifaces) {
            ifaceMaps.add(iface.toMap());
        }

        String remoteIp = getRemoteIp(exchange);
        String ua = exchange.getRequestHeaders().getFirst("User-Agent");

        Map<String, Object> info = new LinkedHashMap<>();
        info.put("hostname", NetworkUtils.getHostname());
        info.put("port", actualPort);
        info.put("recommendedIp", recommendedIp);
        info.put("recommendedUrl", recommendedUrl);
        info.put("interfaces", ifaceMaps);
        info.put("saveDir", saveDir.toString());
        info.put("isLocalPc", NetworkUtils.isLocalClient(remoteIp));
        info.put("onlineClients", sseClients.size());
        info.put("autoDownloadOnPc", autoDownloadOnPc);
        info.put("soundEnabled", soundEnabled);
        info.put("detectedDevice", detectDeviceLabel(ua));
        info.put("isWeChat", ua != null && ua.contains("MicroMessenger"));
        info.put("geo", GeoIpUtils.getGeo(false, 1200L).toMap());
        info.put("acceptLanguage", detectAcceptLanguage(exchange.getRequestHeaders().getFirst("Accept-Language")));

        sendJson(exchange, 200, info);
    }

    private void handleGeo(HttpExchange exchange) throws IOException {
        Map<String, String> query = parseQuery(exchange.getRequestURI().getRawQuery());
        boolean refresh = "1".equals(query.get("refresh")) || "true".equalsIgnoreCase(query.get("refresh"));
        GeoIpUtils.GeoResult geo = GeoIpUtils.getGeo(refresh, refresh ? 5000L : 1200L);
        if (refresh && geo.detected) {
            broadcastEvent("geo_updated", geo.toMap());
        }
        sendJson(exchange, 200, geo.toMap());
    }

    private static String detectAcceptLanguage(String header) {
        if (header == null || header.trim().isEmpty()) {
            return "";
        }
        String lower = header.toLowerCase(Locale.ROOT);
        if (lower.contains("zh")) {
            return "zh";
        }
        return "en";
    }

    private void handleQrCode(HttpExchange exchange) throws IOException {
        Map<String, String> query = parseQuery(exchange.getRequestURI().getRawQuery());
        String text = query.get("text");
        if (text == null || text.trim().isEmpty()) {
            List<NetworkUtils.LanInterface> ifaces = NetworkUtils.listLanInterfaces();
            String ip = ifaces.isEmpty() ? "127.0.0.1" : ifaces.get(0).ip;
            text = "http://" + ip + ":" + actualPort;
        }
        String svg = QrCodeGenerator.toSvg(text);
        byte[] bytes = svg.getBytes(StandardCharsets.UTF_8);
        Headers h = exchange.getResponseHeaders();
        h.set("Content-Type", "image/svg+xml; charset=UTF-8");
        h.set("Cache-Control", "no-cache");
        exchange.sendResponseHeaders(200, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    // =========================================================================
    // SSE Real-time Event Stream
    // =========================================================================

    private void handleSse(HttpExchange exchange) throws IOException {
        Headers h = exchange.getResponseHeaders();
        h.set("Content-Type", "text/event-stream; charset=UTF-8");
        h.set("Cache-Control", "no-cache");
        h.set("Connection", "keep-alive");
        h.set("X-Accel-Buffering", "no");
        exchange.sendResponseHeaders(200, 0);

        OutputStream os = exchange.getResponseBody();
        SseClient client = new SseClient(exchange, os);
        sseClients.add(client);

        Map<String, Object> welcome = new LinkedHashMap<>();
        welcome.put("onlineClients", sseClients.size());
        client.sendEvent("connected", JsonUtils.toJson(welcome));

        broadcastClientsChanged();
    }

    private void broadcastClientsChanged() {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("onlineClients", sseClients.size());
        broadcastEvent("clients_changed", payload);
    }

    private void broadcastEvent(String eventName, Object dataObj) {
        String json = JsonUtils.toJson(dataObj);
        boolean removedAny = false;
        for (SseClient client : sseClients) {
            if (!client.sendEvent(eventName, json)) {
                sseClients.remove(client);
                client.closeQuietly();
                removedAny = true;
            }
        }
        if (removedAny) {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("onlineClients", sseClients.size());
            String countJson = JsonUtils.toJson(payload);
            for (SseClient client : sseClients) {
                client.sendEvent("clients_changed", countJson);
            }
        }
    }

    private void sendHeartbeats() {
        boolean removedAny = false;
        for (SseClient client : sseClients) {
            if (!client.sendComment("ping")) {
                sseClients.remove(client);
                client.closeQuietly();
                removedAny = true;
            }
        }
        if (removedAny) {
            broadcastClientsChanged();
        }
    }

    private static final class SseClient {
        private final HttpExchange exchange;
        private final OutputStream os;
        private final Object writeLock = new Object();

        SseClient(HttpExchange exchange, OutputStream os) {
            this.exchange = exchange;
            this.os = os;
        }

        boolean sendEvent(String event, String json) {
            String msg = "event: " + event + "\ndata: " + json + "\n\n";
            return writeRaw(msg);
        }

        boolean sendComment(String comment) {
            return writeRaw(": " + comment + "\n\n");
        }

        private boolean writeRaw(String raw) {
            synchronized (writeLock) {
                try {
                    os.write(raw.getBytes(StandardCharsets.UTF_8));
                    os.flush();
                    return true;
                } catch (IOException e) {
                    return false;
                }
            }
        }

        void closeQuietly() {
            synchronized (writeLock) {
                try {
                    os.close();
                } catch (IOException ignored) {
                }
                try {
                    exchange.close();
                } catch (Exception ignored) {
                }
            }
        }
    }

    // =========================================================================
    // Streaming File Upload & Management
    // =========================================================================

    private void handleUpload(HttpExchange exchange) throws IOException {
        Map<String, String> query = parseQuery(exchange.getRequestURI().getRawQuery());
        String rawName = query.get("name");
        if (rawName == null || rawName.trim().isEmpty()) {
            String headerName = exchange.getRequestHeaders().getFirst("X-File-Name");
            if (headerName != null && !headerName.trim().isEmpty()) {
                rawName = URLDecoder.decode(headerName, "UTF-8");
            }
        }
        String safeName = sanitizeFileName(rawName);
        String device = query.get("device");
        if (device == null || device.trim().isEmpty()) {
            device = detectDeviceLabel(exchange.getRequestHeaders().getFirst("User-Agent"));
        }
        String uploadId = query.get("id");
        if (uploadId == null || uploadId.trim().isEmpty()) {
            uploadId = UUID.randomUUID().toString();
        }

        long contentLength = -1;
        String clHeader = exchange.getRequestHeaders().getFirst("Content-Length");
        if (clHeader != null && !clHeader.trim().isEmpty()) {
            try {
                contentLength = Long.parseLong(clHeader.trim());
            } catch (NumberFormatException ignored) {
            }
        }

        Path currentSaveDir = this.saveDir;
        Files.createDirectories(currentSaveDir);
        Path tempFile = currentSaveDir.resolve(".landrop-upload-" + UUID.randomUUID().toString() + ".part");

        UploadProgress progress = new UploadProgress(uploadId, safeName, device, contentLength, System.currentTimeMillis());
        activeUploads.put(uploadId, progress);
        broadcastEvent("upload_progress", progress.toMap());

        long received = 0;
        boolean completed = false;
        long lastBroadcast = System.currentTimeMillis();

        try (InputStream in = new BufferedInputStream(exchange.getRequestBody(), UPLOAD_BUFFER_SIZE);
             OutputStream out = Files.newOutputStream(tempFile)) {
            byte[] buf = new byte[UPLOAD_BUFFER_SIZE];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
                received += n;
                long now = System.currentTimeMillis();
                if (now - lastBroadcast >= 250) {
                    progress.update(received, now);
                    broadcastEvent("upload_progress", progress.toMap());
                    lastBroadcast = now;
                }
            }
            out.flush();
            if (contentLength >= 0 && received != contentLength) {
                throw new IOException("Incomplete upload: expected " + contentLength + " bytes, got " + received);
            }
            completed = true;
        } catch (IOException ex) {
            activeUploads.remove(uploadId);
            Files.deleteIfExists(tempFile);
            Map<String, Object> cancelPayload = new LinkedHashMap<>();
            cancelPayload.put("id", uploadId);
            cancelPayload.put("name", safeName);
            cancelPayload.put("device", device);
            broadcastEvent("upload_cancelled", cancelPayload);
            sendJsonError(exchange, 400, "上传中断: " + ex.getMessage());
            return;
        } finally {
            if (!completed) {
                activeUploads.remove(uploadId);
                Files.deleteIfExists(tempFile);
            }
        }

        activeUploads.remove(uploadId);

        FileEntry entry;
        synchronized (stateLock) {
            Path target = allocateUniqueFile(currentSaveDir, safeName);
            try {
                Files.move(tempFile, target, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(tempFile, target, StandardCopyOption.REPLACE_EXISTING);
            }
            String storedName = target.getFileName().toString();
            entry = new FileEntry(
                UUID.randomUUID().toString(),
                safeName,
                storedName,
                received,
                guessMimeType(storedName),
                device,
                getRemoteIp(exchange),
                System.currentTimeMillis(),
                true,
                "upload"
            );
            files.add(0, entry);
            saveState();
        }

        Map<String, Object> addedPayload = entry.toMap();
        addedPayload.put("uploadId", uploadId);
        broadcastEvent("file_added", addedPayload);
        sendJson(exchange, 200, entry.toMap());
    }

    private void handleListFiles(HttpExchange exchange) throws IOException {
        reconcileSaveDir();
        Map<String, Object> payload = new LinkedHashMap<>();
        synchronized (stateLock) {
            List<Map<String, Object>> fList = new ArrayList<>(files.size());
            for (FileEntry f : files) {
                fList.add(f.toMap());
            }
            List<Map<String, Object>> tList = new ArrayList<>(texts.size());
            for (TextEntry t : texts) {
                tList.add(t.toMap());
            }
            payload.put("files", fList);
            payload.put("texts", tList);
        }
        List<Map<String, Object>> uploads = new ArrayList<>();
        for (UploadProgress up : activeUploads.values()) {
            uploads.add(up.toMap());
        }
        payload.put("activeUploads", uploads);
        sendJson(exchange, 200, payload);
    }

    private void handleFileContent(HttpExchange exchange, String id, boolean headOnly) throws IOException {
        FileEntry targetEntry = findFileById(id);
        if (targetEntry == null) {
            sendJsonError(exchange, 404, "File not found");
            return;
        }
        Path filePath = saveDir.resolve(targetEntry.storedName).normalize();
        if (!filePath.startsWith(saveDir) || !Files.isRegularFile(filePath)) {
            sendJsonError(exchange, 404, "File missing on disk");
            return;
        }

        long fileSize = Files.size(filePath);
        Map<String, String> query = parseQuery(exchange.getRequestURI().getRawQuery());
        boolean forceDownload = "1".equals(query.get("download")) || "true".equalsIgnoreCase(query.get("download"));

        Headers resp = exchange.getResponseHeaders();
        String mime = targetEntry.mimeType != null ? targetEntry.mimeType : guessMimeType(targetEntry.storedName);
        resp.set("Content-Type", mime);
        resp.set("Accept-Ranges", "bytes");
        resp.set("Cache-Control", "no-cache");

        String dispositionType = forceDownload ? "attachment" : "inline";
        resp.set("Content-Disposition", buildContentDisposition(dispositionType, targetEntry.originalName));

        String rangeHeader = exchange.getRequestHeaders().getFirst("Range");
        long start = 0;
        long end = fileSize - 1;
        boolean isPartial = false;

        if (rangeHeader != null && rangeHeader.trim().toLowerCase(Locale.ROOT).startsWith("bytes=")) {
            if (fileSize == 0) {
                resp.set("Content-Range", "bytes */0");
                exchange.sendResponseHeaders(416, -1);
                return;
            }
            String spec = rangeHeader.trim().substring(6).trim();
            int comma = spec.indexOf(',');
            if (comma >= 0) {
                spec = spec.substring(0, comma).trim();
            }
            int dash = spec.indexOf('-');
            if (dash < 0) {
                resp.set("Content-Range", "bytes */" + fileSize);
                exchange.sendResponseHeaders(416, -1);
                return;
            }
            String startStr = spec.substring(0, dash).trim();
            String endStr = spec.substring(dash + 1).trim();
            try {
                if (startStr.isEmpty()) {
                    long suffix = Long.parseLong(endStr);
                    if (suffix <= 0) {
                        throw new IllegalArgumentException("Empty suffix range");
                    }
                    start = Math.max(0, fileSize - suffix);
                    end = fileSize - 1;
                } else {
                    start = Long.parseLong(startStr);
                    end = endStr.isEmpty() ? fileSize - 1 : Math.min(Long.parseLong(endStr), fileSize - 1);
                }
                if (start < 0 || start > end || start >= fileSize) {
                    resp.set("Content-Range", "bytes */" + fileSize);
                    exchange.sendResponseHeaders(416, -1);
                    return;
                }
                isPartial = true;
            } catch (IllegalArgumentException e) {
                resp.set("Content-Range", "bytes */" + fileSize);
                exchange.sendResponseHeaders(416, -1);
                return;
            }
        }

        long contentLength = fileSize == 0 ? 0 : (end - start + 1);
        if (isPartial) {
            resp.set("Content-Range", "bytes " + start + "-" + end + "/" + fileSize);
            exchange.sendResponseHeaders(206, headOnly ? -1 : contentLength);
        } else {
            exchange.sendResponseHeaders(200, headOnly ? -1 : contentLength);
        }

        if (headOnly || contentLength == 0) {
            exchange.getResponseBody().close();
            return;
        }

        try (RandomAccessFile raf = new RandomAccessFile(filePath.toFile(), "r");
             OutputStream os = exchange.getResponseBody()) {
            raf.seek(start);
            byte[] buf = new byte[UPLOAD_BUFFER_SIZE];
            long remaining = contentLength;
            while (remaining > 0) {
                int toRead = (int) Math.min(buf.length, remaining);
                int read = raf.read(buf, 0, toRead);
                if (read == -1) {
                    break;
                }
                os.write(buf, 0, read);
                remaining -= read;
            }
        } catch (IOException ignored) {
            // Client closed connection while streaming/seeking media
        }
    }

    private void handleMarkRead(HttpExchange exchange) throws IOException {
        String body = readRequestBodyUtf8(exchange);
        String targetId = null;
        if (!body.trim().isEmpty()) {
            try {
                Map<String, Object> req = JsonUtils.parseObject(body);
                Object idObj = req.get("id");
                if (idObj instanceof String && !((String) idObj).trim().isEmpty()) {
                    targetId = ((String) idObj).trim();
                }
            } catch (Exception ignored) {
            }
        }

        List<String> updatedIds = new ArrayList<>();
        synchronized (stateLock) {
            boolean changed = false;
            for (FileEntry f : files) {
                if (f.isNew && (targetId == null || targetId.equals(f.id))) {
                    f.isNew = false;
                    updatedIds.add(f.id);
                    changed = true;
                }
            }
            if (changed) {
                saveState();
            }
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("ids", updatedIds);
        payload.put("all", targetId == null);
        broadcastEvent("files_read", payload);
        sendJson(exchange, 200, payload);
    }

    private void handleDeleteFile(HttpExchange exchange, String id) throws IOException {
        FileEntry removed = null;
        synchronized (stateLock) {
            Iterator<FileEntry> it = files.iterator();
            while (it.hasNext()) {
                FileEntry f = it.next();
                if (f.id.equals(id)) {
                    removed = f;
                    it.remove();
                    break;
                }
            }
            if (removed != null) {
                Path p = saveDir.resolve(removed.storedName).normalize();
                if (p.startsWith(saveDir)) {
                    Files.deleteIfExists(p);
                }
                saveState();
            }
        }
        if (removed == null) {
            sendJsonError(exchange, 404, "File not found");
            return;
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("id", id);
        broadcastEvent("file_deleted", payload);
        sendJson(exchange, 200, payload);
    }

    // =========================================================================
    // Shared Text / Link Snippets
    // =========================================================================

    private void handleAddText(HttpExchange exchange) throws IOException {
        String body = readRequestBodyUtf8(exchange);
        Map<String, Object> req;
        try {
            req = JsonUtils.parseObject(body);
        } catch (Exception e) {
            sendJsonError(exchange, 400, "Invalid JSON");
            return;
        }
        Object textObj = req.get("text");
        if (!(textObj instanceof String) || ((String) textObj).trim().isEmpty()) {
            sendJsonError(exchange, 400, "文本内容不能为空");
            return;
        }
        String text = ((String) textObj).trim();
        Object devObj = req.get("device");
        String device = (devObj instanceof String && !((String) devObj).trim().isEmpty())
            ? ((String) devObj).trim()
            : detectDeviceLabel(exchange.getRequestHeaders().getFirst("User-Agent"));

        TextEntry entry = new TextEntry(
            UUID.randomUUID().toString(),
            text,
            device,
            getRemoteIp(exchange),
            System.currentTimeMillis()
        );

        synchronized (stateLock) {
            texts.add(0, entry);
            while (texts.size() > MAX_TEXT_ITEMS) {
                texts.remove(texts.size() - 1);
            }
            saveState();
        }

        broadcastEvent("text_added", entry.toMap());
        sendJson(exchange, 200, entry.toMap());
    }

    private void handleDeleteText(HttpExchange exchange, String id) throws IOException {
        boolean removed = false;
        synchronized (stateLock) {
            Iterator<TextEntry> it = texts.iterator();
            while (it.hasNext()) {
                if (it.next().id.equals(id)) {
                    it.remove();
                    removed = true;
                    break;
                }
            }
            if (removed) {
                saveState();
            }
        }
        if (!removed) {
            sendJsonError(exchange, 404, "Text item not found");
            return;
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("id", id);
        broadcastEvent("text_deleted", payload);
        sendJson(exchange, 200, payload);
    }

    // =========================================================================
    // Local PC-Only OS Integration & Settings
    // =========================================================================

    private boolean requireLocalPc(HttpExchange exchange) throws IOException {
        String ip = getRemoteIp(exchange);
        if (!NetworkUtils.isLocalClient(ip)) {
            sendJsonError(exchange, 403, "仅限电脑本机端调用此接口");
            return false;
        }
        return true;
    }

    private void handleOpenFolder(HttpExchange exchange) throws IOException {
        if (!requireLocalPc(exchange)) {
            return;
        }
        Files.createDirectories(saveDir);
        new ProcessBuilder("explorer.exe", saveDir.toString()).start();
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("ok", true);
        resp.put("path", saveDir.toString());
        sendJson(exchange, 200, resp);
    }

    private void handleRevealFile(HttpExchange exchange) throws IOException {
        if (!requireLocalPc(exchange)) {
            return;
        }
        Map<String, String> query = parseQuery(exchange.getRequestURI().getRawQuery());
        String id = query.get("id");
        if (id == null || id.trim().isEmpty()) {
            String body = readRequestBodyUtf8(exchange);
            if (!body.trim().isEmpty()) {
                try {
                    Object val = JsonUtils.parseObject(body).get("id");
                    if (val instanceof String) {
                        id = (String) val;
                    }
                } catch (Exception ignored) {
                }
            }
        }
        FileEntry entry = findFileById(id);
        if (entry == null) {
            sendJsonError(exchange, 404, "File not found");
            return;
        }
        Path filePath = saveDir.resolve(entry.storedName).normalize();
        if (!Files.exists(filePath)) {
            sendJsonError(exchange, 404, "File missing on disk");
            return;
        }
        new ProcessBuilder("explorer.exe", "/select,\"" + filePath.toString() + "\"").start();
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("ok", true);
        resp.put("path", filePath.toString());
        sendJson(exchange, 200, resp);
    }

    private void handlePickFolder(HttpExchange exchange) throws IOException {
        if (!requireLocalPc(exchange)) {
            return;
        }
        String current = saveDir.toString().replace("'", "''");
        String psScript = "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; "
            + "Add-Type -AssemblyName System.Windows.Forms; "
            + "$dlg = New-Object System.Windows.Forms.FolderBrowserDialog; "
            + "$dlg.Description = '选择手机文件保存目录'; "
            + "$dlg.SelectedPath = '" + current + "'; "
            + "$dlg.ShowNewFolderButton = $true; "
            + "if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dlg.SelectedPath }";

        Process proc = new ProcessBuilder(
            "powershell", "-NoProfile", "-STA", "-WindowStyle", "Hidden", "-Command", psScript
        ).redirectErrorStream(true).start();

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (InputStream in = proc.getInputStream()) {
            byte[] buf = new byte[1024];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
        }
        try {
            proc.waitFor();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        String selected = new String(out.toByteArray(), StandardCharsets.UTF_8).trim();
        // Strip potential UTF-8 BOM
        if (selected.startsWith("\uFEFF")) {
            selected = selected.substring(1).trim();
        }
        Map<String, Object> resp = new LinkedHashMap<>();
        if (selected.isEmpty() || !Files.isDirectory(Paths.get(selected))) {
            resp.put("cancelled", true);
            resp.put("path", "");
        } else {
            resp.put("cancelled", false);
            resp.put("path", Paths.get(selected).toAbsolutePath().normalize().toString());
        }
        sendJson(exchange, 200, resp);
    }

    private void handleUpdateSettings(HttpExchange exchange) throws IOException {
        if (!requireLocalPc(exchange)) {
            return;
        }
        String body = readRequestBodyUtf8(exchange);
        Map<String, Object> req;
        try {
            req = JsonUtils.parseObject(body);
        } catch (Exception e) {
            sendJsonError(exchange, 400, "Invalid JSON");
            return;
        }

        boolean dirChanged = false;
        if (req.get("saveDir") instanceof String) {
            String rawDir = ((String) req.get("saveDir")).trim();
            if (rawDir.isEmpty()) {
                sendJsonError(exchange, 400, "保存目录不能为空");
                return;
            }
            Path nextDir = Paths.get(rawDir);
            if (!nextDir.isAbsolute()) {
                nextDir = baseDir.resolve(nextDir);
            }
            nextDir = nextDir.toAbsolutePath().normalize();
            try {
                Files.createDirectories(nextDir);
                if (!Files.isDirectory(nextDir)) {
                    sendJsonError(exchange, 400, "目标路径不是有效文件夹");
                    return;
                }
            } catch (IOException e) {
                sendJsonError(exchange, 400, "无法创建或访问目录: " + e.getMessage());
                return;
            }
            if (!nextDir.equals(this.saveDir)) {
                this.saveDir = nextDir;
                dirChanged = true;
            }
        }

        if (req.get("autoDownloadOnPc") instanceof Boolean) {
            this.autoDownloadOnPc = (Boolean) req.get("autoDownloadOnPc");
        }
        if (req.get("soundEnabled") instanceof Boolean) {
            this.soundEnabled = (Boolean) req.get("soundEnabled");
        }

        saveConfig();
        if (dirChanged) {
            reconcileSaveDir();
        }

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("saveDir", saveDir.toString());
        resp.put("autoDownloadOnPc", autoDownloadOnPc);
        resp.put("soundEnabled", soundEnabled);
        resp.put("dirChanged", dirChanged);

        broadcastEvent("config_changed", resp);
        sendJson(exchange, 200, resp);
    }

    // =========================================================================
    // Helpers
    // =========================================================================

    private FileEntry findFileById(String id) {
        if (id == null) {
            return null;
        }
        synchronized (stateLock) {
            for (FileEntry f : files) {
                if (f.id.equals(id)) {
                    return f;
                }
            }
        }
        return null;
    }

    private static String getRemoteIp(HttpExchange exchange) {
        InetSocketAddress addr = exchange.getRemoteAddress();
        if (addr == null || addr.getAddress() == null) {
            return "";
        }
        return addr.getAddress().getHostAddress();
    }

    private static String readRequestBodyUtf8(HttpExchange exchange) throws IOException {
        try (InputStream in = exchange.getRequestBody();
             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) != -1) {
                baos.write(buf, 0, n);
                if (baos.size() > 2 * 1024 * 1024) {
                    throw new IOException("Request body too large");
                }
            }
            return new String(baos.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private static Map<String, String> parseQuery(String rawQuery) {
        Map<String, String> map = new LinkedHashMap<>();
        if (rawQuery == null || rawQuery.isEmpty()) {
            return map;
        }
        String[] pairs = rawQuery.split("&");
        for (String pair : pairs) {
            if (pair.isEmpty()) {
                continue;
            }
            int eq = pair.indexOf('=');
            try {
                if (eq >= 0) {
                    String key = URLDecoder.decode(pair.substring(0, eq), "UTF-8");
                    String val = URLDecoder.decode(pair.substring(eq + 1), "UTF-8");
                    map.put(key, val);
                } else {
                    map.put(URLDecoder.decode(pair, "UTF-8"), "");
                }
            } catch (Exception ignored) {
            }
        }
        return map;
    }

    private static void sendJson(HttpExchange exchange, int status, Object obj) throws IOException {
        byte[] bytes = JsonUtils.toJson(obj).getBytes(StandardCharsets.UTF_8);
        Headers h = exchange.getResponseHeaders();
        h.set("Content-Type", "application/json; charset=UTF-8");
        h.set("Cache-Control", "no-cache");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static void sendJsonError(HttpExchange exchange, int status, String message) throws IOException {
        Map<String, Object> err = new LinkedHashMap<>();
        err.put("error", message != null ? message : "Error");
        sendJson(exchange, status, err);
    }

    private static String buildContentDisposition(String type, String filename) {
        StringBuilder ascii = new StringBuilder();
        for (int i = 0; i < filename.length(); i++) {
            char c = filename.charAt(i);
            if (c >= 0x20 && c <= 0x7E && c != '"' && c != '\\') {
                ascii.append(c);
            } else {
                ascii.append('_');
            }
        }
        String fallback = ascii.length() > 0 ? ascii.toString() : "file";
        String encoded;
        try {
            encoded = URLEncoder.encode(filename, "UTF-8").replace("+", "%20");
        } catch (Exception e) {
            encoded = fallback;
        }
        return type + "; filename=\"" + fallback + "\"; filename*=UTF-8''" + encoded;
    }

    private static String detectDeviceLabel(String ua) {
        if (ua == null || ua.isEmpty()) {
            return "未知设备";
        }
        if (ua.contains("iPhone")) {
            return "iPhone";
        }
        if (ua.contains("iPad")) {
            return "iPad";
        }
        if (ua.contains("Android")) {
            return "Android 手机";
        }
        if (ua.contains("Macintosh") || ua.contains("Mac OS X")) {
            return "Mac";
        }
        if (ua.contains("Windows")) {
            return "Windows 电脑";
        }
        if (ua.contains("Linux")) {
            return "Linux 设备";
        }
        return "浏览器设备";
    }

    public static String guessMimeType(String fileName) {
        if (fileName == null) {
            return "application/octet-stream";
        }
        int dot = fileName.lastIndexOf('.');
        if (dot < 0 || dot == fileName.length() - 1) {
            return "application/octet-stream";
        }
        String ext = fileName.substring(dot + 1).toLowerCase(Locale.ROOT);
        String mime = MIME_TYPES.get(ext);
        return mime != null ? mime : "application/octet-stream";
    }

    private static Map<String, String> createMimeMap() {
        Map<String, String> m = new HashMap<>();
        m.put("jpg", "image/jpeg");
        m.put("jpeg", "image/jpeg");
        m.put("png", "image/png");
        m.put("gif", "image/gif");
        m.put("webp", "image/webp");
        m.put("bmp", "image/bmp");
        m.put("svg", "image/svg+xml");
        m.put("ico", "image/x-icon");
        m.put("heic", "image/heic");
        m.put("heif", "image/heif");
        m.put("mp4", "video/mp4");
        m.put("m4v", "video/mp4");
        m.put("mov", "video/quicktime");
        m.put("webm", "video/webm");
        m.put("avi", "video/x-msvideo");
        m.put("mkv", "video/x-matroska");
        m.put("mp3", "audio/mpeg");
        m.put("m4a", "audio/mp4");
        m.put("aac", "audio/aac");
        m.put("wav", "audio/wav");
        m.put("ogg", "audio/ogg");
        m.put("flac", "audio/flac");
        m.put("pdf", "application/pdf");
        m.put("txt", "text/plain; charset=UTF-8");
        m.put("md", "text/plain; charset=UTF-8");
        m.put("csv", "text/csv; charset=UTF-8");
        m.put("json", "application/json; charset=UTF-8");
        m.put("xml", "application/xml; charset=UTF-8");
        m.put("html", "text/html; charset=UTF-8");
        m.put("htm", "text/html; charset=UTF-8");
        m.put("css", "text/css; charset=UTF-8");
        m.put("js", "application/javascript; charset=UTF-8");
        m.put("zip", "application/zip");
        m.put("rar", "application/vnd.rar");
        m.put("7z", "application/x-7z-compressed");
        m.put("doc", "application/msword");
        m.put("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        m.put("xls", "application/vnd.ms-excel");
        m.put("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        m.put("ppt", "application/vnd.ms-powerpoint");
        m.put("pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation");
        return m;
    }

    // =========================================================================
    // Data Models
    // =========================================================================

    private static final class FileEntry {
        final String id;
        final String originalName;
        final String storedName;
        long size;
        final String mimeType;
        final String device;
        final String senderIp;
        final long uploadedAt;
        boolean isNew;
        final String source;

        FileEntry(String id, String originalName, String storedName, long size, String mimeType,
                  String device, String senderIp, long uploadedAt, boolean isNew, String source) {
            this.id = id;
            this.originalName = originalName;
            this.storedName = storedName;
            this.size = size;
            this.mimeType = mimeType;
            this.device = device;
            this.senderIp = senderIp;
            this.uploadedAt = uploadedAt;
            this.isNew = isNew;
            this.source = source;
        }

        Map<String, Object> toMap() {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("id", id);
            map.put("originalName", originalName);
            map.put("storedName", storedName);
            map.put("size", size);
            map.put("mimeType", mimeType);
            map.put("device", device);
            map.put("senderIp", senderIp);
            map.put("uploadedAt", uploadedAt);
            map.put("isNew", isNew);
            map.put("source", source);
            return map;
        }

        static FileEntry fromMap(Map<String, Object> m) {
            Object id = m.get("id");
            Object storedName = m.get("storedName");
            if (!(id instanceof String) || !(storedName instanceof String)) {
                return null;
            }
            String originalName = m.get("originalName") instanceof String
                ? (String) m.get("originalName") : (String) storedName;
            long size = m.get("size") instanceof Number ? ((Number) m.get("size")).longValue() : 0L;
            String mime = m.get("mimeType") instanceof String
                ? (String) m.get("mimeType") : guessMimeType((String) storedName);
            String device = m.get("device") instanceof String ? (String) m.get("device") : "未知设备";
            String senderIp = m.get("senderIp") instanceof String ? (String) m.get("senderIp") : "";
            long uploadedAt = m.get("uploadedAt") instanceof Number
                ? ((Number) m.get("uploadedAt")).longValue() : System.currentTimeMillis();
            boolean isNew = m.get("isNew") instanceof Boolean ? (Boolean) m.get("isNew") : false;
            String source = m.get("source") instanceof String ? (String) m.get("source") : "upload";
            return new FileEntry((String) id, originalName, (String) storedName, size, mime,
                device, senderIp, uploadedAt, isNew, source);
        }
    }

    private static final class TextEntry {
        final String id;
        final String text;
        final String device;
        final String senderIp;
        final long createdAt;

        TextEntry(String id, String text, String device, String senderIp, long createdAt) {
            this.id = id;
            this.text = text;
            this.device = device;
            this.senderIp = senderIp;
            this.createdAt = createdAt;
        }

        Map<String, Object> toMap() {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("id", id);
            map.put("text", text);
            map.put("device", device);
            map.put("senderIp", senderIp);
            map.put("createdAt", createdAt);
            return map;
        }

        static TextEntry fromMap(Map<String, Object> m) {
            Object id = m.get("id");
            Object text = m.get("text");
            if (!(id instanceof String) || !(text instanceof String)) {
                return null;
            }
            String device = m.get("device") instanceof String ? (String) m.get("device") : "未知设备";
            String senderIp = m.get("senderIp") instanceof String ? (String) m.get("senderIp") : "";
            long createdAt = m.get("createdAt") instanceof Number
                ? ((Number) m.get("createdAt")).longValue() : System.currentTimeMillis();
            return new TextEntry((String) id, (String) text, device, senderIp, createdAt);
        }
    }

    private static final class UploadProgress {
        final String id;
        final String name;
        final String device;
        final long totalBytes;
        final long startedAt;
        volatile long bytesReceived;
        volatile long speedBps;

        UploadProgress(String id, String name, String device, long totalBytes, long startedAt) {
            this.id = id;
            this.name = name;
            this.device = device;
            this.totalBytes = totalBytes;
            this.startedAt = startedAt;
        }

        void update(long received, long nowMs) {
            this.bytesReceived = received;
            long elapsedMs = Math.max(1L, nowMs - startedAt);
            this.speedBps = (received * 1000L) / elapsedMs;
        }

        Map<String, Object> toMap() {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("id", id);
            map.put("name", name);
            map.put("device", device);
            map.put("bytesReceived", bytesReceived);
            map.put("totalBytes", totalBytes);
            map.put("speedBps", speedBps);
            int percent = totalBytes > 0
                ? (int) Math.min(100L, (bytesReceived * 100L) / totalBytes) : 0;
            map.put("percent", percent);
            return map;
        }
    }
}
