"""Short-term trend and threshold crossing estimate for a moving shipment."""
from datetime import datetime, timedelta
from math import sqrt
from statistics import NormalDist


def estimate_breach(readings, low, high, horizon, setpoint=None):
    points = sorted((datetime.fromisoformat(r["ts"].replace("Z", "+00:00")), r["temperature"])
                    for r in readings)
    end, current = points[-1]
    points = [(t, v) for t, v in points if t >= end - timedelta(minutes=4)]
    if len(points) < 4 or not low <= current <= high:
        return {}
    # Thermostatic cycling creates short warm and cool slopes within the control band.
    # Extrapolating those slopes to product limits would issue warnings on a healthy truck.
    latest = max(readings, key=lambda r: datetime.fromisoformat(r["ts"].replace("Z", "+00:00")))
    if (setpoint is not None and latest.get("door_open") is False
            and latest.get("compressor_on") is not None
            and low < setpoint - 1 and setpoint + 1 < high and abs(current - setpoint) <= 1):
        return {}
    xs = [(t - end).total_seconds() / 60 for t, _ in points]
    ys = [v for _, v in points]
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    spread = sum((x - mx) ** 2 for x in xs)
    if spread == 0:
        return {}
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / spread
    if abs(slope) < 0.02:
        return {}
    bound = high if slope > 0 else low
    minutes = (bound - current) / slope
    residual = sum((y - my - slope * (x - mx)) ** 2 for x, y in zip(xs, ys))
    sigma = max(0.15, sqrt(residual / (len(xs) - 2)))
    projected = current + slope * horizon
    error = sigma * sqrt(1 + (horizon - mx) ** 2 / spread)
    z = (projected - bound) / error if slope > 0 else (bound - projected) / error
    return {"predicted_temperature": round(projected, 2), "model_used": "shipment_temperature_trend",
            "breach_probability": NormalDist().cdf(z),
            "eta_breach": (end + timedelta(minutes=minutes)).isoformat()}

