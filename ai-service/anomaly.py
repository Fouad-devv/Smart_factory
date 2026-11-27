from sklearn.ensemble import IsolationForest
import numpy as np
from typing import List, Dict, Any


class AnomalyDetector:
    def __init__(self):
        self._model = IsolationForest(contamination=0.05, random_state=42, n_estimators=100)
        self._fitted = False
        # Pre-fit on synthetic normal cold chain data
        np.random.seed(42)
        normal_data = np.column_stack([
            np.random.normal(4.0, 0.3, 1000),   # temperature
            np.random.normal(85.0, 2.0, 1000),  # humidity
        ])
        self._model.fit(normal_data)
        self._fitted = True

    def detect(self, readings: List[Dict[str, Any]]) -> Dict[str, Any]:
        if not readings:
            return {"is_anomaly": False, "anomaly_score": 0.0, "anomalous_readings": []}

        X = np.array([[r["temperature"], r.get("humidity", 85.0)] for r in readings])
        scores = self._model.decision_function(X)   # higher = more normal
        predictions = self._model.predict(X)        # -1 = anomaly, 1 = normal

        anomaly_indices = [i for i, p in enumerate(predictions) if p == -1]
        anomalous_ts = [readings[i]["ts"] for i in anomaly_indices]

        # Anomaly score: normalized 0-1 (1 = most anomalous)
        avg_score = float(np.mean(scores))
        normalized = max(0.0, min(1.0, 1.0 - (avg_score + 0.5)))

        return {
            "is_anomaly": len(anomaly_indices) > 0,
            "anomaly_score": round(normalized, 3),
            "anomalous_readings": anomalous_ts,
        }
