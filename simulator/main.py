import logging
import json
import os
import threading
import time
from datetime import datetime, timedelta, timezone
from typing import Dict, List
from urllib.request import urlopen

import paho.mqtt.client as mqtt
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from physics import UnitPhysics, FailureScenario, create_default_units

app = FastAPI(title="Cold Chain Simulator", version="1.0.0")

# Deterministic sensor noise for repeatable acceptance tests.
if os.getenv("SIMULATOR_SEED"):
    import numpy as np
    np.random.seed(int(os.environ["SIMULATOR_SEED"]))

# Global state
default_units = {u.unit_code: u for u in create_default_units()}
units: Dict[str, UnitPhysics] = {}
publish_interval = int(os.getenv("PUBLISH_INTERVAL_SECONDS", "30"))  # 30s between readings

seed_sensors = ",".join(unit.sensor_code for unit in default_units.values())
inventory_url = os.getenv("CORE_URL", "http://core:8081").rstrip("/") + f"/internal/simulator/sensors?seedSensors={seed_sensors}"


def discover_units():
    """Reconcile durable sensor registrations without delaying MQTT publication."""
    global units
    while True:
        try:
            with urlopen(inventory_url, timeout=3) as response:
                probes = json.load(response)
            current = units
            updated = {}
            for probe in probes:
                code = probe["unitCode"]
                if code in default_units:
                    updated[code] = default_units[code]
                    continue
                previous = current.get(code)
                if previous and previous.sensor_code == probe["sensorCode"]:
                    updated[code] = previous
                else:
                    updated[code] = UnitPhysics(code, probe["site"], probe["sensorCode"], probe["targetTemp"])
            # Swap the snapshot so a publish cycle never observes a partially updated inventory.
            units = updated
        except (OSError, ValueError, KeyError) as error:
            logging.warning("Could not refresh simulator sensor inventory: %s", error)
        time.sleep(5)


# MQTT client
mqtt_host = os.getenv("MQTT_HOST", "localhost")
mqtt_port = int(os.getenv("MQTT_PORT", "1883"))
mqtt_user = os.getenv("MQTT_SIM_USER", "simulator")
mqtt_pass = os.getenv("MQTT_SIM_PASS", "simulator")

client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="simulator-01")
client.username_pw_set(mqtt_user, mqtt_pass)

def on_connect(c, userdata, flags, reason_code, properties):
    if reason_code == 0:
        print(f"[MQTT] Connected to {mqtt_host}:{mqtt_port}")
    else:
        print(f"[MQTT] Connection failed: {reason_code}")

client.on_connect = on_connect

def connect_mqtt():
    while True:
        try:
            client.connect(mqtt_host, mqtt_port, keepalive=60)
            client.loop_start()
            return
        except Exception as e:
            print(f"[MQTT] Connection error: {e}, retrying in 5s")
            time.sleep(5)

def publish_loop():
    """Background thread: step each unit and publish telemetry."""
    connect_mqtt()

    step_seconds = int(os.getenv("SIMULATION_STEP_SECONDS", str(publish_interval)))
    # Test runs may accelerate physics and event time together.
    epoch = datetime.now(timezone.utc)
    step = 0
    while True:
        event_time = epoch + timedelta(seconds=step * step_seconds)
        step += 1
        for unit_code, unit in units.items():
            scenario = unit.failure
            fault = scenario == FailureScenario.COMPRESSOR_FAILURE
            reading = unit.step(dt_minutes=step_seconds / 60.0)
            if scenario == FailureScenario.POWER_CUT:
                continue
            payload = {
                "sensor_id": unit.sensor_code,
                "temperature": reading["temperature"],
                "humidity": reading["humidity"],
                "timestamp": event_time.isoformat(),
                "compressor_fault": fault,
                "compressor_on": reading["compressor_on"],
                "door_open": reading["door_open"],
                "ambient_temp": reading["ambient_temp"],
                "sensor_fault": scenario == FailureScenario.SENSOR_STUCK,
                "unit_code": unit_code,
                "site": unit.site
            }
            topic = f"coldchain/{unit.site}/{unit_code}/telemetry"
            client.publish(topic, json.dumps(payload), qos=1)
            if unit_code in ("CF-A", "CF-B"):
                # Both probes observe the same room. Sensor-only failures affect the primary.
                secondary = dict(payload, sensor_id=f"SEN-{unit_code}-2",
                                 temperature=round(reading["actual_temp"] + 0.1, 2), sensor_fault=False)
                client.publish(topic, json.dumps(secondary), qos=1)
            print(f"[SIM] {topic} → {reading['temperature']}°C (actual: {reading['actual_temp']}°C)")

        time.sleep(publish_interval)

# Start publish loop in background thread
_thread = threading.Thread(target=publish_loop, daemon=True)
_thread.start()
threading.Thread(target=discover_units, daemon=True).start()


# ── REST API ──────────────────────────────────────────────────────────────────

class ScenarioRequest(BaseModel):
    unit_code: str
    scenario: FailureScenario
    duration_steps: int = 30

class UnitStatus(BaseModel):
    unit_code: str
    site: str
    current_temp: float
    target_temp: float
    failure: str
    door_open: bool

@app.get("/health")
def health():
    return {"status": "ok", "units": len(units)}

@app.get("/units", response_model=List[UnitStatus])
def list_units():
    return [
        UnitStatus(
            unit_code=u.unit_code,
            site=u.site,
            current_temp=round(u.current_temp, 2),
            target_temp=u.target_temp,
            failure=u.failure.value,
            door_open=u.door_open
        )
        for u in units.values()
    ]

@app.post("/scenarios")
def trigger_scenario(req: ScenarioRequest):
    unit = units.get(req.unit_code)
    if not unit:
        raise HTTPException(404, f"Unit {req.unit_code} not found")
    unit.trigger_failure(req.scenario, req.duration_steps)
    return {"message": f"Scenario {req.scenario} triggered on {req.unit_code} for {req.duration_steps} steps"}

@app.delete("/scenarios/{unit_code}")
def clear_scenario(unit_code: str):
    unit = units.get(unit_code)
    if not unit:
        raise HTTPException(404, f"Unit {unit_code} not found")
    unit.failure = FailureScenario.NONE
    unit.failure_remaining_steps = 0
    unit.door_open = False
    unit.stuck_value = None
    return {"message": f"Scenario cleared on {unit_code}"}
