import unittest
from server import get_health_payload, run_automation_sweep


class TestAutomationEngine(unittest.TestCase):
    def test_health_payload(self):
        health = get_health_payload()
        self.assertEqual(health["status"], "healthy")
        self.assertIn("scheduled_job_execution", health["capabilities"])

    def test_sweep_returns_structured_status(self):
        res = run_automation_sweep()
        self.assertIn(res["status"], ("HEALTHY", "STANDBY"))
        self.assertIn("checkedJobs", res)


if __name__ == "__main__":
    unittest.main()
