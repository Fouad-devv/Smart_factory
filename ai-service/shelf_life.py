import math
from typing import List, Dict, Any

R = 8.314         # J/(mol·K)
DELTA_H = 83144.0  # J/mol (~activation energy for typical biologics, 100 × R × 1000 K)


def celsius_to_kelvin(c: float) -> float:
    return c + 273.15


def compute_mkt(temperature_history: List[Dict[str, Any]]) -> float:
    """
    Mean Kinetic Temperature (MKT) using the Haynes equation:
        T_MKT = (ΔH/R) / (-ln(1/n × Σ exp(-ΔH/(R×Ti))))
    Returns MKT in Celsius.
    """
    if not temperature_history:
        return 25.0

    n = len(temperature_history)
    sum_exp = sum(
        math.exp(-DELTA_H / (R * celsius_to_kelvin(entry["temperature"])))
        for entry in temperature_history
    )

    if sum_exp <= 0:
        return 25.0

    mkt_kelvin = (DELTA_H / R) / (-math.log(sum_exp / n))
    return round(mkt_kelvin - 273.15, 2)


def estimate_shelf_life(
    q10_factor: float,
    nominal_temp: float,
    nominal_shelf_life_days: float,
    temperature_history: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Estimate remaining shelf life using Q10 degradation model.
    Q10 = rate of reaction increase per 10°C rise.
    Degradation rate ratio: k_T / k_ref = Q10^((T - T_ref) / 10)
    """
    mkt = compute_mkt(temperature_history)

    # Total elapsed time in hours
    total_time_hours = sum(
        entry.get("duration_minutes", 5) / 60.0 for entry in temperature_history
    )

    # Relative degradation rate at MKT vs nominal
    relative_rate = q10_factor ** ((mkt - nominal_temp) / 10.0)

    # Equivalent time at nominal conditions
    effective_days_consumed = (total_time_hours / 24.0) * relative_rate

    shelf_life_lost = round(effective_days_consumed - (total_time_hours / 24.0), 2)
    shelf_life_lost = max(0.0, shelf_life_lost)

    remaining = max(0.0, nominal_shelf_life_days - effective_days_consumed)

    return {
        "remaining_life_days": round(remaining, 2),
        "mkt_celsius": mkt,
        "shelf_life_lost_days": shelf_life_lost,
        "effective_days_consumed": round(effective_days_consumed, 2),
        "relative_degradation_rate": round(relative_rate, 3),
    }
