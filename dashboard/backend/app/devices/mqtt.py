"""Real ESP32 link over MQTT.

Topics (prefix = ECOCOM_MQTT_PREFIX, e.g. ecocom/composter-1):
  <prefix>/telemetry  device -> backend  {"temperature": 52.3, "moisture": 47.1}
  <prefix>/status     device -> backend  "online" | "offline"  (retained; use as Last Will)
  <prefix>/cmd        backend -> device  {"actuator": "pump", "state": "on", "duration_s": 10}
                                         motor ON also carries "speed" (PWM 0-255) and "profile" ("stir"/"chop")
"""

import asyncio
import json
import logging

import aiomqtt

from ..schemas import Actuator, Profile
from .base import DeviceLink, DeviceUnavailable, OfflineHandler, TelemetryHandler

log = logging.getLogger("ecocom.mqtt")
RECONNECT_DELAY_S = 5


class MqttDevice(DeviceLink):
    def __init__(self, host: str, port: int, username: str | None, password: str | None, prefix: str):
        self.host, self.port, self.username, self.password = host, port, username, password
        self.t_telemetry = f"{prefix}/telemetry"
        self.t_status = f"{prefix}/status"
        self.t_cmd = f"{prefix}/cmd"
        self._client: aiomqtt.Client | None = None
        self._task: asyncio.Task | None = None

    async def start(self, on_telemetry: TelemetryHandler, on_offline: OfflineHandler) -> None:
        self._task = asyncio.create_task(self._run(on_telemetry, on_offline))

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()

    async def send_command(
        self, actuator: Actuator, on: bool, duration_s: int, speed: int | None = None, profile: Profile | None = None
    ) -> None:
        if self._client is None:
            raise DeviceUnavailable("MQTT broker is not connected")
        payload: dict = {"actuator": actuator, "state": "on" if on else "off", "duration_s": duration_s if on else 0}
        if on and speed is not None:
            payload["speed"] = speed
        if on and profile is not None:
            payload["profile"] = profile
        try:
            await self._client.publish(self.t_cmd, json.dumps(payload), qos=1)
        except aiomqtt.MqttError as e:
            raise DeviceUnavailable(f"MQTT publish failed: {e}") from e

    async def _run(self, on_telemetry: TelemetryHandler, on_offline: OfflineHandler) -> None:
        while True:
            try:
                async with aiomqtt.Client(
                    self.host, self.port, username=self.username, password=self.password, identifier="ecocom-backend"
                ) as client:
                    self._client = client
                    log.info("Connected to MQTT broker %s:%s", self.host, self.port)
                    await client.subscribe(self.t_telemetry, qos=1)
                    await client.subscribe(self.t_status, qos=1)
                    async for msg in client.messages:
                        payload = msg.payload.decode(errors="replace") if isinstance(msg.payload, bytes) else str(msg.payload)
                        if msg.topic.matches(self.t_status):
                            if payload.strip().lower() == "offline":
                                await on_offline("device reported offline (MQTT last will)")
                        elif msg.topic.matches(self.t_telemetry):
                            try:
                                data = json.loads(payload)
                            except json.JSONDecodeError:
                                data = payload  # controller rejects and logs it
                            await on_telemetry(data)
            except aiomqtt.MqttError as e:
                log.warning("MQTT connection lost (%s); retrying in %ss", e, RECONNECT_DELAY_S)
            finally:
                self._client = None
            await asyncio.sleep(RECONNECT_DELAY_S)
