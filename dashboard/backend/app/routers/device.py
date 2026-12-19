from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from ..controller import CommandError, Controller
from ..deps import get_controller
from ..schemas import Actuator, ActuatorCommand, DeviceStatus

router = APIRouter(prefix="/api/device", tags=["device"])


@router.get("/status", response_model=DeviceStatus)
async def status(ctrl: Annotated[Controller, Depends(get_controller)]):
    return ctrl.status()


async def _command(ctrl: Controller, name: Actuator, cmd: ActuatorCommand) -> DeviceStatus:
    try:
        return await ctrl.command(name, cmd)
    except CommandError as e:
        raise HTTPException(e.status_code, e.message) from e


@router.post("/motor", response_model=DeviceStatus)
async def motor(cmd: ActuatorCommand, ctrl: Annotated[Controller, Depends(get_controller)]):
    return await _command(ctrl, "motor", cmd)


@router.post("/pump", response_model=DeviceStatus)
async def pump(cmd: ActuatorCommand, ctrl: Annotated[Controller, Depends(get_controller)]):
    return await _command(ctrl, "pump", cmd)
