from __future__ import annotations

import time
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from anomaly import AnomalyDetector
from predictor import TemperaturePredictor
from shelf_life import estimate_shelf_life

# ---------------------------------------------------------------------------
# Global model instances (loaded once at startup)
# ---------------------------------------------------------------------------

_predictor: Optional[TemperaturePredictor] = None
_detector: Optional[AnomalyDetector] = None
_startup_time: float = 0.0
_model_status: Dict[str, str] = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _predictor, _detector, _startup_time, _model_status
    _startup_time = time.time()

    try:
        _predictor = TemperaturePredictor()
        _model_status["temperature_predictor"] = "loaded"
    except Exception as exc:  # pragma: no cover
        _model_status["temperature_predictor"] = f"error: {exc}"

    try:
        _detector = AnomalyDetector()
        _model_status["anomaly_detector"] = "loaded"
    except Exception as exc:  # pragma: no cover
        _model_status["anomaly_detector"] = f"error: {exc}"

    _model_status["shelf_life_estimator"] = "loaded"  # pure-math, always ready

    yield  # application runs here

    # Shutdown: nothing to clean up for in-memory models
    _model_status.clear()


app = FastAPI(
    title="Cold Chain AI Service",
    description=(
        "Provides temperature prediction (LightGBM), anomaly detection "
        "(Isolation Forest), and shelf-life estimation (MKT / Q10) for "
        "cold-chain monitoring."
    ),
    version="1.0.0",
    lifespan=lifespan,
)


# ---------------------------------------------------------------------------
# Request / Response schemas
# ---------------------------------------------------------------------------


class TemperatureReading(BaseModel):
    ts: str = Field(..., description="ISO-8601 timestamp, e.g. '2024-01-15T10:30:00Z'")
    temperature: float = Field(..., description="Temperature in Celsius")
    humidity: float = Field(85.0, description="Relative humidity in %")


class PredictTemperatureRequest(BaseModel):
    unit_id: str = Field(..., description="Storage unit identifier")
    unit_code: str = Field(..., description="Human-readable unit code")
    readings: List[TemperatureReading] = Field(
        ..., min_length=1, description="Historical sensor readings (chronological order)"
    )
    horizon_minutes: int = Field(
        30, ge=1, le=1440, description="How far ahead to predict (minutes)"
    )


class PredictTemperatureResponse(BaseModel):
    predicted_temperature: float
    confidence: float
    model_used: str
    horizon_minutes: int
    unit_id: str


class AnomalyRequest(BaseModel):
    unit_id: str = Field(..., description="Storage unit identifier")
    readings: List[TemperatureReading] = Field(
        ..., min_length=1, description="Sensor readings to evaluate"
    )


class AnomalyResponse(BaseModel):
    is_anomaly: bool
    anomaly_score: float = Field(..., description="0 = normal, 1 = most anomalous")
    anomalous_readings: List[str] = Field(..., description="Timestamps of anomalous points")
    unit_id: str
    readings_evaluated: int


class TemperatureHistoryEntry(BaseModel):
    ts: str = Field(..., description="ISO-8601 timestamp")
    temperature: float = Field(..., description="Temperature in Celsius")
    duration_minutes: float = Field(5.0, description="Duration spent at this temperature (min)")


class ShelfLifeRequest(BaseModel):
    product_id: str = Field(..., description="Product / batch identifier")
    q10_factor: float = Field(
        2.0, ge=1.0, le=10.0,
        description="Q10 factor — reaction rate increase per 10°C rise",
    )
    nominal_temp: float = Field(
        4.0, description="Reference storage temperature in Celsius"
    )
    nominal_shelf_life_days: float = Field(
        ..., gt=0, description="Manufacturer-stated shelf life at nominal_temp (days)"
    )
    temperature_history: List[TemperatureHistoryEntry] = Field(
        ..., min_length=1, description="Chronological temperature exposure history"
    )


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
        raise HTTPException(status_code=503, detail="Temperature predictor not loaded")
    return _predictor


def _require_detector() -> AnomalyDetector:
    if _detector is None:
        raise HTTPException(status_code=503, detail="Anomaly detector not loaded")
    return _detector


def _readings_to_dicts(readings: List[TemperatureReading]) -> List[Dict[str, Any]]:
    return [r.model_dump() for r in readings]


def _history_to_dicts(entries: List[TemperatureHistoryEntry]) -> List[Dict[str, Any]]:
    return [e.model_dump() for e in entries]


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@app.post(
    "/predict/temperature",
    response_model=PredictTemperatureResponse,
    summary="Predict future temperature for a storage unit",
    tags=["Prediction"],
)
async def predict_temperature(request: PredictTemperatureRequest) -> PredictTemperatureResponse:
    """
    Uses a LightGBM model trained on cold-chain synthetic data to forecast the
    temperature `horizon_minutes` into the future based on recent readings.

    - Requires at least 1 reading; confidence is higher with 12+ readings.
    - Falls back to a drift estimate when fewer than 12 readings are provided.
    """
    predictor = _require_predictor()
    result = predictor.predict(
        readings=_readings_to_dicts(request.readings),
        horizon_minutes=request.horizon_minutes,
    )
    return PredictTemperatureResponse(
        **result,
        horizon_minutes=request.horizon_minutes,
        unit_id=request.unit_id,
    )


@app.post(
    "/detect/anomaly",
    response_model=AnomalyResponse,
    summary="Detect anomalous temperature/humidity readings",
    tags=["Anomaly Detection"],
)
async def detect_anomaly(request: AnomalyRequest) -> AnomalyResponse:
    """
    Runs an Isolation Forest model pre-fitted on typical cold-chain data
    (temperature ~4 °C, humidity ~85 %).

    Returns:
    - `is_anomaly`: True if any reading is classified as anomalous.
    - `anomaly_score`: Normalized 0–1 severity (1 = most anomalous).
    - `anomalous_readings`: List of timestamps that triggered the flag.
    """
    detector = _require_detector()
    result = detector.detect(readings=_readings_to_dicts(request.readings))
    return AnomalyResponse(
        **result,
        unit_id=request.unit_id,
        readings_evaluated=len(request.readings),
    )


@app.post(
    "/estimate/shelflife",
    response_model=ShelfLifeResponse,
    summary="Estimate remaining shelf life using MKT + Q10 model",
    tags=["Shelf Life"],
)
async def estimate_shelf_life_endpoint(request: ShelfLifeRequest) -> ShelfLifeResponse:
    """
    Computes the **Mean Kinetic Temperature** (MKT, Haynes equation) over the
    product's temperature exposure history, then applies the **Q10 degradation
    model** to convert elapsed time to an equivalent number of days at the
    nominal storage temperature.

    Returns remaining shelf life, days lost, and the effective degradation rate.
    """
    result = estimate_shelf_life(
        q10_factor=request.q10_factor,
        nominal_temp=request.nominal_temp,
        nominal_shelf_life_days=request.nominal_shelf_life_days,
        temperature_history=_history_to_dicts(request.temperature_history),
    )
    return ShelfLifeResponse(**result, product_id=request.product_id)


@app.get(
    "/models",
    response_model=ModelsResponse,
    summary="List loaded models and their status",
    tags=["Meta"],
)
async def list_models() -> ModelsResponse:
    """Returns information about all AI models managed by this service."""
    algorithm_map = {
        "temperature_predictor": "LightGBM (regression)",
        "anomaly_detector": "Isolation Forest",
        "shelf_life_estimator": "MKT / Q10 (deterministic)",
    }
    models = [
        ModelInfo(
            name=name,
            status=status,
            algorithm=algorithm_map.get(name, "unknown"),
        )
        for name, status in _model_status.items()
    ]
    return ModelsResponse(
        models=models,
        service_uptime_seconds=round(time.time() - _startup_time, 1),
    )


@app.get(
    "/health",
    response_model=HealthResponse,
    summary="Service health check",
    tags=["Meta"],
)
async def health_check() -> HealthResponse:
    """
    Returns HTTP 200 when the service is running.
    `models_ready` reflects how many models loaded without errors.
    """
    ready = sum(1 for s in _model_status.values() if s == "loaded")
    total = len(_model_status)
    return HealthResponse(
        status="healthy" if ready == total else "degraded",
        uptime_seconds=round(time.time() - _startup_time, 1),
        models_ready=ready,
        models_total=total,
    )
