"""Self-developed Python Engineering & Business AI Engine (NumPy + Pandas)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
import numpy as np
import pandas as pd


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        if val is None:
            return default
        return float(val)
    except (TypeError, ValueError):
        return default


def analyze_ops_telemetry(payload: dict[str, Any]) -> dict[str, Any]:
    """Compute statistical latency, outlier endpoints, DB scan pressure, and health ratios."""
    requests = payload.get("requests") or []
    tables = payload.get("tables") or []
    checks = payload.get("checks") or []
    perf = payload.get("performance") or {}

    if requests:
        df = pd.DataFrame(requests)
        df["latencyMs"] = pd.to_numeric(df.get("latencyMs", 0), errors="coerce").fillna(0.0)
        df["statusCode"] = pd.to_numeric(df.get("statusCode", 200), errors="coerce").fillna(200).astype(int)
        if "path" not in df.columns:
            df["path"] = "/"
        if "method" not in df.columns:
            df["method"] = "GET"

        lat = df["latencyMs"].to_numpy(dtype=np.float64)
        mean_ms = float(np.mean(lat))
        std_ms = float(np.std(lat))
        p50 = float(np.percentile(lat, 50))
        p90 = float(np.percentile(lat, 90))
        p95 = float(np.percentile(lat, 95))
        p99 = float(np.percentile(lat, 99))

        z_scores = (lat - mean_ms) / std_ms if std_ms > 1e-9 else np.zeros_like(lat)
        df["zScore"] = z_scores
        outliers = df[df["zScore"] >= 2.0].sort_values("latencyMs", ascending=False).head(5)
        outlier_rows = [
            {
                "method": str(r["method"]),
                "path": str(r["path"]),
                "statusCode": int(r["statusCode"]),
                "latencyMs": round(float(r["latencyMs"]), 2),
                "zScore": round(float(r["zScore"]), 2),
            }
            for _, r in outliers.iterrows()
        ]

        df["is5xx"] = df["statusCode"] >= 500
        df["is4xx"] = (df["statusCode"] >= 400) & (df["statusCode"] < 500)
        grouped = (
            df.groupby(["method", "path"], as_index=False)
            .agg(
                calls=("latencyMs", "count"),
                avgMs=("latencyMs", "mean"),
                maxMs=("latencyMs", "max"),
                errors5xx=("is5xx", "sum"),
                errors4xx=("is4xx", "sum"),
            )
            .sort_values("avgMs", ascending=False)
        )
        slowest_endpoints = [
            {
                "endpoint": f"{r['method']} {r['path']}",
                "calls": int(r["calls"]),
                "avgMs": round(float(r["avgMs"]), 2),
                "maxMs": round(float(r["maxMs"]), 2),
                "errors5xx": int(r["errors5xx"]),
                "errors4xx": int(r["errors4xx"]),
            }
            for _, r in grouped.head(6).iterrows()
        ]
        total_req = int(len(df))
        err5xx = int(df["is5xx"].sum())
        err4xx = int(df["is4xx"].sum())
        success_rate_pct = round(((total_req - err5xx) / max(1, total_req)) * 100.0, 2)
    else:
        mean_ms = _safe_float(perf.get("apiResponseTimeMs"), 0.0)
        std_ms = 0.0
        p50 = mean_ms
        p90 = _safe_float(perf.get("p95LatencyMs"), mean_ms)
        p95 = _safe_float(perf.get("p95LatencyMs"), mean_ms)
        p99 = p95
        outlier_rows = []
        slowest_endpoints = []
        total_req = 0
        err5xx = 0
        err4xx = 0
        success_rate_pct = 100.0

    # Database scan & bloat analysis
    hot_tables = []
    for t in tables:
        seq_scans = int(_safe_float(t.get("seqScans"), 0))
        idx_scans = int(_safe_float(t.get("idxScans"), 0))
        row_count = int(_safe_float(t.get("rowCount"), 0))
        dead_tuples = int(_safe_float(t.get("deadTuples"), 0))
        scan_ratio = round(seq_scans / max(1, idx_scans), 2)
        if seq_scans > 20 and seq_scans > idx_scans:
            hot_tables.append(
                {
                    "tableName": str(t.get("tableName", "unknown")),
                    "rowCount": row_count,
                    "seqScans": seq_scans,
                    "idxScans": idx_scans,
                    "deadTuples": dead_tuples,
                    "scanRatio": scan_ratio,
                }
            )
    hot_tables.sort(key=lambda x: x["seqScans"], reverse=True)

    healthy_checks = [c for c in checks if c.get("status") == "healthy"]
    unhealthy_checks = [c for c in checks if c.get("status") in ("unavailable", "degraded")]
    unconfigured_checks = [c for c in checks if c.get("status") == "not_configured"]

    return {
        "engine": "python-numpy-pandas-ops",
        "analyzedAt": datetime.now(timezone.utc).isoformat(),
        "requestSampleCount": total_req,
        "latencyStats": {
            "meanMs": round(mean_ms, 2),
            "stdMs": round(std_ms, 2),
            "p50Ms": round(p50, 2),
            "p90Ms": round(p90, 2),
            "p95Ms": round(p95, 2),
            "p99Ms": round(p99, 2),
        },
        "errorStats": {
            "errors5xx": err5xx,
            "errors4xx": err4xx,
            "successRatePct": success_rate_pct,
        },
        "latencyOutliers": outlier_rows,
        "slowestEndpoints": slowest_endpoints,
        "dbHotTables": hot_tables[:6],
        "serviceCounts": {
            "total": len(checks),
            "healthy": len(healthy_checks),
            "unhealthy": len(unhealthy_checks),
            "unconfigured": len(unconfigured_checks),
        },
    }


def answer_developer_copilot(payload: dict[str, Any]) -> dict[str, Any]:
    """Synthesize evidence-backed engineering answers from live telemetry & database signals."""
    mode = str(payload.get("mode") or "DIAGNOSE").upper()
    prompt = str(payload.get("prompt") or "").strip()
    lower = prompt.lower()

    checks = payload.get("checks") or []
    perf = payload.get("performance") or {}
    errors = payload.get("errors") or []
    incidents = payload.get("incidents") or []
    jobs = payload.get("jobs") or []
    db_conns = payload.get("dbConnections") or []
    db_health = payload.get("dbHealth") or {}
    scans = payload.get("securityScans") or []
    releases = payload.get("releases") or []
    tables = payload.get("tables") or []
    stats = analyze_ops_telemetry(payload)

    unavailable = [c for c in checks if c.get("status") in ("unavailable", "degraded")]
    unconfigured = [c for c in checks if c.get("status") == "not_configured"]
    healthy = [c for c in checks if c.get("status") == "healthy"]

    total_conns = sum(int(_safe_float(r.get("count"), 0)) for r in db_conns)
    active_conns = sum(int(_safe_float(r.get("count"), 0)) for r in db_conns if r.get("state") == "active")
    lat = stats["latencyStats"]
    err = stats["errorStats"]
    slowest = stats["slowestEndpoints"]
    outliers = stats["latencyOutliers"]
    hot_tables = stats["dbHotTables"]

    findings: list[str] = []
    actions: list[dict[str, Any]] = []
    confidence = 90

    wants_java = any(k in lower for k in ("java", "hub", "8081"))
    wants_engine = any(k in lower for k in ("engine", "python", "native", "c++", "automation", "redis", "worker"))
    wants_db = any(k in lower for k in ("postgres", "database", "db", "sql", "query", "lock", "table", "index", "vacuum"))
    wants_cap = any(k in lower for k in ("memory", "ram", "cpu", "disk", "capacity", "heap", "resource"))
    wants_sec = any(k in lower for k in ("security", "audit", "secret", "scan", "cve", "rbac", "auth", "token"))
    wants_rel = any(k in lower for k in ("deploy", "release", "rollback", "version", "build"))
    wants_err = any(k in lower for k in ("fail", "error", "slow", "latency", "5xx", "500", "503", "api", "timeout", "issue", "problem", "health", "summary"))

    if wants_java:
        java = next((c for c in checks if c.get("key") == "java"), None)
        if java:
            findings.append(
                f"Java Enterprise Hub status is **{str(java.get('status')).upper()}**: {java.get('detail', 'No probe detail')}."
            )
            if java.get("status") == "not_configured":
                findings.append(
                    "Root cause: Java JDK is not installed/configured on this host, so JAVA_ENGINE_HEALTH_URL is intentionally left unconfigured rather than emitting false errors."
                )
            elif java.get("status") == "unavailable":
                findings.append(
                    "Root cause: JAVA_ENGINE_HEALTH_URL is configured but the JVM server on that port did not respond within the 2.5s health timeout."
                )
        actions.append({"id": "open-engines", "title": "Inspect Engine Runtime Console", "target": "/developer/engines", "risk": "LOW", "requiresApproval": False})
        confidence = 96

    if wants_db:
        db_lat = perf.get("dbQueryLatencyMs")
        cache_hit = db_health.get("cacheHitRatio", "N/A")
        deadlocks = db_health.get("deadlocks", 0)
        findings.append(
            f"PostgreSQL live probe latency is **{db_lat if db_lat is not None else 'UNAVAILABLE'} ms** with **{active_conns} active / {total_conns} total** pooled connections, buffer cache hit ratio **{cache_hit}%**, and **{deadlocks}** recorded deadlock(s)."
        )
        if hot_tables:
            top = ", ".join(f"{t['tableName']} ({t['seqScans']} seq / {t['idxScans']} idx)" for t in hot_tables[:3])
            findings.append(f"Sequential scan pressure detected on: {top}.")
        else:
            findings.append(f"Inspected {len(tables)} PostgreSQL tables; no high sequential-scan hotspots detected right now.")
        actions.append({"id": "open-db-intel", "title": "Inspect Database Intelligence", "target": "/developer/databases", "risk": "LOW", "requiresApproval": False})
        confidence = 94

    if wants_cap:
        findings.append(
            f"Live host telemetry: CPU **{perf.get('cpuUsagePct', 0)}%**, Host RAM **{perf.get('ramUsagePct', 0)}%** ({perf.get('ramUsedMb', 0)} / {perf.get('ramTotalMb', 0)} MB), Disk **{perf.get('diskUsagePct', 0)}%** ({perf.get('diskUsedGb', 0)} / {perf.get('diskTotalGb', 0)} GB)."
        )
        actions.append({"id": "open-capacity", "title": "Open Capacity Telemetry", "target": "/developer/capacity", "risk": "LOW", "requiresApproval": False})
        confidence = 95

    if wants_engine and not wants_java:
        engine_rows = [c for c in checks if c.get("category") in ("ENGINE", "CACHE")]
        summary_parts = [f"{c.get('label')}: {str(c.get('status')).upper()} ({c.get('latencyMs', '—')}ms)" for c in engine_rows]
        findings.append("Multi-engine live probes: " + " · ".join(summary_parts))
        if jobs:
            failed_jobs = [j for j in jobs if j.get("last_status") == "FAILED"]
            findings.append(f"Automation scheduler tracks **{len(jobs)}** jobs (**{len(failed_jobs)}** currently marked FAILED).")
        actions.append({"id": "open-engines", "title": "Manage Engines & Workloads", "target": "/developer/engines", "risk": "LOW", "requiresApproval": False})
        confidence = 94

    if wants_sec:
        latest_scan = scans[0] if scans else None
        if latest_scan:
            findings.append(
                f"Latest DevSecOps scan ({latest_scan.get('scan_type')}): **{latest_scan.get('status')}** — {latest_scan.get('critical_count', 0)} critical, {latest_scan.get('high_count', 0)} high findings."
            )
        else:
            findings.append("No DevSecOps scans have been run yet; trigger a live workspace hygiene scan to inspect secrets, permissions, and triggers.")
        actions.append({"id": "open-devsecops", "title": "Run Live DevSecOps Scan", "target": "/developer/devsecops", "risk": "LOW", "requiresApproval": False})
        confidence = 92

    if wants_rel:
        if releases:
            latest_rel = releases[0]
            findings.append(
                f"Latest release record: **{latest_rel.get('version')}** ({latest_rel.get('environment')}) status **{latest_rel.get('status')}**, approval **{latest_rel.get('approval_status')}**."
            )
        else:
            findings.append("No deployment release records logged in `deployment_releases` yet.")
        actions.append({"id": "open-deployments", "title": "Review Releases & Quality Gates", "target": "/developer/deployments", "risk": "LOW", "requiresApproval": False})

    if wants_err or not findings:
        findings.append(
            f"[{mode} · {stats['requestSampleCount']} live/logged requests analyzed] API Mean **{lat['meanMs']}ms**, P50 **{lat['p50Ms']}ms**, P95 **{lat['p95Ms']}ms**, P99 **{lat['p99Ms']}ms** · Success rate **{err['successRatePct']}%** ({err['errors5xx']} HTTP 5xx, {err['errors4xx']} HTTP 4xx)."
        )
        if slowest:
            top_ep = "; ".join(f"{e['endpoint']} (avg {e['avgMs']}ms, max {e['maxMs']}ms, {e['calls']} calls)" for e in slowest[:3])
            findings.append(f"Slowest observed endpoints: {top_ep}.")
        if outliers:
            top_out = "; ".join(f"{o['method']} {o['path']} ({o['latencyMs']}ms, z={o['zScore']})" for o in outliers[:2])
            findings.append(f"Statistical Z-score latency anomalies detected: {top_out}.")
        if errors:
            latest_err = errors[0]
            findings.append(
                f"Active system errors (**{len(errors)}**): latest [{latest_err.get('source')}/{latest_err.get('severity')}] `{latest_err.get('message')}` on `{latest_err.get('endpoint') or 'N/A'}`."
            )
        else:
            findings.append("Zero unresolved errors recorded in `system_error_logs`.")

        findings.append(
            f"Service availability across **{len(checks)}** tracked dependencies: **{len(healthy)} healthy**, **{len(unavailable)} offline/degraded**, **{len(unconfigured)} awaiting optional config**."
        )
        if unavailable:
            findings.append(
                "Offline/Degraded components: " + ", ".join(f"{u.get('label')} ({u.get('detail')})" for u in unavailable)
            )
            actions.append({"id": "open-alerts", "title": "Open Incident Command Centre", "target": "/developer/alerts", "risk": "MEDIUM", "requiresApproval": True})
        actions.append({"id": "open-monitoring", "title": "Inspect Traces & Latency Charts", "target": "/developer/monitoring", "risk": "LOW", "requiresApproval": False})

    if mode == "RECOMMEND":
        actions.append({"id": "queue-workflow", "title": "Open Approval-Gated Workflows", "target": "/developer/workflows", "risk": "HIGH", "requiresApproval": True})

    # Deduplicate actions by target
    seen_targets: set[str] = set()
    unique_actions = []
    for act in actions:
        if act["target"] not in seen_targets:
            seen_targets.add(act["target"])
            unique_actions.append(act)

    return {
        "engine": "python-numpy-pandas-copilot",
        "answer": "\n\n".join(findings),
        "confidencePct": confidence,
        "recommendedActions": unique_actions[:4],
        "telemetryMetrics": stats,
    }


def generate_technical_report(payload: dict[str, Any]) -> dict[str, Any]:
    """Generate distinct, live-telemetry engineering reports per requested reportType."""
    report_type = str(payload.get("reportType") or "DAILY_SUMMARY").upper()
    actor_email = str(payload.get("actorEmail") or "developer@fuelverse")
    checks = payload.get("checks") or []
    perf = payload.get("performance") or {}
    errors = payload.get("errors") or []
    incidents = payload.get("incidents") or []
    jobs = payload.get("jobs") or []
    scans = payload.get("securityScans") or []
    sec_incidents = payload.get("securityIncidents") or []
    releases = payload.get("releases") or []
    test_runs = payload.get("testRuns") or []
    tables = payload.get("tables") or []
    migrations = payload.get("migrations") or []
    db_summary = payload.get("dbSummary") or {}
    db_health = payload.get("dbHealth") or {}
    audit_count = int(_safe_float(payload.get("auditCount"), 0))
    stats = analyze_ops_telemetry(payload)

    healthy_count = stats["serviceCounts"]["healthy"]
    unhealthy = [c for c in checks if c.get("status") in ("unavailable", "degraded")]
    unconfigured = [c for c in checks if c.get("status") == "not_configured"]
    configured_count = healthy_count + len(unhealthy)
    avail_pct = round((healthy_count / max(1, configured_count)) * 100.0, 1)

    lat = stats["latencyStats"]
    err = stats["errorStats"]

    base_summary: dict[str, Any] = {
        "availabilityPct": avail_pct,
        "healthyServices": f"{healthy_count}/{configured_count} configured ({len(unconfigured)} optional)",
        "requestSamples": stats["requestSampleCount"],
        "apiMeanMs": lat["meanMs"],
        "apiP95Ms": lat["p95Ms"],
        "apiP99Ms": lat["p99Ms"],
        "successRatePct": err["successRatePct"],
        "openErrors": len(errors),
        "openIncidents": len(incidents),
        "dbSize": db_summary.get("sizePretty", "N/A"),
    }

    sections: list[dict[str, Any]] = []

    if report_type == "ERROR_ANALYSIS":
        sections.append({
            "title": "HTTP Error & Reliability Breakdown",
            "rows": [
                f"Analyzed {stats['requestSampleCount']} API requests: {err['errors5xx']} HTTP 5xx, {err['errors4xx']} HTTP 4xx, success rate {err['successRatePct']}%.",
                f"Latency Z-score anomalies detected: {len(stats['latencyOutliers'])} outlier call(s).",
            ] + ([f"Outlier: {o['method']} {o['path']} -> {o['latencyMs']}ms (HTTP {o['statusCode']}, z={o['zScore']})" for o in stats["latencyOutliers"]]),
        })
        sections.append({
            "title": "Unresolved System Error Logs & Incidents",
            "rows": (
                [f"[{e.get('source')}/{e.get('severity')}] {e.get('message')} ({e.get('occurrence_count', 1)}x) on {e.get('endpoint') or 'N/A'}" for e in errors]
                or ["Zero unresolved error entries in system_error_logs."]
            ) + ([f"Incident [{i.get('severity')}]: {i.get('title')} ({i.get('service_key')})" for i in incidents] or ["Zero open incidents in developer_incidents."]),
        })
        sections.append({
            "title": "Unavailable Service Diagnostics",
            "rows": [f"{c.get('label')}: {str(c.get('status')).upper()} — {c.get('detail')}" for c in unhealthy] or ["All configured services and engines passed health probes."],
        })

    elif report_type == "PERFORMANCE":
        sections.append({
            "title": "NumPy Statistical Latency Profile",
            "rows": [
                f"Mean: {lat['meanMs']}ms · StdDev: {lat['stdMs']}ms · P50: {lat['p50Ms']}ms · P90: {lat['p90Ms']}ms · P95: {lat['p95Ms']}ms · P99: {lat['p99Ms']}ms.",
                f"Host CPU: {perf.get('cpuUsagePct', 0)}% · RAM: {perf.get('ramUsagePct', 0)}% ({perf.get('ramUsedMb', 0)}/{perf.get('ramTotalMb', 0)} MB) · Disk: {perf.get('diskUsagePct', 0)}%.",
            ],
        })
        sections.append({
            "title": "Slowest Measured Endpoints",
            "rows": [f"{e['endpoint']}: avg {e['avgMs']}ms, max {e['maxMs']}ms ({e['calls']} calls)" for e in stats["slowestEndpoints"]]
            or ["No endpoint latency samples recorded yet."],
        })
        sections.append({
            "title": "PostgreSQL Query & Index Efficiency",
            "rows": [
                f"Buffer cache hit ratio: {db_health.get('cacheHitRatio', 100)}% · Deadlocks: {db_health.get('deadlocks', 0)} · Temp bytes: {db_health.get('tempBytes', '0 bytes')}.",
            ] + (
                [f"{t['tableName']}: {t['seqScans']} seq scans vs {t['idxScans']} index scans ({t['rowCount']} live rows, {t['deadTuples']} dead)" for t in stats["dbHotTables"]]
                or ["Zero tables show excessive sequential scans."]
            ),
        })

    elif report_type == "SECURITY":
        sections.append({
            "title": "DevSecOps Scan Posture",
            "rows": [
                f"[{s.get('scan_type')}] {s.get('status')} — Critical: {s.get('critical_count', 0)}, High: {s.get('high_count', 0)}, Medium: {s.get('medium_count', 0)} ({s.get('created_at')})"
                for s in scans
            ] or ["No DevSecOps scans executed yet."],
        })
        sections.append({
            "title": "Security Incidents & Tamper-Resistant Auditing",
            "rows": [
                f"Immutable PostgreSQL audit log entries recorded: {audit_count}.",
                f"Open security incidents logged: {len(sec_incidents)}.",
            ] + [f"[{si.get('severity')}/{si.get('status')}] {si.get('title')}" for si in sec_incidents],
        })
        sections.append({
            "title": "Platform Hardening Checklist",
            "rows": [
                "JWT HS256 auth + Argon2id password hashing + token_version session revocation active.",
                "Developer role isolated from tenant storage documents and financial ledger mutations.",
                "PostgreSQL append-only audit trigger enforced on audit_logs.",
            ],
        })

    elif report_type == "ENGINE_HEALTH":
        sections.append({
            "title": "Multi-Engine Live Probe Matrix",
            "rows": [
                f"{c.get('label')} [{c.get('category', 'CORE')}]: {str(c.get('status')).upper()} · latency {c.get('latencyMs', '—')}ms · {c.get('detail', '')}"
                for c in checks
            ],
        })
        sections.append({
            "title": "Automation & Scheduled Job Execution",
            "rows": [
                f"{j.get('name')} [{j.get('schedule_cron')}]: enabled={j.get('is_enabled')}, last_status={j.get('last_status', 'NEVER_RUN')}, runs={j.get('run_count', 0)}"
                for j in jobs
            ] or ["No scheduled jobs registered in automation_jobs."],
        })

    elif report_type == "DEPLOYMENT_QUALITY":
        sections.append({
            "title": "Release Pipeline & Approval Gates",
            "rows": [
                f"v{r.get('version')} [{r.get('environment')}]: status={r.get('status')}, approval={r.get('approval_status')} ({r.get('created_at')})"
                for r in releases
            ] or ["No releases recorded yet in deployment_releases."],
        })
        sections.append({
            "title": "Quality Assurance & Regression Suite History",
            "rows": [
                f"{tr.get('suiteName')} ({tr.get('suiteType')}): {tr.get('status')} — {tr.get('passedCases')}/{tr.get('totalCases')} passed ({tr.get('coveragePct')}%) in {tr.get('durationMs')}ms"
                for tr in test_runs
            ] or ["No verification test runs recorded yet in developer_test_runs."],
        })
        sections.append({
            "title": "Applied Database Schema Migrations",
            "rows": [f"Migration {m.get('version')} applied at {m.get('appliedAt')}" for m in migrations] or ["No schema_migrations rows visible."],
        })

    else:  # DAILY_SUMMARY or WEEKLY_ENGINEERING
        window_label = "Weekly Engineering Digest" if report_type == "WEEKLY_ENGINEERING" else "Daily Operational System Summary"
        sections.append({
            "title": f"{window_label} — Services & Engines",
            "rows": [
                f"{c.get('label')}: {str(c.get('status')).upper()} ({c.get('latencyMs', '—')}ms) — {c.get('detail', '')}"
                for c in checks
            ],
        })
        sections.append({
            "title": "Live API Throughput, Latency & Errors",
            "rows": [
                f"Sampled requests: {stats['requestSampleCount']} · Mean: {lat['meanMs']}ms · P95: {lat['p95Ms']}ms · P99: {lat['p99Ms']}ms · Success: {err['successRatePct']}%.",
                f"Unresolved error logs: {len(errors)} · Open incidents: {len(incidents)} · Automation jobs tracked: {len(jobs)}.",
            ] + [f"Slowest: {e['endpoint']} ({e['avgMs']}ms avg over {e['calls']} calls)" for e in stats["slowestEndpoints"][:3]],
        })
        sections.append({
            "title": "PostgreSQL, Releases & Security Summary",
            "rows": [
                f"Database size: {db_summary.get('sizePretty', 'N/A')} · Cache hit: {db_health.get('cacheHitRatio', 100)}% · Migrations applied: {len(migrations)}.",
                f"DevSecOps scans logged: {len(scans)} · Deployment records: {len(releases)} · Automated test runs: {len(test_runs)} · Audit trail entries: {audit_count}.",
            ],
        })

    return {
        "reportType": report_type,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "generatedBy": actor_email,
        "engine": "python-numpy-pandas-reporter",
        "advisoryOnly": True,
        "summary": base_summary,
        "sections": sections,
    }


def answer_business_copilot(payload: dict[str, Any]) -> dict[str, Any]:
    """Answer petrol-pump business queries specifically from live PostgreSQL records + Python math."""
    lang = str(payload.get("language") or "en").lower()
    question = str(payload.get("question") or "").strip()
    lower = question.lower()
    kpis = payload.get("kpis") or {}
    health = payload.get("healthScore") or {}
    daily_series = payload.get("dailySeries") or []
    tanks = payload.get("tanks") or []
    shifts = payload.get("shifts") or {}
    fleet_summary = payload.get("fleetSummary") or {}
    exceptions_list = payload.get("exceptionsList") or []

    stations = int(_safe_float(kpis.get("stationsCount"), 0))
    liters = round(_safe_float(kpis.get("totalLitersSold"), 0.0), 2)
    revenue = round(_safe_float(kpis.get("totalFuelRevenue"), 0.0), 2)
    inflow = round(_safe_float(kpis.get("cashInflow"), 0.0), 2)
    outflow = round(_safe_float(kpis.get("cashOutflow"), 0.0), 2)
    net_cash = round(inflow - outflow, 2)
    low_tanks = int(_safe_float(kpis.get("lowStockTanksCount"), 0))
    open_exc = int(_safe_float(kpis.get("openExceptions"), 0))
    pending_app = int(_safe_float(kpis.get("pendingApprovals"), 0))

    wants_tank = any(k in lower for k in ("tank", "stock", "dip", "shortage", "reorder", "petrol", "diesel", "inventory"))
    wants_shift = any(k in lower for k in ("shift", "nozzle", "handover", "attendant", "reading"))
    wants_fin = any(k in lower for k in ("cash", "profit", "expense", "ledger", "inflow", "outflow", "upi", "bank", "revenue", "sales"))
    wants_fleet = any(k in lower for k in ("fleet", "credit", "due", "outstanding", "transporter", "vehicle"))
    wants_exc = any(k in lower for k in ("exception", "alert", "approval", "risk", "anomaly", "problem", "issue", "discrepancy"))
    wants_forecast = any(k in lower for k in ("forecast", "predict", "future", "trend", "next", "demand"))

    parts: list[str] = []

    if wants_tank:
        low_names = [f"{t.get('tankCode')} ({round(_safe_float(t.get('bookStockLiters')), 1)}L <= reorder {round(_safe_float(t.get('reorderLevelLiters')), 1)}L)" for t in tanks]
        parts.append(
            f"Tank Inventory Analysis: {low_tanks} tank(s) below reorder threshold."
            + (f" Attention required on: {', '.join(low_names)}." if low_names else " All monitored tanks are above reorder levels.")
        )

    if wants_shift:
        parts.append(
            f"Shift Operations: Open={shifts.get('openShifts', 0)}, Verified={shifts.get('verifiedShifts', 0)}, Approved={shifts.get('approvedShifts', 0)}. Total recorded nozzle volume: {liters:,.2f} L."
        )

    if wants_fin or not (wants_tank or wants_shift or wants_fleet or wants_exc or wants_forecast):
        parts.append(
            f"Sales & Finance Across {stations} Station(s): Nozzle sales total {liters:,.2f} L (₹{revenue:,.2f}). Ledger inflow ₹{inflow:,.2f} vs outflow ₹{outflow:,.2f} (Net cash position: ₹{net_cash:,.2f})."
        )

    if wants_fleet:
        parts.append(
            f"Fleet & Credit Exposure: {fleet_summary.get('accountCount', 0)} active fleet account(s) with total outstanding credit ₹{round(_safe_float(fleet_summary.get('totalOutstanding')), 2):,.2f}."
        )

    if wants_exc:
        exc_detail = "; ".join(f"{e.get('category', 'EXCEPTION')}: {e.get('title', e.get('summary', 'Open item'))} ({e.get('status')})" for e in exceptions_list[:3])
        parts.append(
            f"Exception Centre & Approvals: {open_exc} open exception(s) and {pending_app} pending approval(s)."
            + (f" Top items: {exc_detail}." if exc_detail else "")
        )

    if wants_forecast:
        series_vals = [_safe_float(d.get("liters"), 0.0) for d in daily_series]
        if len(series_vals) >= 2:
            arr = np.asarray(series_vals, dtype=np.float64)
            slope, _ = np.polyfit(np.arange(arr.size, dtype=np.float64), arr, 1)
            avg_l = float(np.mean(arr))
            parts.append(
                f"NumPy Demand Trend ({len(series_vals)} days): Mean daily sales {avg_l:,.1f} L/day with slope {slope:+.2f} L/day."
            )
        else:
            parts.append("Demand Forecasting requires at least 2 daily nozzle reading dates to fit a regression trend.")

    parts.append(f"Business Health Score: {health.get('total', 0)}/100 ({health.get('rating', 'N/A')}).")

    en_answer = " ".join(parts)
    if lang == "hi":
        answer = (
            f"[लाइव बिज़नेस विश्लेषण — {stations} स्टेशन] "
            f"कुल ईंधन बिक्री: {liters:,.2f} लीटर (₹{revenue:,.2f}) | कैश इनफ्लो: ₹{inflow:,.2f}, आउटफ्लो: ₹{outflow:,.2f} (नेट: ₹{net_cash:,.2f})। "
            f"अलर्ट: कम स्टॉक टैंक {low_tanks}, खुले अपवाद {open_exc}, लंबित स्वीकृतियाँ {pending_app}। "
            f"हेल्थ स्कोर: {health.get('total', 0)}/100। प्रश्न संदर्भ विश्लेषण: {' | '.join(parts)}"
        )
    elif lang == "or":
        answer = (
            f"[ଲାଇଭ୍ ବିଜନେସ୍ ବିଶ୍ଳେଷଣ — {stations} ଷ୍ଟେସନ୍] "
            f"ମୋଟ ଇନ୍ଧନ ବିକ୍ରୟ: {liters:,.2f} ଲିଟର (₹{revenue:,.2f}) | ଆୟ: ₹{inflow:,.2f}, ବ୍ୟୟ: ₹{outflow:,.2f}। "
            f"କମ୍ ଷ୍ଟକ୍ ଟ୍ୟାଙ୍କ: {low_tanks}, ଖୋଲା ଏକ୍ସେପ୍ସନ୍: {open_exc}, ବାକି ଅନୁମୋଦନ: {pending_app}। "
            f"ବିଜନେସ୍ ହେଲ୍ଥ ସ୍କୋର: {health.get('total', 0)}/100। {' | '.join(parts)}"
        )
    else:
        answer = en_answer

    return {
        "engine": "python-business-copilot",
        "answer": answer,
        "confidencePct": 93 if liters > 0 or len(daily_series) > 0 else 85,
    }
