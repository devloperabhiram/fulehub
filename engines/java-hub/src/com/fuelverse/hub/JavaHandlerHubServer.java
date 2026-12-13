package com.fuelverse.hub;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Self-made Java Handler Hub HTTP Server & CLI Runner using JDK HttpServer (zero external deps).
 */
public final class JavaHandlerHubServer {
    public static void main(String[] args) throws Exception {
        ManagementEngine manager = new ManagementEngine();

        if (args.length >= 2 && "--cli".equals(args[0])) {
            String route = args[1];
            String body = ("/health".equals(route) || "/management/status".equals(route)) ? "{}" : readAll(System.in);
            Map<String, Object> out = dispatch(route, body, manager);
            System.out.println(JsonUtil.stringify(out));
            manager.shutdown();
            return;
        }

        int port = 8002;
        String portEnv = System.getenv("JAVA_ENGINE_PORT");
        if (portEnv != null && !portEnv.trim().isEmpty()) {
            port = Integer.parseInt(portEnv.trim());
        }

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 32);
        server.setExecutor(manager.getExecutor());

        server.createContext("/health", exchange -> respond(exchange, 200, manager.getHealthPayload()));
        server.createContext("/management/status", exchange -> respond(exchange, 200, manager.getManagementStatus()));
        server.createContext("/management/gc", exchange -> {
            if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                respondError(exchange, 405, "Method Not Allowed");
                return;
            }
            respond(exchange, 200, manager.triggerGc());
        });
        server.createContext("/hub/dispatch", exchange -> {
            if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                respondError(exchange, 405, "Method Not Allowed");
                return;
            }
            String body = readAll(exchange.getRequestBody());
            respond(exchange, 200, LedgerBatchProcessor.handleDispatch(body, manager));
        });

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            server.stop(1);
            manager.shutdown();
        }));

        server.start();
        System.out.println("FUELVERSE Java Handler Hub & Managing Engine listening on http://127.0.0.1:" + port);
    }

    private static Map<String, Object> dispatch(String route, String body, ManagementEngine manager) {
        if ("/health".equals(route)) return manager.getHealthPayload();
        if ("/management/status".equals(route)) return manager.getManagementStatus();
        if ("/management/gc".equals(route)) return manager.triggerGc();
        if ("/hub/dispatch".equals(route)) return LedgerBatchProcessor.handleDispatch(body, manager);
        Map<String, Object> err = new LinkedHashMap<>();
        err.put("error", "Unknown Java Handler Hub route: " + route);
        return err;
    }

    private static void respond(HttpExchange exchange, int status, Map<String, Object> body) throws IOException {
        byte[] bytes = JsonUtil.stringify(body).getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static void respondError(HttpExchange exchange, int status, String message) throws IOException {
        Map<String, Object> err = new LinkedHashMap<>();
        err.put("error", message);
        respond(exchange, status, err);
    }

    private static String readAll(InputStream is) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[2048];
        int n;
        while ((n = is.read(chunk)) != -1) {
            buf.write(chunk, 0, n);
        }
        return new String(buf.toByteArray(), StandardCharsets.UTF_8);
    }
}
