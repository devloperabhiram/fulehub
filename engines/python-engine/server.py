"""Self-made Python Backend HTTP & CLI Engine for FUELVERSE (no third-party web framework)."""

from __future__ import annotations

import argparse
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

from fuelverse_py_module import (
    analyze_ops_telemetry,
    analyze_sales_dataframe,
    analyze_tank_variance,
    answer_business_copilot,
    answer_developer_copilot,
    forecast_fuel_demand,
    generate_technical_report,
    get_python_diagnostics,
)


def dispatch_operation(route: str, payload: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    if route in ("/health", "health"):
        return 200, get_python_diagnostics()
    if route in ("/diagnostics", "diagnostics"):
        return 200, get_python_diagnostics()
    if route in ("/analyze/sales", "analyze/sales"):
        records = payload.get("records", [])
        if not isinstance(records, list):
            return 400, {"error": "'records' must be a list of sale objects."}
        return 200, analyze_sales_dataframe(records)
    if route in ("/analyze/tank-variance", "analyze/tank-variance"):
        readings = payload.get("readings", [])
        if not isinstance(readings, list):
            return 400, {"error": "'readings' must be a list of tank reading objects."}
        return 200, analyze_tank_variance(readings)
    if route in ("/forecast/demand", "forecast/demand"):
        series = payload.get("dailyLiters", [])
        horizon = int(payload.get("horizonDays", 7))
        if not isinstance(series, list):
            return 400, {"error": "'dailyLiters' must be a list of numbers."}
        return 200, forecast_fuel_demand(series, horizon)
    if route in ("/analyze/ops-telemetry", "analyze/ops-telemetry"):
        return 200, analyze_ops_telemetry(payload)
    if route in ("/analyze/copilot", "analyze/copilot"):
        return 200, answer_developer_copilot(payload)
    if route in ("/reports/technical", "reports/technical"):
        return 200, generate_technical_report(payload)
    if route in ("/analyze/business-copilot", "analyze/business-copilot"):
        return 200, answer_business_copilot(payload)
    return 404, {"error": f"Unknown route: {route}"}


class PythonEngineHandler(BaseHTTPRequestHandler):
    server_version = "FUELVERSE-PythonEngine/1.0"

    def _send_json(self, status_code: int, body: dict[str, Any]) -> None:
        encoded = json.dumps(body).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(encoded)

    def log_message(self, format: str, *args: Any) -> None:
        return

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]
        status, body = dispatch_operation(path, {})
        self._send_json(status, body)

    def do_POST(self) -> None:
        path = self.path.split("?", 1)[0]
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length > 0 else b"{}"
            payload = json.loads(raw.decode("utf-8"))
            if not isinstance(payload, dict):
                self._send_json(400, {"error": "JSON object body is required."})
                return
        except Exception:
            self._send_json(400, {"error": "Invalid JSON payload."})
            return

        status, body = dispatch_operation(path, payload)
        self._send_json(status, body)


def app(environ: dict[str, Any], start_response: Any) -> list[bytes]:
    """Standard-library WSGI entrypoint (`server:app`)."""
    method = str(environ.get("REQUEST_METHOD", "GET")).upper()
    path = str(environ.get("PATH_INFO", "/")) or "/"
    payload: dict[str, Any] = {}

    if method in ("POST", "PUT", "PATCH"):
        try:
            length = int(environ.get("CONTENT_LENGTH") or "0")
        except ValueError:
            length = 0
        raw = environ["wsgi.input"].read(length) if length > 0 and "wsgi.input" in environ else b"{}"
        try:
            parsed = json.loads(raw.decode("utf-8")) if raw else {}
            if not isinstance(parsed, dict):
                body = json.dumps({"error": "JSON object body is required."}).encode("utf-8")
                start_response("400 Bad Request", [("Content-Type", "application/json; charset=utf-8"), ("Content-Length", str(len(body))), ("Cache-Control", "no-store")])
                return [body]
            payload = parsed
        except Exception:
            body = json.dumps({"error": "Invalid JSON payload."}).encode("utf-8")
            start_response("400 Bad Request", [("Content-Type", "application/json; charset=utf-8"), ("Content-Length", str(len(body))), ("Cache-Control", "no-store")])
            return [body]

    status_code, data = dispatch_operation(path, payload)
    reason = {200: "OK", 400: "Bad Request", 404: "Not Found"}.get(status_code, "Error")
    encoded = json.dumps(data).encode("utf-8")
    start_response(
        f"{status_code} {reason}",
        [
            ("Content-Type", "application/json; charset=utf-8"),
            ("Content-Length", str(len(encoded))),
            ("Cache-Control", "no-store"),
        ],
    )
    return [encoded]


handler = PythonEngineHandler


def run_cli(route: str) -> int:
    payload: dict[str, Any] = {}
    if route.lstrip("/") not in ("health", "diagnostics"):
        raw = sys.stdin.read().strip()
        payload = json.loads(raw) if raw else {}
    status, body = dispatch_operation(route, payload)
    print(json.dumps({"statusCode": status, "body": body}))
    return 0 if status < 400 else 1


def main() -> None:
    parser = argparse.ArgumentParser(description="FUELVERSE Python Backend Engine")
    parser.add_argument("--cli", type=str, default="", help="Execute single route in CLI mode reading JSON from stdin")
    parser.add_argument("--host", type=str, default=os.environ.get("PYTHON_ENGINE_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("PYTHON_ENGINE_PORT", "8001")))
    args = parser.parse_args()

    if args.cli:
        raise SystemExit(run_cli(args.cli))

    server = ThreadingHTTPServer((args.host, args.port), PythonEngineHandler)
    print(f"FUELVERSE Python Backend Engine listening on http://{args.host}:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
