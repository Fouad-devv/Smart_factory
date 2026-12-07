import unittest
from datetime import datetime, timedelta, timezone

from compressor import CompressorMonitor


def observations(rate, *, door=False, running=True):
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    return [
        {"ts": (start + timedelta(seconds=30 * i)).isoformat(), "temperature": 5 + rate * i / 2,
         "compressor_on": running, "door_open": door}
        for i in range(9)
    ]


class CompressorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.monitor = CompressorMonitor()

    def test_warming_with_motor_running_in_range(self):
        diagnosis, score = self.monitor.assess(observations(0.12))
        self.assertEqual(diagnosis, "compressor_degradation")
        self.assertGreater(score, 0)

    def test_effective_cooling_rearms(self):
        self.assertEqual(self.monitor.assess(observations(-0.3))[0], "healthy")

    def test_insufficient_or_ambiguous_evidence(self):
        cases = [observations(0.12, door=True), observations(0.12, running=False),
                 observations(0.12)[:3], observations(0.12, running=None),
                 observations(0.12, door=None), observations(0.0)]
        gapped = observations(0.12)
        del gapped[3:6]
        cases.append(gapped)
        for case in cases:
            with self.subTest(case=case):
                self.assertEqual(self.monitor.assess(case)[0], "unknown")
