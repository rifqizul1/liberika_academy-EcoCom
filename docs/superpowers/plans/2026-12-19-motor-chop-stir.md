# Motor Chop/Stir Modes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The motor runs in two work profiles, chop (PWM 40) and stir (PWM 25), with both speeds set from the dashboard and carried to the ESP32 in each command.

**Architecture:** The backend owns the speeds (automation settings) and the chosen profile of each run; it sends `speed` + `profile` in the MQTT ON command. The ESP32 drives RPWM at the received speed (clamped 1–255, fallback `MOTOR_PWM_DUTY`) and shows the profile on the LCD. The dashboard picks the profile for manual runs; automatic runs are always stir.

**Tech Stack:** FastAPI + pydantic + pytest (backend), React + TypeScript + Vite (frontend), Arduino ESP32 core 3.x + ArduinoJson (firmware, PlatformIO).

**Spec:** `docs/superpowers/specs/2026-12-19-motor-chop-stir-design.md`

## Global Constraints

- Profiles: `"chop"` and `"stir"`; default `"stir"`.
- Settings: `motor.stir_speed` default 25, `motor.chop_speed` default 40, both 10–255.
- Single rotation direction: LPWM stays LOW.
- Automatic runs always use stir with `stir_speed`; chop is manual only.
- Manual ON stays rejected in auto mode (409); speed changes apply to the next run only.
- `profile` sent for the pump → 422.
- Dashboard copy in English ("Chop"/"Stir", motor named "Motor"); LCD in Indonesian ("Cacah"/"Aduk").
- Existing safety limits unchanged (motor 600 s, OFF on MQTT loss, OFF at boot).
- Project is not a git repo: no commit steps.

## Review Focus

- Stored settings from before this change (no speed fields) must load with defaults, not reset everything.
- A command without `profile` (old clients, curl) must run as stir at `stir_speed`.
- An MQTT command without `speed` (old backend) must make the ESP32 use `MOTOR_PWM_DUTY`.
- A `speed` outside 1–255 from MQTT must be clamped by the ESP32, not wrap around.
- The status of a stopped motor must carry `profile: null` so the UI does not show a stale profile.

---

### Task 1: Backend — profile and speed

**Files:**
- Modify: `dashboard/backend/app/schemas.py`, `app/controller.py`, `app/devices/base.py`, `app/devices/mqtt.py`, `app/devices/mock.py`
- Test: `dashboard/backend/tests/test_controller.py`

**Interfaces:**
- Produces (schemas): `Profile = Literal["stir", "chop"]`; `MotorSettings.stir_speed: int = Field(25, ge=10, le=255)`, `MotorSettings.chop_speed: int = Field(40, ge=10, le=255)`; `ActuatorStatus.profile: Profile | None = None`; `ActuatorCommand.profile: Profile | None = None`.
- Produces (device): `DeviceLink.send_command(actuator: Actuator, on: bool, duration_s: int, speed: int | None = None, profile: Profile | None = None) -> None`. MQTT ON payload for the motor: `{"actuator","state","duration_s","speed","profile"}`; OFF and pump payloads unchanged.
- Produces (controller): `_Run.profile: Profile | None`; `_start(name, duration_s, trigger, reason, profile: Profile | None = None)` — for the motor resolves `profile or "stir"` and the speed from settings; ON log text `Motor ON for {d} s ({reason}, {profile}, speed {speed})`. `SETTING_LABELS` gains `"motor.stir_speed": "Stirring speed (PWM)"`, `"motor.chop_speed": "Chopping speed (PWM)"`.

- [ ] **Step 1: Write the failing tests.** `FakeDevice.send_command` takes the new kwargs and appends `(speed, profile)` to a new `self.extras` list (keep `commands` 3-tuples so existing tests stay valid).

```python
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
    s = AutomationSettings(); s.pump.auto = False; s.motor.stir_speed = 30
    run(ctrl.update_settings(s))
    clock.t += 121 * 60
    telemetry(ctrl)
    run(ctrl.tick())
    assert device.extras[-1] == (30, "stir")

def test_profile_rejected_for_pump(env):
    ctrl, _, _ = env
    telemetry(ctrl)
    with pytest.raises(CommandError) as e:
        run(ctrl.command("pump", ActuatorCommand(mode="manual", action="on", profile="chop")))
    assert e.value.status_code == 422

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
```

- [ ] **Step 2: Run them to see them fail.** `cd dashboard/backend && .venv/bin/python -m pytest -q` → the new tests fail (unknown field `profile` / missing `extras`).
- [ ] **Step 3: Implement** the Interfaces above. `command()` raises `CommandError(422, "Only the motor has work profiles")` when `cmd.profile` is set for the pump, and passes `cmd.profile` to `_start`. `_automate` passes `"stir"`. `_stop` resets `_Run()` (profile → None). `_actuator_status` copies `run.profile`. Mock accepts and ignores the new kwargs.
- [ ] **Step 4: Run all backend tests.** Same command → all pass (12 old + 6 new).

### Task 2: Dashboard

**Files:**
- Modify: `dashboard/frontend/src/lib/types.ts`, `lib/api.ts`, `lib/actuator.ts`, `pages/Control.tsx`, `pages/Automation.tsx`

**Interfaces:**
- Consumes: Task 1 API fields (`profile` on status and command, `motor.stir_speed`, `motor.chop_speed`).
- Produces: `export type Profile = 'stir' | 'chop'`; `PROFILE_META: Record<Profile, { label: string; verb: string }> = { stir: { label: 'Stir', verb: 'stirring' }, chop: { label: 'Chop', verb: 'chopping' } }` in `lib/actuator.ts`.

- [ ] **Step 1: Types and API.** Add `profile: Profile | null` to `ActuatorStatus`, the two speed fields to `AutomationSettings.motor`, `profile?: Profile` to `api.command`'s body.
- [ ] **Step 2: Labels.** `ACTUATOR_META.motor.name = 'Motor'`. `actuatorDetail`: when running with a profile, `"{Auto|Manual} {verb} · {left} left"` (e.g. `Manual chopping · 45 s left`); otherwise unchanged.
- [ ] **Step 3: Control page.** For the motor in manual mode, a two-option radiogroup "Work mode" (Stir / Chop, same styling as the Operating mode group, default Stir, disabled while running) above the duration. ON sends `profile`. Confirm text for the motor: `Make sure the {chopping|stirring} blade is fitted. The motor will run at speed {n} for {duration} and then switch off automatically.`
- [ ] **Step 4: Automation page.** Add `'motor.stir_speed': [10, 255]` and `'motor.chop_speed': [10, 255]` to `LIMITS`, and two `NumberField`s (unit `PWM`, hint `0–255; applies to the next run`) in the motor section. Rename the section/labels from "stirring motor" to "Motor"; keep "Automatic stirring" for the auto toggle.
- [ ] **Step 5: Verify.** `cd dashboard/frontend && npm run build && npm run lint` → both succeed with no errors.

### Task 3: Firmware and docs

**Files:**
- Modify: `src/main.cpp`, `include/config.h`, `include/config.example.h`, `README.md`

**Interfaces:**
- Consumes: Task 1 MQTT payload (`speed`, `profile`).

- [ ] **Step 1: Implement.** Globals `uint8_t motorDuty = MOTOR_PWM_DUTY; bool motorChop = false;`. In `onMessage`, for a motor ON: `motorDuty = constrain(doc["speed"] | MOTOR_PWM_DUTY, 1, 255)` (read as `int` before clamping), `motorChop = strcmp(doc["profile"] | "stir", "chop") == 0`, set before `setActuator`. `driveMotor` writes `motorDuty`. LCD row 2 while the motor runs: `Cacah %lus` / `Aduk %lus`. Config comment: `MOTOR_PWM_DUTY` = fallback when a command has no speed. README: wiring note unchanged; add the `profile` field to the motor API description and the two settings.
- [ ] **Step 2: Build.** `~/.platformio/penv/bin/pio run` → `[SUCCESS]`.
- [ ] **Step 3: Hardware check** (with the user present): upload, start the backend, run chop 15 s and stir 15 s from the API; serial shows ON/OFF, telemetry `motor:true`, user confirms the two speeds differ and the LCD shows `Cacah`/`Aduk`.
