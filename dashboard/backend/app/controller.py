"""Core of the backend: owns device state, actuator control, automation and logging.

Safety rules enforced here (never only in the frontend):
- Manual ON is rejected while an actuator is in automatic mode (no manual/auto conflicts).
- Every run has a bounded duration; the backend switches it off when it elapses and the
  duration is also sent to the device so it can enforce its own failsafe.
- Switching an actuator's mode stops any run in progress.
- Commands are refused while the device is offline; OFF is always accepted.
"""

import asyncio
import logging
import time
from dataclasses import dataclass

from pydantic import ValidationError

from .assessment import assess
from .config import DEVICE_TIMEOUT_S, MOTOR_MAX_RUN_S, PERSIST_INTERVAL_S, PUMP_MAX_RUN_S, RETENTION_DAYS
from .db import Database
from .devices.base import DeviceLink, DeviceUnavailable
from .hub import Hub
from .schemas import (
    ActuatorCommand,
    ActuatorStatus,
    Actuator,
    Assessment,
    AutomationSettings,
    DeviceStatus,
    Mode,
    Profile,
    Reading,
    Telemetry,
)

log = logging.getLogger("ecocom")

LABEL: dict[Actuator, str] = {"motor": "Motor", "pump": "Pump"}
MAX_RUN_S: dict[Actuator, int] = {"motor": MOTOR_MAX_RUN_S, "pump": PUMP_MAX_RUN_S}
SETTING_LABELS = {
    "pump.auto": "Pump automatic mode",
    "pump.moisture_threshold": "Moisture threshold (%)",
    "pump.run_s": "Pump run duration (s)",
    "pump.wait_min": "Pump wait after watering (min)",
    "motor.auto": "Automatic stirring",
    "motor.interval_min": "Stirring interval (min)",
    "motor.run_s": "Stirring duration (s)",
    "motor.stir_speed": "Stirring speed (PWM)",
    "motor.chop_speed": "Chopping speed (PWM)",
}
LEVEL_DEBOUNCE_READINGS = 5  # a sensor level must persist this many readings before it is logged
INVALID_LOG_INTERVAL_S = 60
RECONCILE_GRACE_S = 3  # ignore reported actuator states this soon after a command (in-flight telemetry)


class CommandError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


@dataclass
class _Run:
    on: bool = False
    trigger: Mode | None = None
    started_at: float | None = None
    ends_at: float | None = None
    profile: Profile | None = None


class Controller:
    def __init__(self, db: Database, hub: Hub, device: DeviceLink, source: str):
        self.db, self.hub, self.device, self.source = db, hub, device, source
        self.settings = self._load_settings()
        self.latest: Reading | None = None
        self.assessment: Assessment | None = None
        self.online = False
        self.last_seen: float | None = None
        self.runs: dict[Actuator, _Run] = {"motor": _Run(), "pump": _Run()}
        now = time.time()
        self._pump_next_eval = now
        self._motor_last_end = now
        self._last_persist = 0.0
        self._last_prune = 0.0
        self._last_invalid_log = 0.0
        self._logged_level = {"temperature": "normal", "moisture": "normal"}
        self._level_streak = {"temperature": 0, "moisture": 0}
        self._last_change: dict[Actuator, float] = {"motor": 0.0, "pump": 0.0}
        self._lock = asyncio.Lock()
        self._task: asyncio.Task | None = None

    def _load_settings(self) -> AutomationSettings:
        saved = self.db.get_json("automation_settings")
        try:
            return AutomationSettings.model_validate(saved) if saved else AutomationSettings()
        except ValidationError:
            log.warning("Stored automation settings are invalid; using defaults")
            return AutomationSettings()

    # --- lifecycle ------------------------------------------------------
    async def start(self) -> None:
        await self.log("system", "info", f"EcoCom backend started ({self.source} data source)")
        await self.device.start(self.handle_telemetry, self.handle_offline)
        self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
        async with self._lock:
            for name in self.runs:
                await self._stop(name, "backend shutting down")
        await self.device.stop()

    # --- state views ----------------------------------------------------
    def _actuator_status(self, name: Actuator) -> ActuatorStatus:
        run = self.runs[name]
        auto = getattr(self.settings, name).auto
        next_auto = None
        if auto and self.online and not run.on:
            if name == "pump":
                next_auto = self._pump_next_eval if self._pump_next_eval > time.time() else None
            else:
                next_auto = self._motor_last_end + self.settings.motor.interval_min * 60
        return ActuatorStatus(
            on=run.on,
            mode="auto" if auto else "manual",
            trigger=run.trigger,
            started_at=run.started_at,
            ends_at=run.ends_at,
            next_auto_at=next_auto,
            profile=run.profile,
        )

    def status(self) -> DeviceStatus:
        return DeviceStatus(
            online=self.online,
            source=self.source,  # type: ignore[arg-type]
            last_seen=self.last_seen,
            motor=self._actuator_status("motor"),
            pump=self._actuator_status("pump"),
        )

    def latest_payload(self) -> dict:
        return {
            "reading": self.latest.model_dump() if self.latest else None,
            "assessment": self.assessment.model_dump() if self.assessment else None,
        }

    def snapshot(self) -> dict:
        return {
            **self.latest_payload(),
            "status": self.status().model_dump(),
            "settings": self.settings.model_dump(),
        }

    async def _broadcast_status(self) -> None:
        await self.hub.broadcast("status", self.status().model_dump())

    async def log(self, category: str, level: str, message: str) -> None:
        entry = self.db.insert_log(time.time(), category, level, message)
        await self.hub.broadcast("log", entry)

    # --- device events --------------------------------------------------
    async def handle_telemetry(self, payload: object) -> None:
        try:
            data = Telemetry.model_validate(payload)
        except ValidationError as e:
            now = time.time()
            if now - self._last_invalid_log >= INVALID_LOG_INTERVAL_S:
                self._last_invalid_log = now
                await self.log("sensor", "error", f"Invalid telemetry rejected: {e.errors()[0]['msg']}")
            return
        async with self._lock:
            now = time.time()
            was_online = self.online
            self.online, self.last_seen = True, now
            if not was_online:
                await self.log("connection", "info", "ESP32 connected")
            self.latest = Reading(ts=now, temperature=data.temperature, moisture=data.moisture)
            self.assessment = assess(data.temperature, data.moisture)
            await self._log_level_changes()
            await self._reconcile(data, now)
            if now - self._last_persist >= PERSIST_INTERVAL_S:
                self._last_persist = now
                self.db.insert_reading(now, data.temperature, data.moisture)
            await self.hub.broadcast("reading", self.latest_payload())
            if not was_online:
                await self._broadcast_status()

    async def _log_level_changes(self) -> None:
        assert self.latest and self.assessment
        for key, unit in (("temperature", "°C"), ("moisture", "%")):
            level = getattr(self.assessment, key) or "unavailable"
            if level == self._logged_level[key]:
                self._level_streak[key] = 0
                continue
            self._level_streak[key] += 1
            if self._level_streak[key] < LEVEL_DEBOUNCE_READINGS:
                continue
            self._logged_level[key] = level
            self._level_streak[key] = 0
            value = getattr(self.latest, key)
            if level == "unavailable":
                text = f"{key.capitalize()} sensor not reporting"
            elif level == "normal":
                text = f"{key.capitalize()} back to normal: {value:.1f} {unit}"
            else:
                text = f"{key.capitalize()} {level}: {value:.1f} {unit}"
            severity = {"normal": "info", "warning": "warning", "critical": "error", "unavailable": "warning"}[level]
            await self.log("sensor", severity, text)

    async def _reconcile(self, data: Telemetry, now: float) -> None:
        """Keep backend state in line with what the device actually does (e.g. it refused a
        command or its failsafe stopped a run), and stop runs the backend did not request."""
        for name in self.runs:
            reported = getattr(data, name)
            if reported is None or now - self._last_change[name] < RECONCILE_GRACE_S:
                continue
            if self.runs[name].on and not reported:
                await self._stop(name, "device reported it is off")
            elif reported and not self.runs[name].on:
                self._last_change[name] = now
                await self.log(name, "warning", f"{LABEL[name]} running without a backend command; sending OFF")
                try:
                    await self.device.send_command(name, False, 0)
                except DeviceUnavailable as e:
                    await self.log(name, "error", f"{LABEL[name]} OFF command not delivered: {e}")

    async def handle_offline(self, reason: str) -> None:
        async with self._lock:
            await self._mark_offline(reason)

    async def _mark_offline(self, reason: str) -> None:
        if not self.online:
            return
        self.online = False
        await self.log("connection", "warning", f"ESP32 disconnected: {reason}")
        for name, run in self.runs.items():
            if run.on:
                self.runs[name] = _Run()
                await self.log(name, "warning", f"{LABEL[name]} assumed stopped: device offline (device failsafe)")
        await self._broadcast_status()

    # --- actuator control -----------------------------------------------
    async def _start(
        self, name: Actuator, duration_s: int, trigger: Mode, reason: str, profile: Profile | None = None
    ) -> None:
        if not self.online:
            raise CommandError(503, "ESP32 is offline")
        speed = None
        if name == "motor":
            profile = profile or "stir"
            speed = self.settings.motor.chop_speed if profile == "chop" else self.settings.motor.stir_speed
        try:
            await self.device.send_command(name, True, duration_s, speed=speed, profile=profile)
        except DeviceUnavailable as e:
            raise CommandError(503, str(e)) from e
        now = time.time()
        self.runs[name] = _Run(on=True, trigger=trigger, started_at=now, ends_at=now + duration_s, profile=profile)
        self._last_change[name] = now
        detail = f"{reason}, {profile}, speed {speed}" if name == "motor" else reason
        await self.log(name, "info", f"{LABEL[name]} ON for {duration_s} s ({detail})")
        await self._broadcast_status()

    async def _stop(self, name: Actuator, reason: str) -> None:
        run = self.runs[name]
        if not run.on:
            return
        try:
            await self.device.send_command(name, False, 0)
        except DeviceUnavailable as e:
            # The device's own duration failsafe still switches it off at ends_at.
            await self.log(name, "error", f"{LABEL[name]} stop command not delivered ({e}); relying on device failsafe")
        now = time.time()
        self.runs[name] = _Run()
        self._last_change[name] = now
        if name == "pump":
            self._pump_next_eval = now + self.settings.pump.wait_min * 60
        else:
            self._motor_last_end = now
        await self.log(name, "info", f"{LABEL[name]} OFF after {now - (run.started_at or now):.0f} s ({reason})")
        await self._broadcast_status()

    async def command(self, name: Actuator, cmd: ActuatorCommand) -> DeviceStatus:
        if cmd.profile is not None and name != "motor":
            raise CommandError(422, "Only the motor has work profiles")
        async with self._lock:
            if cmd.mode is not None:
                new = self.settings.model_copy(deep=True)
                getattr(new, name).auto = cmd.mode == "auto"
                await self._apply_settings(new)
            if cmd.action == "off":
                await self._stop(name, "stopped manually")
            elif cmd.action == "on":
                cfg = getattr(self.settings, name)
                if cfg.auto:
                    raise CommandError(
                        409, f"{LABEL[name]} is in automatic mode. Switch to manual mode to control it directly."
                    )
                if self.runs[name].on:
                    raise CommandError(409, f"{LABEL[name]} is already running")
                duration = cmd.duration_s or cfg.run_s
                if duration > MAX_RUN_S[name]:
                    raise CommandError(422, f"Duration exceeds the {MAX_RUN_S[name]} s safety limit")
                await self._start(name, duration, "manual", "manual", cmd.profile)
            return self.status()

    async def update_settings(self, new: AutomationSettings) -> AutomationSettings:
        async with self._lock:
            await self._apply_settings(new)
            return self.settings

    async def _apply_settings(self, new: AutomationSettings) -> None:
        old = self.settings
        changes = []
        for group in ("pump", "motor"):
            o, n = getattr(old, group), getattr(new, group)
            for field in type(n).model_fields:
                if getattr(o, field) != getattr(n, field):
                    changes.append(f"{SETTING_LABELS[f'{group}.{field}']}: {getattr(o, field)} → {getattr(n, field)}")
        if not changes:
            return
        now = time.time()
        for name in ("pump", "motor"):
            was_auto, is_auto = getattr(old, name).auto, getattr(new, name).auto
            if was_auto != is_auto:
                await self._stop(name, "mode changed")  # never carry a run across modes
                if is_auto and name == "pump":
                    self._pump_next_eval = now
                if is_auto and name == "motor":
                    self._motor_last_end = now
        self.settings = new
        self.db.put_json("automation_settings", new.model_dump())
        await self.log("config", "info", "Settings changed: " + "; ".join(changes))
        await self.hub.broadcast("settings", new.model_dump())
        await self._broadcast_status()

    # --- background loop ------------------------------------------------
    async def _loop(self) -> None:
        while True:
            await asyncio.sleep(1)
            try:
                await self.tick()
            except Exception:
                log.exception("Controller loop error")

    async def tick(self) -> None:
        """One pass of the watchdog, run-duration enforcement, automation and housekeeping."""
        async with self._lock:
            now = time.time()
            if self.online and self.last_seen and now - self.last_seen > DEVICE_TIMEOUT_S:
                await self._mark_offline(f"no telemetry for {DEVICE_TIMEOUT_S} s")
            for name, run in self.runs.items():
                if run.on and run.ends_at is not None and run.ends_at <= now:
                    await self._stop(name, "duration elapsed")
            if self.online:
                await self._automate(now)
        if now - self._last_prune >= 3600:
            self._last_prune = now
            self.db.prune(now - RETENTION_DAYS * 86400)

    async def _automate(self, now: float) -> None:
        pump = self.settings.pump
        if pump.auto and not self.runs["pump"].on and self.latest and now >= self._pump_next_eval:
            moisture = self.latest.moisture
            if moisture is not None and moisture < pump.moisture_threshold:  # no sensor -> never water
                try:
                    await self._start(
                        "pump", pump.run_s, "auto",
                        f"automatic: moisture {moisture:.1f}% below {pump.moisture_threshold:g}%",
                    )
                except CommandError as e:
                    self._pump_next_eval = now + 60
                    await self.log("pump", "error", f"Automatic watering failed: {e.message}")

        motor = self.settings.motor
        if motor.auto and not self.runs["motor"].on and now >= self._motor_last_end + motor.interval_min * 60:
            try:
                await self._start("motor", motor.run_s, "auto", "automatic stirring", "stir")
            except CommandError as e:
                self._motor_last_end = now - motor.interval_min * 60 + 60  # retry in a minute
                await self.log("motor", "error", f"Automatic stirring failed: {e.message}")
