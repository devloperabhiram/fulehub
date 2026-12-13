package com.fuelverse.hub;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Enterprise handler routes inside the Java Handler Hub.
 */
public final class LedgerBatchProcessor {
    private LedgerBatchProcessor() {}

    public static Map<String, Object> handleDispatch(String rawJson, ManagementEngine manager) {
        long startedNs = System.nanoTime();
        String handler = JsonUtil.extractString(rawJson, "handler", "LEDGER_BATCH").toUpperCase();
        String stationCode = JsonUtil.extractString(rawJson, "stationCode", "MAIN");
        double grossAmount = JsonUtil.extractDouble(rawJson, "grossAmount", 125000.0);
        double cashAmount = JsonUtil.extractDouble(rawJson, "cashAmount", 45000.0);
        double digitalAmount = JsonUtil.extractDouble(rawJson, "digitalAmount", 80000.0);

        double variance = (cashAmount + digitalAmount) - grossAmount;
        boolean balanced = Math.abs(variance) < 0.01;
        String digest = sha256Hex(handler + "|" + stationCode + "|" + grossAmount + "|" + cashAmount + "|" + digitalAmount);

        manager.recordSuccess();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("engine", "java-handler-hub");
        result.put("handler", handler);
        result.put("stationCode", stationCode);
        result.put("grossAmount", grossAmount);
        result.put("settledTotal", cashAmount + digitalAmount);
        result.put("settlementVariance", Math.round(variance * 100.0) / 100.0);
        result.put("balanced", balanced);
        result.put("batchDigestSha256", digest);
        result.put("execMicros", (System.nanoTime() - startedNs) / 1000.0);
        return result;
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] bytes = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : bytes) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception ex) {
            return "unavailable";
        }
    }
}
