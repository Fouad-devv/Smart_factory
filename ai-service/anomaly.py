import logging
from typing import Any, Dict, List

import numpy as np
from sklearn.ensemble import IsolationForest

log = logging.getLogger(__name__)

MIN_READINGS_TO_FIT  = 80    # ~40 min of data
REFIT_EVERY          = 400
BUFFER_MAX           = 1500


class AnomalyDetector:
    def __init__(self):
        # Default detector: pre-fitted on synthetic fridge data (~4 °C, 85 % RH)
        self._default = self._build_default()
        self._unit_detectors: Dict[str, IsolationForest] = {}
        self._unit_buffers:   Dict[str, List[Dict[str, Any]]] = {}
        self._unit_counts:    Dict[str, int] = {}

    # ── default detector ──────────────────────────────────────────

    @staticmethod
    def _build_default() -> IsolationForest:
        np.random.seed(42)
        normal = np.column_stack([
            np.random.normal(4.0, 0.3, 1000),
            np.random.normal(85.0, 2.0, 1000),
        ])
        clf = IsolationForest(contamination=0.05, random_state=42, n_estimators=100)
        clf.fit(normal)
        return clf

    # ── per-unit fitting ──────────────────────────────────────────

    def _fit_unit(self, unit_id: str) -> None:
        buf = self._unit_buffers.get(unit_id, [])
        if len(buf) < MIN_READINGS_TO_FIT:
            return
        X = np.array([[r["temperature"], r.get("humidity", 85.0)] for r in buf])
        clf = IsolationForest(contamination=0.05, random_state=42, n_estimators=100)
        clf.fit(X)
        self._unit_detectors[unit_id] = clf
        log.info("Fitted anomaly detector unit_id=%s on %d readings", unit_id, len(buf))

    # ── public: feed readings ─────────────────────────────────────

    def feed(self, unit_id: str, readings: List[Dict[str, Any]]) -> None:
        buf = self._unit_buffers.setdefault(unit_id, [])
        buf.extend(readings)
        if len(buf) > BUFFER_MAX:
            self._unit_buffers[unit_id] = buf[-BUFFER_MAX:]

        seen = self._unit_counts.get(unit_id, 0) + len(readings)
        self._unit_counts[unit_id] = seen

        has_model = unit_id in self._unit_detectors
        enough    = len(self._unit_buffers[unit_id]) >= MIN_READINGS_TO_FIT

        if not has_model and enough:
            self._fit_unit(unit_id)
        elif has_model and seen % REFIT_EVERY < len(readings):
            self._fit_unit(unit_id)

    # ── public: detect ────────────────────────────────────────────

    def detect(
        self,
        unit_id: str,
        readings: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        if not readings:
            return {"is_anomaly": False, "anomaly_score": 0.0, "anomalous_readings": []}

        clf = self._unit_detectors.get(unit_id, self._default)
        X   = np.array([[r["temperature"], r.get("humidity", 85.0)] for r in readings])

        scores      = clf.decision_function(X)
        predictions = clf.predict(X)

        anomaly_idx = [i for i, p in enumerate(predictions) if p == -1]
        anomalous_ts = [readings[i]["ts"] for i in anomaly_idx]

        avg_score  = float(np.mean(scores))
        normalized = max(0.0, min(1.0, 1.0 - (avg_score + 0.5)))

        return {
            "is_anomaly":          len(anomaly_idx) > 0,
            "anomaly_score":       round(normalized, 3),
            "anomalous_readings":  anomalous_ts,
        }

    # ── public: status ────────────────────────────────────────────

    def unit_status(self) -> Dict[str, Any]:
        return {
            uid: {
                "buffered_readings":  len(self._unit_buffers.get(uid, [])),
                "total_seen":         self._unit_counts.get(uid, 0),
                "has_unit_detector":  uid in self._unit_detectors,
            }
            for uid in self._unit_counts
        }
