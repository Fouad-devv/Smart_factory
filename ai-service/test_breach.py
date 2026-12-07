import unittest
from datetime import datetime, timedelta, timezone

from breach import estimate_breach


class BreachTests(unittest.TestCase):
    def readings(self, values):
        start = datetime(2026, 1, 1, tzinfo=timezone.utc)
        return [{"ts": (start + timedelta(minutes=i)).isoformat(), "temperature": value}
                for i, value in enumerate(values)]

    def test_upward_trend_warns_before_breach(self):
        samples = self.readings([5, 5.3, 5.6, 5.9, 6.2])
        prediction = estimate_breach(samples[::-1], 2, 8, 30)
        self.assertGreater(prediction["breach_probability"], .7)
        self.assertGreater(prediction["predicted_temperature"], 8)
        eta = datetime.fromisoformat(prediction["eta_breach"])
        self.assertAlmostEqual((eta - datetime.fromisoformat(samples[-1]["ts"])).total_seconds(), 360)

    def test_already_breached_or_flat_does_not_warn(self):
        for values in ([8, 8.2, 8.5, 9], [5, 5, 5, 5], [5, 5.8]):
            self.assertEqual(estimate_breach(self.readings(values), 2, 8, 30), {})

