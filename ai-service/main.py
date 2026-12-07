from __future__ import annotations

import time
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from compressor import CompressorMonitor
from breach import estimate_breach
from anomaly import AnomalyDetector
from predictor import TemperaturePredictor
from shelf_life import estimate_shelf_life

# ---------------------------------------------------------------------------
# Global model instances
# ---------------------------------------------------------------------------

_predictor: Optional[TemperaturePredictor] = None
_compressor: Optional[CompressorMonitor] = None
_detector:  Optional[AnomalyDetector]      = None
_startup_time: float = 0.0
_model_status: Dict[str, str] = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _predictor, _detector, _compressor, _startup_time, _model_status
    _compressor = CompressorMonitor()
    _startup_time = time.time()

    try:
        _predictor = TemperaturePredictor()
        _model_status["temperature_predictor"] = "loaded"
    except Exception as exc:
        _model_status["temperature_predictor"] = f"error: {exc}"

    try:
        _detector = AnomalyDetector()
        _model_status["anomaly_detector"] = "loaded"
    except Exception as exc:
        _model_status["anomaly_detector"] = f"error: {exc}"

    _model_status["shelf_life_estimator"] = "loaded"

    yield

    _model_status.clear()


app = FastAPI(
    title="Cold Chain AI Service",
    description=(
        "Temperature prediction (LightGBM), anomaly detection (Isolation Forest), "
        "and shelf-life estimation (MKT/Q10). Models auto-retrain per unit as "
        "real readings accumulate."
    ),
    version="2.0.0",
    lifespan=lifespan,
)


# ---------------------------------------------------------------------------
# Request / Response schemas
# ---------------------------------------------------------------------------


class TemperatureReading(BaseModel):
    ts: str = Field(..., description="ISO-8601 timestamp")
    temperature: float
    humidity: float = 85.0
    compressor_on: Optional[bool] = None
    door_open: Optional[bool] = None


class PredictTemperatureRequest(BaseModel):
    unit_id: str
    unit_code: str
    readings: List[TemperatureReading] = Field(..., min_length=1)
    min_temp: Optional[float] = None
    max_temp: Optional[float] = None
    setpoint: Optional[float] = None
    horizon_minutes: int = Field(30, ge=1, le=1440)


class PredictTemperatureResponse(BaseModel):
    breach_probability: float = 0.0
    eta_breach: Optional[str] = None
    predicted_temperature: float
    confidence: float
    model_used: str
    horizon_minutes: int
    unit_id: str


class AnomalyRequest(BaseModel):
    unit_id: str
    readings: List[TemperatureReading] = Field(..., min_length=1)


class AnomalyResponse(BaseModel):
    is_anomaly: bool
    anomaly_score: float
    anomalous_readings: List[str]
    unit_id: str
    readings_evaluated: int
    diagnosis: Optional[str] = None


class TemperatureHistoryEntry(BaseModel):
    ts: str
    temperature: float
    duration_minutes: float = 5.0


class ShelfLifeRequest(BaseModel):
    product_id: str
    q10_factor: float = Field(2.0, ge=1.0, le=10.0)
    nominal_temp: float = 4.0
    nominal_shelf_life_days: float = Field(..., gt=0)
    temperature_history: List[TemperatureHistoryEntry] = Field(..., min_length=1)


class ShelfLifeResponse(BaseModel):
    remaining_life_days: float
    mkt_celsius: float
    shelf_life_lost_days: float
    effective_days_consumed: float
    relative_degradation_rate: float
    product_id: str


class ModelInfo(BaseModel):
    name: str
    status: str
    algorithm: str


class ModelsResponse(BaseModel):
    models: List[ModelInfo]
    service_uptime_seconds: float


class UnitModelStatus(BaseModel):
    unit_id: str
    buffered_readings: int
    total_seen: int
    has_unit_model: bool
    has_unit_detector: bool


class HealthResponse(BaseModel):
    status: str
    uptime_seconds: float
    models_ready: int
    models_total: int


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _require_predictor() -> TemperaturePredictor:
    if _predictor is None:
        raise HTTPException(503, "Temperature predictor not loaded")
    return _predictor


def _require_detector() -> AnomalyDetector:
    if _detector is None:
        raise HTTPException(503, "Anomaly detector not loaded")
    return _detector


def _readings_to_dicts(readings: List[TemperatureReading]) -> List[Dict[str, Any]]:
    return [r.model_dump() for r in readings]


def _history_to_dicts(entries: List[TemperatureHistoryEntry]) -> List[Dict[str, Any]]:
    return [e.model_dump() for e in entries]


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@app.post("/predict/temperature", response_model=PredictTemperatureResponse, tags=["Prediction"])
async def predict_temperature(request: PredictTemperatureRequest) -> PredictTemperatureResponse:
    predictor = _require_predictor()
    rd = _readings_to_dicts(request.readings)

    # Feed readings into per-unit buffers for both predictor and anomaly detector
    predictor.feed(request.unit_id, rd)
    _require_detector().feed(request.unit_id, rd)

    result = predictor.predict(
        unit_id=request.unit_id,
        readings=rd,
        horizon_minutes=request.horizon_minutes,
    )
    if request.min_temp is not None and request.max_temp is not None:
        result.update(estimate_breach(rd, request.min_temp, request.max_temp, request.horizon_minutes, request.setpoint))
    return PredictTemperatureResponse(
        **result,
        horizon_minutes=request.horizon_minutes,
        unit_id=request.unit_id,
    )


@app.post("/detect/anomaly", response_model=AnomalyResponse, tags=["Anomaly Detection"])
async def detect_anomaly(request: AnomalyRequest) -> AnomalyResponse:
    detector = _require_detector()
    rd = _readings_to_dicts(request.readings)

    if any(r["compressor_on"] is not None for r in rd):
        diagnosis, score = _compressor.assess(rd)
        degraded = diagnosis == "compressor_degradation"
        return AnomalyResponse(is_anomaly=degraded, diagnosis=diagnosis, anomaly_score=score,
                               anomalous_readings=[rd[-1]["ts"]] if degraded else [],
                               unit_id=request.unit_id, readings_evaluated=len(rd))

    # Feed readings into per-unit buffer — triggers refitting when enough data
    detector.feed(request.unit_id, rd)

    result = detector.detect(unit_id=request.unit_id, readings=rd)
    return AnomalyResponse(
        **result,
        unit_id=request.unit_id,
        readings_evaluated=len(request.readings),
    )


@app.post("/estimate/shelflife", response_model=ShelfLifeResponse, tags=["Shelf Life"])
async def estimate_shelf_life_endpoint(request: ShelfLifeRequest) -> ShelfLifeResponse:
    result = estimate_shelf_life(
        q10_factor=request.q10_factor,
        nominal_temp=request.nominal_temp,
        nominal_shelf_life_days=request.nominal_shelf_life_days,
        temperature_history=_history_to_dicts(request.temperature_history),
    )
    return ShelfLifeResponse(**result, product_id=request.product_id)


@app.get("/models", response_model=ModelsResponse, tags=["Meta"])
async def list_models() -> ModelsResponse:
    algorithm_map = {
        "temperature_predictor": "LightGBM (regression, per-unit auto-retrain)",
        "anomaly_detector":      "Isolation Forest (per-unit auto-refit)",
        "shelf_life_estimator":  "MKT / Q10 (deterministic)",
    }
    models = [
        ModelInfo(name=name, status=status, algorithm=algorithm_map.get(name, "unknown"))
        for name, status in _model_status.items()
    ]
    return ModelsResponse(models=models, service_uptime_seconds=round(time.time() - _startup_time, 1))


@app.get("/models/units", response_model=List[UnitModelStatus], tags=["Meta"])
async def unit_model_status() -> List[UnitModelStatus]:
    """Shows per-unit training progress for predictor and anomaly detector."""
    predictor = _require_predictor()
    detector  = _require_detector()

    pred_status = predictor.unit_status()
    anom_status = detector.unit_status()
    all_units   = set(pred_status) | set(anom_status)

    return [
        UnitModelStatus(
            unit_id=uid,
            buffered_readings=pred_status.get(uid, {}).get("buffered_readings", 0),
            total_seen=pred_status.get(uid, {}).get("total_seen", 0),
            has_unit_model=pred_status.get(uid, {}).get("has_unit_model", False),
            has_unit_detector=anom_status.get(uid, {}).get("has_unit_detector", False),
        )
        for uid in sorted(all_units)
    ]


@app.get("/health", response_model=HealthResponse, tags=["Meta"])
async def health_check() -> HealthResponse:
    ready = sum(1 for s in _model_status.values() if s == "loaded")
    total = len(_model_status)
    return HealthResponse(
        status="healthy" if ready == total else "degraded",
        uptime_seconds=round(time.time() - _startup_time, 1),
        models_ready=ready,
        models_total=total,
    )
