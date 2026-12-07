"""Classify cooling performance from timestamped observations, independently of product limits."""
from datetime import datetime

import numpy as np
from sklearn.ensemble import IsolationForest


class CompressorMonitor:
    def __init__(self):
        # Reference the range of healthy closed-door, motor-on cooling rates in the
        # simulator. Slope and net change are independent of the product setpoint.
        rng = np.random.default_rng(9)
        slope = rng.uniform(-0.75, -0.08, 900)
        gain = slope * 4 + rng.normal(0, 0.08, len(slope))
        self.model = IsolationForest(contamination=0.02, n_estimators=64, random_state=9)
        self.model.fit(np.column_stack((slope, gain)))

    def assess(self, readings):
        points = sorted((datetime.fromisoformat(r["ts"].replace("Z", "+00:00")).timestamp(), i, r)
                        for i, r in enumerate(readings))
        end = points[-1][0]
        window = [(t, r) for t, _, r in points if t >= end - 240]
        seconds = np.array([t - end for t, _ in window])
        if len(window) < 5 or -seconds[0] < 180 or np.any(np.diff(seconds) > 65):
            return "unknown", 0.0
        if any(r.get("door_open") is not False or r.get("compressor_on") is None for _, r in window):
            return "unknown", 0.0
        temp = np.array([r["temperature"] for _, r in window])
        if not np.isfinite(temp).all() or np.any(np.diff(seconds) <= 0):
            return "unknown", 0.0
        running = np.array([r["compressor_on"] for _, r in window[1:]])
        minutes = seconds / 60
        if not running.all():
            # Re-arm after measurable cooling while the thermostat cycles normally.
            motor_minutes = np.diff(minutes)[running].sum()
            if motor_minutes >= 1 and np.diff(temp)[running].sum() < -0.12 * motor_minutes:
                return "healthy", 0.0
            return "unknown", 0.0
        slope = float(np.polyfit(minutes, temp, 1)[0])
        gain = float(temp[-1] - temp[0])
        if slope < -0.08 and gain < -0.25:
            return "healthy", 0.0
        if slope >= 0.045 and gain >= 0.20:
            features = [[slope, gain]]
            score = float(-self.model.score_samples(features)[0])
            if score > -self.model.offset_:
                return "compressor_degradation", round(score, 3)
        return "unknown", 0.0
