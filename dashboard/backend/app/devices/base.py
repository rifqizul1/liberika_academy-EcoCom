"""Abstraction over the physical (or simulated) EcoCom device.

The controller only talks to a DeviceLink, so switching from simulation to the
real ESP32 over MQTT is a configuration change (ECOCOM_DATA_SOURCE), not a code change.
"""

from abc import ABC, abstractmethod
from collections.abc import Awaitable, Callable

from ..schemas import Actuator, Profile

TelemetryHandler = Callable[[object], Awaitable[None]]
OfflineHandler = Callable[[str], Awaitable[None]]


class DeviceUnavailable(Exception):
    """The command could not be delivered to the device."""


class DeviceLink(ABC):
    @abstractmethod
    async def start(self, on_telemetry: TelemetryHandler, on_offline: OfflineHandler) -> None:
        """Begin receiving data. `on_telemetry` gets the raw decoded payload (validated by the controller)."""

    @abstractmethod
    async def stop(self) -> None: ...

    @abstractmethod
    async def send_command(
        self, actuator: Actuator, on: bool, duration_s: int, speed: int | None = None, profile: Profile | None = None
    ) -> None:
        """Switch an actuator. `duration_s` lets the device enforce its own auto-off failsafe.
        `speed` (PWM 0-255) and `profile` accompany a motor ON command.
        Raises DeviceUnavailable if the command cannot be delivered."""
