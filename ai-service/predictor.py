import logging
from typing import Any, Dict, List, Optional

import lightgbm as lgb
import numpy as np

log = logging.getLogger(__name__)

MIN_READINGS_TO_TRAIN = 100   # ~50 min of data at 30 s intervals
RETRAIN_EVERY = 500           # retrain after every 500 new readings
BUFFER_MAX = 2000             # keep at most last ~17 h in memory


class TemperaturePredictor:
    def __init__(self):
        self._default_model: lgb.Booster = self._build_default_model()
        self._unit_models:   Dict[str, lgb.Booster] = {}
        self._unit_buffers:  Dict[str, List[Dict[str, Any]]] = {}
        self._unit_counts:   Dict[str, int] = {}   # total readings seen per unit

    # ── default model (synthetic sine wave) ──────────────────────

    def _build_default_model(self) -> lgb.Booster:
        np.random.seed(42)
        n = 2000
        t = np.sin(np.linspace(0, 4 * np.pi, n)) * 0.5 + 4.0 + np.random.normal(0, 0.1, n)
        X, y = self._make_features(t)
        ds = lgb.Dataset(X, label=y)
        return lgb.train(
            {"objective": "regression", "metric": "rmse",
             "num_leaves": 31, "learning_rate": 0.1, "verbose": -1},
            ds, num_boost_round=100,
        )

    # ── feature engineering ───────────────────────────────────────

    @staticmethod
    def _make_features(temps: np.ndarray):
        n = len(temps)
        X = np.column_stack([
            np.roll(temps, 1),
            np.roll(temps, 2),
            np.roll(temps, 3),
            np.roll(temps, 6)  if n >= 6  else np.full(n, temps[0]),
            np.roll(temps, 12) if n >= 12 else np.full(n, temps[0]),
            np.arange(n) % 24,
            np.arange(n) % 60,
        ])[12:]
        y = temps[12:]
        return X, y

    # ── per-unit training ─────────────────────────────────────────

    def _train_unit(self, unit_id: str) -> None:
        buf = self._unit_buffers.get(unit_id, [])
        if len(buf) < MIN_READINGS_TO_TRAIN:
            return
        temps = np.array([r["temperature"] for r in buf], dtype=float)
        X, y = self._make_features(temps)
        ds = lgb.Dataset(X, label=y)
        model = lgb.train(
            {"objective": "regression", "metric": "rmse",
             "num_leaves": 15, "learning_rate": 0.05, "verbose": -1},
            ds, num_boost_round=80,
        )
        self._unit_models[unit_id] = model
        log.info("Trained unit model unit_id=%s on %d readings", unit_id, len(buf))

    # ── public: feed readings (called on every predict request) ───

    def feed(self, unit_id: str, readings: List[Dict[str, Any]]) -> None:
        buf = self._unit_buffers.setdefault(unit_id, [])
        buf.extend(readings)
        if len(buf) > BUFFER_MAX:
            self._unit_buffers[unit_id] = buf[-BUFFER_MAX:]

        seen = self._unit_counts.get(unit_id, 0) + len(readings)
        self._unit_counts[unit_id] = seen

        has_model = unit_id in self._unit_models
        enough    = len(self._unit_buffers[unit_id]) >= MIN_READINGS_TO_TRAIN

        if not has_model and enough:
            self._train_unit(unit_id)
        elif has_model and seen % RETRAIN_EVERY < len(readings):
            self._train_unit(unit_id)

    # ── public: predict ───────────────────────────────────────────

    def predict(
        self,
        unit_id: str,
        readings: List[Dict[str, Any]],
        horizon_minutes: int,
    ) -> Dict[str, Any]:
        model      = self._unit_models.get(unit_id, self._default_model)
        model_name = f"lgbm_unit_{unit_id}" if unit_id in self._unit_models else "lgbm_default"

        if len(readings) < 12:
            last_temp = readings[-1]["temperature"] if readings else 4.0
            return {
                "predicted_temperature": round(last_temp + np.random.normal(0, 0.05), 2),
                "confidence": 0.55,
                "model_used": "fallback",
            }

        temps = [r["temperature"] for r in readings[-12:]]
        features = np.array([[
            temps[-1], temps[-2], temps[-3],
            temps[-6]  if len(temps) >= 6  else temps[0],
            temps[-12] if len(temps) >= 12 else temps[0],
            0, 0,
        ]])

        steps      = max(1, horizon_minutes // 5)
        pred       = model.predict(features)[0]
        confidence = max(0.5, 0.95 - steps * 0.03)
        # Unit-specific model gets a small confidence boost
        if unit_id in self._unit_models:
            confidence = min(0.99, confidence + 0.05)

        return {
            "predicted_temperature": round(float(pred), 2),
            "confidence": round(confidence, 3),
            "model_used": model_name,
        }

    # ── public: status info ───────────────────────────────────────

    def unit_status(self) -> Dict[str, Any]:
        return {
            uid: {
                "buffered_readings": len(self._unit_buffers.get(uid, [])),
                "total_seen":        self._unit_counts.get(uid, 0),
                "has_unit_model":    uid in self._unit_models,
            }
            for uid in self._unit_counts
        }
