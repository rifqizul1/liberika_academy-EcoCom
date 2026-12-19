"""API data models (the contract shared with the React dashboard)."""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

from .config import MOTOR_MAX_RUN_S, PUMP_MAX_RUN_S

Actuator = Literal["motor", "pump"]
Mode = Literal["auto", "manual"]
Profile = Literal["stir", "chop"]  # motor work profile; the blade is swapped by hand
Level = Literal["normal", "warning", "critical"]
LogCategory = Literal["sensor", "motor", "pump", "config", "connection", "system"]
LogLevel = Literal["info", "warning", "error"]


class Telemetry(BaseModel):
    """Sensor payload as sent by the device. Ranges reject obviously broken sensor values.
    A missing/null value means that sensor is not fitted or currently failing."""

    temperature: float | None = Field(None, ge=-20, le=100)
    moisture: float | None = Field(None, ge=0, le=100)
    # Actual actuator states as reported by the device (optional).
    motor: bool | None = None
    pump: bool | None = None


class Reading(BaseModel):
    ts: float
    temperature: float | None
    moisture: float | None


class Assessment(BaseModel):
    temperature: Level | None  # None = no value from this sensor
    moisture: Level | None
    overall: Level
    summary: str


class ActuatorStatus(BaseModel):
    on: bool
    mode: Mode
    trigger: Mode | None  # who started the current run
    started_at: float | None
    ends_at: float | None
    next_auto_at: float | None  # next scheduled automatic run/evaluation
    profile: Profile | None = None  # motor work profile of the current run


class DeviceStatus(BaseModel):
    online: bool
    source: Literal["mock", "mqtt"]
    last_seen: float | None
    motor: ActuatorStatus
    pump: ActuatorStatus


class PumpSettings(BaseModel):
    auto: bool = True
    moisture_threshold: float = Field(40, ge=5, le=95)
    run_s: int = Field(10, ge=1, le=PUMP_MAX_RUN_S)
    wait_min: int = Field(15, ge=1, le=240)


class MotorSettings(BaseModel):
    auto: bool = True
    interval_min: int = Field(120, ge=5, le=1440)
    run_s: int = Field(60, ge=5, le=MOTOR_MAX_RUN_S)
    stir_speed: int = Field(25, ge=10, le=255)  # PWM duty 0-255
    chop_speed: int = Field(40, ge=10, le=255)


class AutomationSettings(BaseModel):
    pump: PumpSettings = PumpSettings()
    motor: MotorSettings = MotorSettings()


class ActuatorCommand(BaseModel):
    action: Literal["on", "off"] | None = None
    mode: Mode | None = None
    duration_s: int | None = Field(None, ge=1)
    profile: Profile | None = None  # motor only; defaults to stir

    @model_validator(mode="after")
    def _not_empty(self):
        if self.action is None and self.mode is None:
            raise ValueError("Provide 'action' and/or 'mode'")
        return self


class LogEntry(BaseModel):
    id: int
    ts: float
    category: LogCategory
    level: LogLevel
    message: str
