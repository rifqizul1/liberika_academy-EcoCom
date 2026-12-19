"""EcoCom backend entrypoint: `uvicorn app.main:app --host 0.0.0.0 --port 8000`."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import config
from .controller import Controller
from .db import Database
from .devices.base import DeviceLink
from .hub import Hub
from .routers import automation, device, logs, sensors

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


def make_device(db: Database) -> DeviceLink:
    if config.DATA_SOURCE == "mqtt":
        from .devices.mqtt import MqttDevice

        return MqttDevice(
            config.MQTT_HOST, config.MQTT_PORT, config.MQTT_USERNAME, config.MQTT_PASSWORD, config.MQTT_TOPIC_PREFIX
        )

    from .devices.mock import MockDevice, seed_history

    last = db.latest_reading()
    temperature, moisture = (last["temperature"], last["moisture"]) if last else seed_history(db)
    return MockDevice(temperature, moisture, dropouts=config.MOCK_DROPOUTS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    db = Database(config.DB_PATH)
    hub = Hub()
    controller = Controller(db, hub, make_device(db), config.DATA_SOURCE)
    app.state.db, app.state.hub, app.state.controller = db, hub, controller
    await controller.start()
    try:
        yield
    finally:
        await controller.stop()
        db.close()


app = FastAPI(title="EcoCom API", version="1.0.0", lifespan=lifespan)
for r in (sensors.router, device.router, automation.router, logs.router):
    app.include_router(r)


@app.websocket("/ws")
async def websocket(ws: WebSocket):
    await ws.accept()
    hub: Hub = ws.app.state.hub
    await ws.send_json({"type": "snapshot", "data": ws.app.state.controller.snapshot()})
    hub.add(ws)
    try:
        while True:
            await ws.receive_text()  # clients don't send anything; this detects disconnects
    except WebSocketDisconnect:
        pass
    finally:
        hub.remove(ws)


# Serve the built dashboard (frontend/dist) so a single port works in production.
if config.FRONTEND_DIST.is_dir():
    dist = config.FRONTEND_DIST.resolve()
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404)
        file = (dist / path).resolve()
        if path and file.is_file() and dist in file.parents:
            return FileResponse(file)
        return FileResponse(dist / "index.html")
