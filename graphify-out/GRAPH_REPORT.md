# Graph Report - EcoCom  (2026-12-16)

## Corpus Check
- Corpus is ~19,772 words - fits in a single context window. You may not need a graph.

## Summary
- 679 nodes · 1621 edges · 28 communities (21 shown, 7 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 66 edges (avg confidence: 0.91)
- Token cost: 88,462 input · 0 output

## Community Hubs (Navigation)
- Dashboard Pages & UI Primitives
- Status Cards & Formatting
- Device Link & MQTT Tests
- Frontend Dependencies
- System Architecture Docs
- Shared Types & Live Context
- ESP32 Firmware
- Data Routers & Export
- Controller Automation Logic
- SQLite Database Layer
- shadcn Component Config
- Schemas & Sensor Assessment
- TS App Compiler Config
- Device & Automation Routes
- TS Node Compiler Config
- App Entrypoint & Hub
- Confirm Dialog
- Mock History Seeding
- Mock Device Simulator
- Backend Launcher CLI
- WebSocket Broadcast
- Lint Config
- TS Root Config
- Start Script
- Brand Favicon

## God Nodes (most connected - your core abstractions)
1. `Controller` - 52 edges
2. `Database` - 39 edges
3. `LogsTab()` - 26 edges
4. `react` - 25 edges
5. `compilerOptions` - 19 edges
6. `lucide-react` - 17 edges
7. `Section()` - 17 edges
8. `DeviceLink` - 16 edges
9. `useLive()` - 16 edges
10. `ReadingsTab()` - 16 edges

## Surprising Connections (you probably didn't know these)
- `pytest>=8` --references--> `Backend controller (controller.py)`  [INFERRED]
  dashboard/backend/requirements-dev.txt → README.md
- `FastAPI Backend` --references--> `aiomqtt>=2.3`  [EXTRACTED]
  README.md → dashboard/backend/requirements.txt
- `FastAPI Backend` --references--> `fastapi>=0.115`  [EXTRACTED]
  README.md → dashboard/backend/requirements.txt
- `React Dashboard` --references--> `Dashboard index.html (EcoCom · Smart Composter)`  [INFERRED]
  README.md → dashboard/frontend/index.html
- `amqtt>=0.12` --implements--> `MQTT Broker (Mosquitto / amqtt)`  [INFERRED]
  dashboard/backend/requirements.txt → README.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **EcoCom end-to-end data pipeline** — readme_esp32_firmware, readme_mqtt_broker, readme_fastapi_backend, readme_react_dashboard [EXTRACTED 1.00]
- **Layered actuator control and safety** — readme_backend_controller, readme_manual_auto_interlock, readme_device_state_reconciliation, readme_device_offline_detection, readme_esp32_safety_layer [INFERRED 0.85]
- **MQTT topic contract** — readme_telemetry_topic, readme_status_topic, readme_cmd_topic [EXTRACTED 1.00]

## Communities (28 total, 7 thin omitted)

### Community 0 - "Dashboard Pages & UI Primitives"
Cohesion: 0.06
Nodes (63): App(), ActivityList(), LogIcon(), Pager(), Section(), Badge(), badgeVariants, Button() (+55 more)

### Community 1 - "Status Cards & Formatting"
Cohesion: 0.07
Nodes (59): ActuatorCard(), ActuatorIcon(), CompostStatusCard(), HEADLINE, LevelBadge(), Props, SensorCard(), ChartTooltip() (+51 more)

### Community 2 - "Device Link & MQTT Tests"
Cohesion: 0.06
Nodes (19): DeviceLink, DeviceUnavailable, MqttDevice, ActuatorCommand, Clock, FakeDevice, run(), telemetry() (+11 more)

### Community 3 - "Frontend Dependencies"
Cohesion: 0.05
Nodes (48): dependencies, class-variance-authority@^0.7.1, cn@^0.5.2, @fontsource-variable/inter@^5.3.0, lucide-react@^1.88.0, radix-ui@^1.8.2, react@^19.3.1, react-dom@^19.3.1 (+40 more)

### Community 4 - "System Architecture Docs"
Cohesion: 0.07
Nodes (39): Backend runtime requirements, aiomqtt>=2.3, amqtt>=0.12, Backend dev requirements, pytest>=8, fastapi>=0.115, uvicorn[standard]>=0.32, Dashboard index.html (EcoCom · Smart Composter) (+31 more)

### Community 5 - "Shared Types & Live Context"
Cohesion: 0.13
Nodes (28): CATEGORY, LOG_LEVEL_STYLE, RANGE_OPTIONS, RangeTabs(), LiveContext, LiveContextValue, LiveState, Action (+20 more)

### Community 6 - "ESP32 Firmware"
Cohesion: 0.09
Nodes (23): Actuator, durationMs, maxRunMs, name, on, startedAt, driveMotor(), drivePump() (+15 more)

### Community 7 - "Data Routers & Export"
Cohesion: 0.13
Nodes (10): csv_response(), get_db(), iso(), export_logs(), list_logs(), LogFilter, export(), history() (+2 more)

### Community 8 - "Controller Automation Logic"
Cohesion: 0.17
Nodes (3): Controller, _Run, AutomationSettings

### Community 9 - "SQLite Database Layer"
Cohesion: 0.12
Nodes (5): Database, _range_clause(), lifespan(), make_device(), test_legacy_not_null_db_is_migrated()

### Community 10 - "shadcn Component Config"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 11 - "Schemas & Sensor Assessment"
Cohesion: 0.18
Nodes (10): assess(), classify(), ActuatorStatus, Assessment, DeviceStatus, LogEntry, MotorSettings, PumpSettings (+2 more)

### Community 12 - "TS App Compiler Config"
Cohesion: 0.10
Nodes (20): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+12 more)

### Community 13 - "Device & Automation Routes"
Cohesion: 0.16
Nodes (8): CommandError, get_controller(), get_settings(), put_settings(), _command(), motor(), pump(), status()

### Community 14 - "TS Node Compiler Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 15 - "App Entrypoint & Hub"
Cohesion: 0.13
Nodes (3): Hub, spa(), env()

### Community 16 - "Confirm Dialog"
Cohesion: 0.30
Nodes (11): ConfirmDialog(), AlertDialog(), AlertDialogAction(), AlertDialogCancel(), AlertDialogContent(), AlertDialogDescription(), AlertDialogFooter(), AlertDialogHeader() (+3 more)

### Community 19 - "Backend Launcher CLI"
Cohesion: 0.24
Nodes (3): banner(), lan_ips(), main()

### Community 21 - "Lint Config"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 23 - "TS Root Config"
Cohesion: 0.40
Nodes (4): compilerOptions, paths, files, references

### Community 25 - "Brand Favicon"
Cohesion: 1.00
Nodes (3): Brand Green #2E7D32, EcoCom Dashboard Favicon (white leaf on green rounded square), Leaf / Eco Brand Motif

## Knowledge Gaps
- **14 isolated node(s):** `name`, `maxRunMs`, `on`, `startedAt`, `durationMs` (+9 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 207 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Controller` connect `Controller Automation Logic` to `Device Link & MQTT Tests`, `Data Routers & Export`, `SQLite Database Layer`, `Schemas & Sensor Assessment`, `Device & Automation Routes`, `App Entrypoint & Hub`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Are the 19 inferred relationships involving `Controller` (e.g. with `Database` and `DeviceLink`) actually correct?**
  _`Controller` has 19 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `maxRunMs`, `on` to the rest of the system?**
  _14 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Dashboard Pages & UI Primitives` be split into smaller, more focused modules?**
  _Cohesion score 0.06398046398046398 - nodes in this community are weakly interconnected._
- **Why does `Database` connect `SQLite Database Layer` to `Device Link & MQTT Tests`, `Data Routers & Export`, `Controller Automation Logic`, `Schemas & Sensor Assessment`, `App Entrypoint & Hub`, `Mock History Seeding`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Are the 9 inferred relationships involving `Database` (e.g. with `Controller` and `get_db()`) actually correct?**
  _`Database` has 9 INFERRED edges - model-reasoned connections that need verification._
- **Should `Status Cards & Formatting` be split into smaller, more focused modules?**
  _Cohesion score 0.06740506329113924 - nodes in this community are weakly interconnected._