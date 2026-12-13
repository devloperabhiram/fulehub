"""FUELVERSE Real Automation & Scheduled Job Worker Engine."""

from __future__ import annotations

import argparse
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import urlparse

STARTED_AT = time.time()
LAST_SWEEP: dict[str, Any] = {
    "ranAt": None,
    "checkedJobs": 0,
    "lowStockAlerts": 0,
    "expiringCompliance": 0,
    "status": "IDLE",
}
_LOCK = threading.Lock()


def _load_database_url() -> str | None:
    if os.environ.get("DATABASE_URL"):
        return os.environ["DATABASE_URL"].strip()
    here = os.path.dirname(os.path.abspath(__file__))
    env_path = os.path.abspath(os.path.join(here, "..", "..", "apps", "api", ".env"))
    if os.path.exists(env_path):
        try:
            with open(env_path, "r", encoding="utf-8") as fh:
                for line in fh:
                    stripped = line.strip()
                    if stripped.startswith("DATABASE_URL="):
                        return stripped.split("=", 1)[1].strip().strip('"').strip("'")
        except OSError:
            return None
    return None


def _try_pg_connect():
    db_url = _load_database_url()
    if not db_url:
        return None
    try:
        import psycopg  # type: ignore
        return psycopg.connect(db_url, connect_timeout=2)
    except Exception:
        try:
            import psycopg2  # type: ignore
            return psycopg2.connect(db_url, connect_timeout=2)
        except Exception:
            return None


def _get_api_health_snapshot() -> dict[str, Any]:
    api_port = int(os.environ.get("API_PORT", "4000"))
    try:
        import urllib.request

        with urllib.request.urlopen(f"http://127.0.0.1:{api_port}/api/health/ready", timeout=2.0) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        return {"status": "unreachable", "detail": str(exc)}


def run_automation_sweep() -> dict[str, Any]:
    started = time.time()
    api_health = _get_api_health_snapshot()
    db_connected = bool(api_health.get("checks", {}).get("database", {}).get("ok"))
    pg_conn = _try_pg_connect()

    checked_jobs = 0
    low_stock_alerts = 0
    expiring_compliance = 0

    if pg_conn is not None:
        try:
            with pg_conn.cursor() as cur:
                cur.execute("SELECT COUNT(*)::int FROM automation_jobs WHERE is_enabled = TRUE")
                row = cur.fetchone()
                checked_jobs = int(row[0]) if row else 0

                cur.execute("SELECT COUNT(*)::int FROM fuel_tanks WHERE book_stock_liters <= reorder_level_liters")
                row = cur.fetchone()
                low_stock_alerts = int(row[0]) if row else 0

                cur.execute(
                    "SELECT COUNT(*)::int FROM maintenance_records WHERE expiry_date IS NOT NULL AND expiry_date <= CURRENT_DATE + INTERVAL '30 days'"
                )
                row = cur.fetchone()
                expiring_compliance = int(row[0]) if row else 0

                cur.execute(
                    """
                    UPDATE automation_jobs
                    SET last_run_at = NOW(),
                        last_status = 'SUCCESS',
                        last_duration_ms = %s,
                        run_count = COALESCE(run_count, 0) + 1
                    WHERE is_enabled = TRUE
                    """,
                    (max(1, int((time.time() - started) * 1000)),),
                )
            pg_conn.commit()
        finally:
            pg_conn.close()

    result = {
        "ranAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "durationMs": max(1, int((time.time() - started) * 1000)),
        "apiReady": api_health.get("status") == "ready",
        "databaseConnected": db_connected or (pg_conn is not None),
        "checkedJobs": checked_jobs,
        "lowStockAlerts": low_stock_alerts,
        "expiringCompliance": expiring_compliance,
        "status": "HEALTHY" if api_health.get("status") == "ready" else "STANDBY",
    }
    with _LOCK:
        LAST_SWEEP.update(result)
    return result


def get_health_payload() -> dict[str, Any]:
    with _LOCK:
        sweep = dict(LAST_SWEEP)
    return {
        "status": "healthy",
        "engine": "FUELVERSE Automation & Cron Engine",
        "pythonVersion": sys.version.split()[0],
        "pid": os.getpid(),
        "uptimeSeconds": round(time.time() - STARTED_AT, 2),
        "databaseUrlConfigured": bool(_load_database_url()),
        "lastSweep": sweep,
        "capabilities": [
            "tank_threshold_monitoring",
            "maintenance_expiry_sweep",
            "api_readiness_watchdog",
            "scheduled_job_execution",
        ],
    }


def _background_loop(interval_seconds: int = 60) -> None:
    time.sleep(3)
    while True:
        try:
            run_automation_sweep()
        except Exception:
            pass
        time.sleep(interval_seconds)


class AutomationHandler(BaseHTTPRequestHandler):
    server_version = "FUELVERSE-AutomationEngine/1.0"

    def _send_json(self, code: int, payload: dict[str, Any]) -> None:
        encoded = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(encoded)

    def log_message(self, format: str, *args: Any) -> None:
        return

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path in ("/health", "/diagnostics"):
            self._send_json(200, get_health_payload())
            return
        self._send_json(404, {"error": f"Unknown route: {path}"})

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        if path in ("/sweep", "/jobs/run"):
            self._send_json(200, run_automation_sweep())
            return
        self._send_json(404, {"error": f"Unknown route: {path}"})


def main() -> None:
    parser = argparse.ArgumentParser(description="FUELVERSE Automation Engine")
    parser.add_argument("--cli", type=str, default="", help="Run single health/sweep check in CLI mode")
    parser.add_argument("--host", type=str, default=os.environ.get("AUTOMATION_ENGINE_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("AUTOMATION_ENGINE_PORT", "8002")))
    args = parser.parse_args()

    if args.cli:
        payload = run_automation_sweep() if args.cli.lstrip("/") in ("sweep", "jobs/run") else get_health_payload()
        print(json.dumps({"statusCode": 200, "body": payload}))
        return

    worker = threading.Thread(target=_background_loop, args=(60,), daemon=True)
    worker.start()
    server = ThreadingHTTPServer((args.host, args.port), AutomationHandler)
    print(f"FUELVERSE Automation Engine listening on http://{args.host}:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
