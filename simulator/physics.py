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
    stuck_value: Optional[float] = None

    def __post_init__(self):
        if self.current_temp is None:
            self.current_temp = self.target_temp + np.random.normal(0, 0.1)

    def step(self, dt_minutes: float = 1.0) -> dict:
        """Advance simulation by dt_minutes. Returns sensor reading dict."""

        # Effective cooling power based on failure scenario
        effective_k_froid = self.k_froid
        effective_target = self.target_temp

        if self.failure == FailureScenario.COMPRESSOR_FAILURE or self.failure == FailureScenario.POWER_CUT:
            effective_k_froid = 0.0  # no cooling
        elif self.failure == FailureScenario.COMPRESSOR_DEGRADATION:
            effective_k_froid = self.k_froid * 0.3  # 70% degraded

        # Door state affects heat leakage
        door_factor = 1.0 if self.door_open else 0.0
        if self.failure == FailureScenario.DOOR_LEFT_OPEN:
            door_factor = 1.0

        # Newton's cooling law:
        # dT/dt = k_froid*(T_target - T) + k_fuite*(T_ambient - T) + k_porte*door_factor*(T_ambient - T) + noise
        dT = (
            effective_k_froid * (effective_target - self.current_temp) +
            self.k_fuite * (self.ambient_temp - self.current_temp) +
            self.k_porte * door_factor * (self.ambient_temp - self.current_temp)
        ) * dt_minutes + np.random.normal(0, 0.05)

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
            "door_open": self.door_open or self.failure == FailureScenario.DOOR_LEFT_OPEN,
            "failure": self.failure.value
        }

    def trigger_failure(self, scenario: FailureScenario, duration_steps: int = 30):
        self.failure = scenario
        self.failure_remaining_steps = duration_steps
        if scenario == FailureScenario.DOOR_LEFT_OPEN:
            self.door_open = True

# 7 cold units across 2 sites
def create_default_units() -> list[UnitPhysics]:
    return [
        UnitPhysics("CF-A", "site-casablanca", target_temp=5.0, k_froid=0.30),
        UnitPhysics("CF-B", "site-casablanca", target_temp=5.0, k_froid=0.30),
        UnitPhysics("UNIT-003", "site-casablanca", target_temp=-18.0, k_froid=0.12, ambient_temp=22.0),
        UnitPhysics("UNIT-004", "site-casablanca", target_temp=15.0, k_froid=0.10),
        UnitPhysics("UNIT-005", "site-rabat",      target_temp=4.0,  k_froid=0.17),
        UnitPhysics("UNIT-006", "site-rabat",      target_temp=-18.0, k_froid=0.11, ambient_temp=22.0),
        UnitPhysics("T-03", "casa", target_temp=5.0, current_temp=6.0, k_froid=0.30),
    ]
