import numpy as np
from dataclasses import dataclass, field
from typing import Optional
from enum import Enum

class FailureScenario(str, Enum):
    NONE = "none"
    DOOR_LEFT_OPEN = "door_left_open"
    COMPRESSOR_FAILURE = "compressor_failure"
    COMPRESSOR_DEGRADATION = "compressor_degradation"
    SENSOR_STUCK = "sensor_stuck"
    SENSOR_SPIKE = "sensor_spike"
    POWER_CUT = "power_cut"

@dataclass
class UnitPhysics:
    unit_code: str
    site: str
    sensor_code: str
    target_temp: float          # °C setpoint
    ambient_temp: float = 22.0  # °C ambient
    current_temp: float = None  # °C, initialized to target_temp

    # Physics constants
    k_froid: float = 0.15       # cooling efficiency
    k_fuite: float = 0.02       # heat leakage rate
    k_porte: float = 0.08       # heat from open door

    # State
    door_open: bool = False
    failure: FailureScenario = FailureScenario.NONE
    failure_remaining_steps: int = 0
    compressor_on: bool = False
    degradation_minutes: float = 0.0
    stuck_value: Optional[float] = None

    def __post_init__(self):
        if self.current_temp is None:
            self.current_temp = self.target_temp + np.random.normal(0, 0.1)

    def step(self, dt_minutes: float = 1.0) -> dict:
        """Advance simulation by dt_minutes. Returns sensor reading dict."""

        # The thermostat commands a cooling cycle independently of the fault scenario.
        if self.current_temp >= self.target_temp + 0.6:
            self.compressor_on = True
        elif self.current_temp <= self.target_temp - 0.2:
            self.compressor_on = False
        running = self.compressor_on and self.failure not in (
            FailureScenario.COMPRESSOR_FAILURE, FailureScenario.POWER_CUT)
        door_open = self.door_open or self.failure == FailureScenario.DOOR_LEFT_OPEN
        efficiency = 1.0
        if self.failure == FailureScenario.COMPRESSOR_DEGRADATION:
            self.degradation_minutes += dt_minutes
            efficiency = max(0.12, 0.75 - self.degradation_minutes / 120)

        rated_cooling = self.k_fuite * (22 - self.target_temp) + 2 * self.k_froid
        heat_gain = (self.k_fuite + self.k_porte * door_open) * (self.ambient_temp - self.current_temp)
        dT = (heat_gain - rated_cooling * efficiency * running) * dt_minutes + np.random.normal(0, 0.05)
        self.current_temp += dT

        # Sensor reading (may be faked by failure scenario)
        if self.failure == FailureScenario.SENSOR_STUCK:
            if self.stuck_value is None:
                self.stuck_value = self.current_temp
            reported_temp = self.stuck_value
        elif self.failure == FailureScenario.SENSOR_SPIKE and self.failure_remaining_steps % 4 == 1:
            # Leave normal samples between spikes so the scenario models isolated bad measurements.
            reported_temp = self.current_temp + np.random.choice([-1, 1]) * np.random.uniform(5, 15)
        else:
            reported_temp = self.current_temp

        # Countdown failure duration
        if self.failure_remaining_steps > 0:
            self.failure_remaining_steps -= 1
            if self.failure_remaining_steps == 0:
                self.failure = FailureScenario.NONE
                self.stuck_value = None
                self.door_open = False

        humidity = 85.0 + np.random.normal(0, 1.0)  # typical cold storage humidity

        return {
            "temperature": round(reported_temp, 2),
            "humidity": round(np.clip(humidity, 70, 95), 1),
            "actual_temp": round(self.current_temp, 2),
            "door_open": door_open,
            "compressor_on": running,
            "ambient_temp": self.ambient_temp,
            "failure": self.failure.value
        }

    def trigger_failure(self, scenario: FailureScenario, duration_steps: int = 30):
        self.degradation_minutes = 0.0
        self.door_open = scenario == FailureScenario.DOOR_LEFT_OPEN
        self.failure = scenario
        self.failure_remaining_steps = duration_steps

# 7 cold units across 2 sites
def create_default_units() -> list[UnitPhysics]:
    return [
        UnitPhysics("CF-A", "site-casablanca", "SEN-100", target_temp=5.0, k_froid=0.30),
        UnitPhysics("CF-B", "site-casablanca", "SEN-101", target_temp=5.0, k_froid=0.30),
        UnitPhysics("UNIT-003", "site-casablanca", "SEN-102", target_temp=-18.0, k_froid=0.12, ambient_temp=22.0),
        UnitPhysics("UNIT-004", "site-casablanca", "SEN-103", target_temp=15.0, k_froid=0.10),
        UnitPhysics("UNIT-005", "site-rabat", "SEN-104", target_temp=4.0,  k_froid=0.17),
        UnitPhysics("UNIT-006", "site-rabat", "SEN-105", target_temp=-18.0, k_froid=0.11, ambient_temp=22.0),
        UnitPhysics("T-03", "casa", "SEN-106", target_temp=5.0, current_temp=6.0, k_froid=0.30),
    ]
