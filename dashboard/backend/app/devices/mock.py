"""Simulated EcoCom device: produces realistic compost telemetry and reacts to commands."""

import asyncio
import math
import random
import time

from ..config import MOTOR_MAX_RUN_S, PUMP_MAX_RUN_S
from ..db import Database
from ..schemas import Actuator, Profile
from .base import DeviceLink, DeviceUnavailable, OfflineHandler, TelemetryHandler

TICK_S = 2.0
EVAPORATION_PER_S = 0.003  # % moisture lost per second
PUMP_GAIN_PER_S = 0.6  # % moisture added per second of watering
DROPOUT_CHANCE_PER_TICK = TICK_S / 1800  # roughly one simulated connection drop every 30 min


def _temperature_target(ts: float) -> float:
    # Thermophilic phase with a slow 6-hour oscillation.
    return 56 + 6 * math.sin(2 * math.pi * ts / (6 * 3600))


class MockDevice(DeviceLink):
    def __init__(self, temperature: float, moisture: float, dropouts: bool):
        self.temperature = temperature
        self.moisture = moisture
        self.dropouts = dropouts
        self._off_at: dict[Actuator, float | None] = {"motor": None, "pump": None}
        self._dropout_until = 0.0
        self._task: asyncio.Task | None = None

    def _running(self, actuator: Actuator, now: float) -> bool:
        off_at = self._off_at[actuator]
        return off_at is not None and now < off_at

    async def start(self, on_telemetry: TelemetryHandler, on_offline: OfflineHandler) -> None:
        self._task = asyncio.create_task(self._run(on_telemetry))

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()

    async def send_command(
        self, actuator: Actuator, on: bool, duration_s: int, speed: int | None = None, profile: Profile | None = None
    ) -> None:
        if time.time() < self._dropout_until:
            raise DeviceUnavailable("Device is not responding (simulated connection loss)")
        limit = MOTOR_MAX_RUN_S if actuator == "motor" else PUMP_MAX_RUN_S
        # Device-level failsafe: never run longer than the hardware limit.
        self._off_at[actuator] = time.time() + min(duration_s, limit) if on else None

    async def _run(self, on_telemetry: TelemetryHandler) -> None:
        while True:
            await asyncio.sleep(TICK_S)
            now = time.time()
            if now < self._dropout_until:
                continue
            if self.dropouts and random.random() < DROPOUT_CHANCE_PER_TICK:
                self._dropout_until = now + random.uniform(25, 45)
                self._off_at = {"motor": None, "pump": None}  # device stops actuators when link drops
                continue
            self._step(now)
            await on_telemetry({
                "temperature": round(self.temperature, 2),
                "moisture": round(self.moisture, 2),
                "motor": self._running("motor", now),
                "pump": self._running("pump", now),
            })

    def _step(self, now: float) -> None:
        self.temperature += (_temperature_target(now) - self.temperature) * 0.01 + random.gauss(0, 0.06)
        if self._running("motor", now):
            self.temperature -= 0.12  # turning releases heat
        self.moisture -= EVAPORATION_PER_S * TICK_S + random.gauss(0, 0.03)
        if self._running("pump", now):
            self.moisture += PUMP_GAIN_PER_S * TICK_S
        self.moisture = min(max(self.moisture, 0), 100)


def seed_history(db: Database, days: int = 7) -> tuple[float, float]:
    """Fill an empty database with a week of plausible history so charts are meaningful on first run.
    Returns the final (temperature, moisture) so the live simulation continues seamlessly."""
    rng = random.Random(42)
    now = time.time()
    ts = now - days * 86400
    temp, moist = 32.0, 55.0
    last_pump = last_motor = ts
    readings: list[tuple[float, float, float]] = []
    logs: list[tuple[float, str, str, str]] = [(ts, "system", "info", "EcoCom started (simulated history)")]
    while ts < now - 60:
        warmup = min(1.0, (ts - (now - days * 86400)) / (2 * 86400))  # compost heats up over the first 2 days
        target = 30 + warmup * (_temperature_target(ts) - 30)
        temp += (target - temp) * 0.1 + rng.gauss(0, 0.3)
        moist -= EVAPORATION_PER_S * 60 + rng.gauss(0, 0.1)
        if moist < 40 and ts - last_pump >= 15 * 60:
            moist += PUMP_GAIN_PER_S * 10
            last_pump = ts
            logs.append((ts, "pump", "info", "Pump ON for 10 s (automatic: moisture below 40%)"))
            logs.append((ts + 10, "pump", "info", "Pump OFF after 10 s"))
        if ts - last_motor >= 120 * 60:
            temp -= 1.5
            last_motor = ts
            logs.append((ts, "motor", "info", "Motor ON for 60 s (automatic stirring)"))
            logs.append((ts + 60, "motor", "info", "Motor OFF after 60 s"))
        if rng.random() < 1 / 1440:
            logs.append((ts, "connection", "warning", "ESP32 disconnected: no telemetry for 20 s"))
            logs.append((ts + 40, "connection", "info", "ESP32 connected"))
        readings.append((ts, round(temp, 2), round(moist, 2)))
        ts += 60
    db.insert_readings(readings)
    db.insert_logs(logs)
    return temp, moist
