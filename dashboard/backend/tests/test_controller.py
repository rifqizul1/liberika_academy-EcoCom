"""Safety and automation rules of the controller, driven with a fake device and a fake clock."""

import asyncio

import pytest

from app import controller as controller_mod
from app.controller import CommandError, Controller
from app.db import Database
from app.devices.base import DeviceLink, DeviceUnavailable
from app.hub import Hub
from app.schemas import ActuatorCommand, AutomationSettings


class FakeDevice(DeviceLink):
    def __init__(self):
        self.commands: list[tuple[str, bool, int]] = []
        self.extras: list[tuple[int | None, str | None]] = []  # (speed, profile) of each command
        self.reachable = True

    async def start(self, on_telemetry, on_offline): ...
    async def stop(self): ...

    async def send_command(self, actuator, on, duration_s, speed=None, profile=None):
        if not self.reachable:
            raise DeviceUnavailable("unreachable")
        self.commands.append((actuator, on, duration_s))
        self.extras.append((speed, profile))


class Clock:
    def __init__(self):
        self.t = 1_000_000.0

    def __call__(self):
        return self.t


@pytest.fixture
def env(tmp_path, monkeypatch):
    clock = Clock()
    monkeypatch.setattr(controller_mod.time, "time", clock)
    device = FakeDevice()
    ctrl = Controller(Database(tmp_path / "t.db"), Hub(), device, "mock")
    return ctrl, device, clock


def run(coro):
    return asyncio.run(coro)


def telemetry(ctrl, moisture=50.0, temperature=55.0, **extra):
    run(ctrl.handle_telemetry({"temperature": temperature, "moisture": moisture, **extra}))


def test_manual_on_rejected_in_auto_mode(env):
    ctrl, device, _ = env
    telemetry(ctrl)
    with pytest.raises(CommandError) as e:
        run(ctrl.command("pump", ActuatorCommand(action="on")))
    assert e.value.status_code == 409
    assert device.commands == []


def test_manual_run_is_bounded_and_switched_off(env):
    ctrl, device, clock = env
    telemetry(ctrl)
    with pytest.raises(CommandError) as e:
        run(ctrl.command("pump", ActuatorCommand(mode="manual", action="on", duration_s=999)))
    assert e.value.status_code == 422
    status = run(ctrl.command("pump", ActuatorCommand(action="on", duration_s=5)))
    assert status.pump.on and device.commands[-1] == ("pump", True, 5)
    clock.t += 6
    telemetry(ctrl)  # keep device online
    run(ctrl.tick())
    assert not ctrl.runs["pump"].on and device.commands[-1] == ("pump", False, 0)


def test_commands_refused_when_offline(env):
    ctrl, _, _ = env
    run(ctrl.command("motor", ActuatorCommand(mode="manual")))
    with pytest.raises(CommandError) as e:
        run(ctrl.command("motor", ActuatorCommand(action="on")))
    assert e.value.status_code == 503


def test_auto_watering_waits_between_cycles(env):
    ctrl, device, clock = env
    telemetry(ctrl, moisture=35)
    run(ctrl.tick())
    assert device.commands == [("pump", True, 10)]
    clock.t += 10
    telemetry(ctrl, moisture=36)
    run(ctrl.tick())  # run ends
    assert device.commands[-1] == ("pump", False, 0)
    clock.t += 14 * 60  # still within the 15 min wait
    telemetry(ctrl, moisture=36)
    run(ctrl.tick())
    assert not ctrl.runs["pump"].on
    clock.t += 61
    telemetry(ctrl, moisture=36)
    run(ctrl.tick())
    assert ctrl.runs["pump"].on


def test_no_watering_above_threshold(env):
    ctrl, device, _ = env
    telemetry(ctrl, moisture=45)
    run(ctrl.tick())
    assert device.commands == []


def test_watchdog_marks_offline_and_clears_runs(env):
    ctrl, _, clock = env
    telemetry(ctrl, moisture=30)
    run(ctrl.tick())
    assert ctrl.runs["pump"].on
    clock.t += 21
    run(ctrl.tick())
    assert not ctrl.online and not ctrl.runs["pump"].on


def test_mode_change_stops_running_actuator(env):
    ctrl, device, _ = env
    telemetry(ctrl, moisture=30)
    run(ctrl.tick())
    assert ctrl.runs["pump"].on
    run(ctrl.command("pump", ActuatorCommand(mode="manual")))
    assert not ctrl.runs["pump"].on and device.commands[-1] == ("pump", False, 0)


def test_reconcile_with_device_reported_state(env):
    ctrl, device, clock = env
    telemetry(ctrl, moisture=30)
    run(ctrl.tick())
    clock.t += 5
    telemetry(ctrl, moisture=30, pump=False)  # device refused / stopped it
    assert not ctrl.runs["pump"].on
    clock.t += 5
    telemetry(ctrl, motor=True)  # running without a command
    assert device.commands[-1] == ("motor", False, 0)


def test_invalid_telemetry_rejected(env):
    ctrl, _, _ = env
    run(ctrl.handle_telemetry({"temperature": "nan?", "moisture": 140}))
    assert ctrl.latest is None and not ctrl.online


def test_settings_persist(env, tmp_path):
    ctrl, _, _ = env
    new = AutomationSettings.model_validate({"pump": {"moisture_threshold": 45}, "motor": {"interval_min": 60}})
    run(ctrl.update_settings(new))
    again = Controller(ctrl.db, Hub(), FakeDevice(), "mock")
    assert again.settings.pump.moisture_threshold == 45 and again.settings.motor.interval_min == 60


def test_missing_moisture_sensor(env):
    ctrl, device, _ = env
    for _ in range(6):
        run(ctrl.handle_telemetry({"temperature": 55.0, "moisture": None}))
    run(ctrl.tick())
    assert ctrl.online and ctrl.latest.moisture is None
    assert ctrl.assessment.moisture is None and ctrl.assessment.overall == "normal"
    assert device.commands == []  # never waters blind
    _, logs = ctrl.db.list_logs(None, None, "sensor", None, None, 10, 0)
    assert any("Moisture sensor not reporting" in l["message"] for l in logs)
    stats = ctrl.db.reading_stats(0, 2e9)
    assert stats["moisture"] is None and stats["temperature"]["avg"] == 55.0


def test_legacy_not_null_db_is_migrated(tmp_path):
    import sqlite3
    path = tmp_path / "old.db"
    c = sqlite3.connect(path)
    c.execute("CREATE TABLE readings (id INTEGER PRIMARY KEY, ts REAL NOT NULL, temperature REAL NOT NULL, moisture REAL NOT NULL)")
    c.execute("INSERT INTO readings (ts, temperature, moisture) VALUES (1, 50, 40)")
    c.commit(); c.close()
    db = Database(path)
    db.insert_reading(2, 51.0, None)
    assert db.list_readings(None, None, 10, 0)[0] == 2


def test_manual_chop_uses_chop_speed(env):
    ctrl, device, _ = env
    telemetry(ctrl)
    st = run(ctrl.command("motor", ActuatorCommand(mode="manual", action="on", duration_s=30, profile="chop")))
    assert device.commands[-1] == ("motor", True, 30) and device.extras[-1] == (40, "chop")
    assert st.motor.profile == "chop"


def test_manual_without_profile_is_stir(env):
    ctrl, device, _ = env
    telemetry(ctrl)
    run(ctrl.command("motor", ActuatorCommand(mode="manual", action="on", duration_s=30)))
    assert device.extras[-1] == (25, "stir")


def test_auto_stirring_uses_stir_speed(env):
    ctrl, device, clock = env
    s = AutomationSettings()
    s.pump.auto = False
    s.motor.stir_speed = 30
    run(ctrl.update_settings(s))
    clock.t += 121 * 60
    telemetry(ctrl)
    run(ctrl.tick())
    assert device.commands[-1] == ("motor", True, 60) and device.extras[-1] == (30, "stir")


def test_profile_rejected_for_pump(env):
    ctrl, device, _ = env
    telemetry(ctrl)
    with pytest.raises(CommandError) as e:
        run(ctrl.command("pump", ActuatorCommand(mode="manual", action="on", profile="chop")))
    assert e.value.status_code == 422
    assert not any(c[0] == "pump" and c[1] for c in device.commands)


def test_profile_cleared_when_stopped(env):
    ctrl, _, _ = env
    telemetry(ctrl)
    run(ctrl.command("motor", ActuatorCommand(mode="manual", action="on", duration_s=30, profile="chop")))
    st = run(ctrl.command("motor", ActuatorCommand(action="off")))
    assert st.motor.profile is None


def test_old_settings_without_speeds_load_defaults(tmp_path):
    db = Database(tmp_path / "t.db")
    db.put_json("automation_settings", {"motor": {"auto": False, "interval_min": 60, "run_s": 30}})
    ctrl = Controller(db, Hub(), FakeDevice(), "mock")
    assert ctrl.settings.motor.interval_min == 60 and ctrl.settings.motor.chop_speed == 40
    assert ctrl.settings.motor.stir_speed == 25
