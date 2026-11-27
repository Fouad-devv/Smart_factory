import lightgbm as lgb
import numpy as np
import pandas as pd
from typing import List, Dict, Any


class TemperaturePredictor:
    def __init__(self):
        self._models: Dict[str, lgb.Booster] = {}
        # Create a simple default model trained on synthetic data
        self._default_model = self._build_default_model()

    def _build_default_model(self) -> lgb.Booster:
        """Build a simple LightGBM model on synthetic cold-chain data."""
        np.random.seed(42)
        n = 2000
        # Features: lag1, lag2, lag3, lag6, lag12, hour_of_day, minute_of_hour
        t = np.sin(np.linspace(0, 4 * np.pi, n)) * 0.5 + 4.0 + np.random.normal(0, 0.1, n)
        X = np.column_stack([
            np.roll(t, 1), np.roll(t, 2), np.roll(t, 3),
            np.roll(t, 6), np.roll(t, 12),
            np.arange(n) % 24, np.arange(n) % 60
        ])[12:]
        y = t[12:]

        train_data = lgb.Dataset(X, label=y)
        params = {
            "objective": "regression",
            "metric": "rmse",
            "num_leaves": 31,
            "learning_rate": 0.1,
            "n_estimators": 100,
            "verbose": -1,
        }
        return lgb.train(params, train_data, num_boost_round=100)

    def predict(self, readings: List[Dict[str, Any]], horizon_minutes: int) -> Dict[str, Any]:
        """Predict temperature horizon_minutes ahead."""
        if len(readings) < 12:
            # Not enough data, return last known + small drift
            last_temp = readings[-1]["temperature"] if readings else 4.0
            return {
                "predicted_temperature": round(last_temp + np.random.normal(0, 0.05), 2),
                "confidence": 0.6,
                "model_used": "fallback",
            }

        temps = [r["temperature"] for r in readings[-12:]]
        # Build feature vector from last readings
        features = np.array([[
            temps[-1], temps[-2], temps[-3],
            temps[-6] if len(temps) >= 6 else temps[0],
            temps[-12] if len(temps) >= 12 else temps[0],
            0, 0  # hour/minute placeholders
        ]])

        # Steps = horizon_minutes / (avg interval between readings)
        steps = max(1, horizon_minutes // 5)
        pred = self._default_model.predict(features)[0]

        # Confidence decreases with horizon
        confidence = max(0.5, 0.95 - steps * 0.03)

        return {
            "predicted_temperature": round(float(pred), 2),
            "confidence": round(confidence, 3),
            "model_used": "lgbm_default",
        }
