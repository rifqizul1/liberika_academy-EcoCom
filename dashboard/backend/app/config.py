"""Runtime configuration, read from environment variables (see README)."""

import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST = BACKEND_DIR.parent / "frontend" / "dist"

DATA_SOURCE = os.getenv("ECOCOM_DATA_SOURCE", "mock").strip().lower()
if DATA_SOURCE not in ("mock", "mqtt"):
    raise SystemExit(f"ECOCOM_DATA_SOURCE must be 'mock' or 'mqtt', got {DATA_SOURCE!r}")

DB_PATH = Path(os.getenv("ECOCOM_DB_PATH", BACKEND_DIR / "ecocom.db"))

MQTT_HOST = os.getenv("ECOCOM_MQTT_HOST", "localhost")
MQTT_PORT = int(os.getenv("ECOCOM_MQTT_PORT", "1883"))
MQTT_USERNAME = os.getenv("ECOCOM_MQTT_USERNAME") or None
MQTT_PASSWORD = os.getenv("ECOCOM_MQTT_PASSWORD") or None
MQTT_TOPIC_PREFIX = os.getenv("ECOCOM_MQTT_PREFIX", "ecocom/composter-1").rstrip("/")

# Simulate occasional ESP32 connection drops in mock mode.
MOCK_DROPOUTS = os.getenv("ECOCOM_MOCK_DROPOUTS", "1") == "1"

# Device is considered offline when no telemetry arrives for this long.
DEVICE_TIMEOUT_S = 20
# Live readings are pushed to the dashboard immediately but stored at most this often.
PERSIST_INTERVAL_S = 10
RETENTION_DAYS = 30

# Hard safety limits for a single actuator run (enforced by backend and sent to the device).
MOTOR_MAX_RUN_S = 600
PUMP_MAX_RUN_S = 60
