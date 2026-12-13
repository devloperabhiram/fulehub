package com.fuelverse.hub;

import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.RuntimeMXBean;
import java.lang.management.ThreadMXBean;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.atomic.AtomicLong;

/**
 * FUELVERSE Java Managing Engine: supervises worker pools, JVM resources, and handler registration.
 */
public final class ManagementEngine {
    private final ExecutorService executor = Executors.newFixedThreadPool(4);
    private final AtomicLong totalDispatched = new AtomicLong(0);
    private final AtomicLong totalFailures = new AtomicLong(0);

    public ExecutorService getExecutor() {
        return executor;
    }

    public void recordSuccess() {
        totalDispatched.incrementAndGet();
    }

    public void recordFailure() {
        totalFailures.incrementAndGet();
    }

    public Map<String, Object> getHealthPayload() {
        RuntimeMXBean rt = ManagementFactory.getRuntimeMXBean();
        MemoryMXBean mem = ManagementFactory.getMemoryMXBean();
        ThreadMXBean threads = ManagementFactory.getThreadMXBean();

        long heapUsedMb = mem.getHeapMemoryUsage().getUsed() / (1024L * 1024L);
        long heapMaxMb = Math.max(1L, mem.getHeapMemoryUsage().getMax() / (1024L * 1024L));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("status", "healthy");
        out.put("engine", "FUELVERSE Java Handler Hub & Managing Engine");
        out.put("javaVersion", System.getProperty("java.version"));
        out.put("uptimeMs", rt.getUptime());
        out.put("heapUsedMb", heapUsedMb);
        out.put("heapMaxMb", heapMaxMb);
        out.put("liveThreads", threads.getThreadCount());
        out.put("totalDispatched", totalDispatched.get());
        out.put("totalFailures", totalFailures.get());
        out.put("registeredHandlers", Arrays.asList("SHIFT_RECONCILE", "LEDGER_BATCH", "STATION_SYNC"));
        return out;
    }

    public Map<String, Object> getManagementStatus() {
        Map<String, Object> status = new LinkedHashMap<>(getHealthPayload());
        if (executor instanceof ThreadPoolExecutor) {
            ThreadPoolExecutor tpe = (ThreadPoolExecutor) executor;
            status.put("poolActiveThreads", tpe.getActiveCount());
            status.put("poolSize", tpe.getPoolSize());
            status.put("poolQueueSize", tpe.getQueue().size());
            status.put("poolCompletedTasks", tpe.getCompletedTaskCount());
        }
        status.put("availableProcessors", Runtime.getRuntime().availableProcessors());
        return status;
    }

    public Map<String, Object> triggerGc() {
        System.gc();
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("ok", true);
        res.put("action", "JVM_GC_SIGNAL");
        res.put("management", getManagementStatus());
        return res;
    }

    public void shutdown() {
        executor.shutdown();
    }
}
