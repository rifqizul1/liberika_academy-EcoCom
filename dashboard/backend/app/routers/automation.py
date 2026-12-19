from typing import Annotated

from fastapi import APIRouter, Depends

from ..controller import Controller
from ..deps import get_controller
from ..schemas import AutomationSettings

router = APIRouter(prefix="/api/automation", tags=["automation"])


@router.get("/settings", response_model=AutomationSettings)
async def get_settings(ctrl: Annotated[Controller, Depends(get_controller)]):
    return ctrl.settings


@router.put("/settings", response_model=AutomationSettings)
async def put_settings(new: AutomationSettings, ctrl: Annotated[Controller, Depends(get_controller)]):
    return await ctrl.update_settings(new)
