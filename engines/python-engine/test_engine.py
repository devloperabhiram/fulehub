import io
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fuelverse_py_module import (
    analyze_sales_dataframe,
    analyze_tank_variance,
    answer_developer_copilot,
    forecast_fuel_demand,
    generate_technical_report,
    get_python_diagnostics,
)
from server import app as wsgi_app


class TestPythonEngine(unittest.TestCase):
    def test_diagnostics(self) -> None:
        diag = get_python_diagnostics()
        self.assertEqual(diag["status"], "healthy")
        self.assertIn("numpy", diag["libraries"])
        self.assertIn("pandas", diag["libraries"])

    def test_sales_aggregation(self) -> None:
        res = analyze_sales_dataframe([
            {"product": "MS", "liters": 10.5, "amount": 1050.0},
            {"product": "HSD", "liters": 25.0, "amount": 2250.0},
            {"product": "ms", "liters": 5.0, "amount": 500.0},
        ])
        self.assertEqual(res["rowCount"], 3)
        self.assertAlmostEqual(res["totalLiters"], 40.5, places=2)
        self.assertAlmostEqual(res["totalAmount"], 3800.0, places=2)

    def test_tank_variance(self) -> None:
        res = analyze_tank_variance([
            {"tankId": "T1", "bookLiters": 10000, "dipLiters": 9995},
            {"tankId": "T2", "bookLiters": 10000, "dipLiters": 9850},
        ])
        self.assertEqual(res["tankCount"], 2)
        self.assertEqual(res["anomalyCount"], 1)
        self.assertEqual(res["anomalies"][0]["tankId"], "T2")

    def test_demand_forecast(self) -> None:
        res = forecast_fuel_demand([1000, 1100, 1200, 1300], 3)
        self.assertEqual(len(res["forecast"]), 3)
        self.assertGreater(res["slopePerDay"], 0)

    def test_wsgi_app_health_and_post(self) -> None:
        captured: list[tuple[str, list[tuple[str, str]]]] = []

        def start_response(status: str, headers: list[tuple[str, str]]) -> None:
            captured.append((status, headers))

        chunks = wsgi_app({"REQUEST_METHOD": "GET", "PATH_INFO": "/health"}, start_response)
        self.assertEqual(captured[-1][0], "200 OK")
        body = json.loads(b"".join(chunks).decode("utf-8"))
        self.assertEqual(body["status"], "healthy")

        raw = json.dumps({"dailyLiters": [100, 120, 140], "horizonDays": 2}).encode("utf-8")
        chunks = wsgi_app(
            {
                "REQUEST_METHOD": "POST",
                "PATH_INFO": "/forecast/demand",
                "CONTENT_LENGTH": str(len(raw)),
                "wsgi.input": io.BytesIO(raw),
            },
            start_response,
        )
        self.assertEqual(captured[-1][0], "200 OK")
        forecast_body = json.loads(b"".join(chunks).decode("utf-8"))
        self.assertEqual(len(forecast_body["forecast"]), 2)

    def test_copilot_and_reports_engine(self) -> None:
        cop = answer_developer_copilot({
            "mode": "DIAGNOSE",
            "prompt": "Why is PostgreSQL having slow queries?",
            "checks": [{"key": "postgresql", "label": "PostgreSQL", "status": "healthy", "latencyMs": 12}],
            "requests": [{"method": "GET", "path": "/api/health/ready", "statusCode": 200, "latencyMs": 15}],
            "tables": [{"tableName": "audit_logs", "rowCount": 500, "seqScans": 40, "idxScans": 5, "deadTuples": 2}],
            "performance": {"dbQueryLatencyMs": 12, "cpuUsagePct": 22.5, "ramUsagePct": 60.0},
        })
        self.assertEqual(cop["engine"], "python-numpy-pandas-copilot")
        self.assertIn("PostgreSQL", cop["answer"])

        rep_err = generate_technical_report({"reportType": "ERROR_ANALYSIS", "errors": [], "incidents": [], "checks": []})
        rep_sec = generate_technical_report({"reportType": "SECURITY", "securityScans": [], "auditCount": 42, "checks": []})
        self.assertNotEqual(rep_err["sections"][0]["title"], rep_sec["sections"][0]["title"])


if __name__ == "__main__":
    unittest.main()
