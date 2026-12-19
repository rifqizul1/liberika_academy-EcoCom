import time
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query

from ..config import PERSIST_INTERVAL_S
from ..controller import Controller
from ..db import Database
from ..deps import csv_response, get_controller, get_db, iso

router = APIRouter(prefix="/api/sensors", tags=["sensors"])

RANGES = {"1h": 3600, "6h": 6 * 3600, "12h": 12 * 3600, "24h": 86400, "7d": 7 * 86400}
MAX_POINTS = 360


@router.get("/latest")
async def latest(ctrl: Annotated[Controller, Depends(get_controller)]):
    return {**ctrl.latest_payload(), "online": ctrl.online}


@router.get("/history")
async def history(
    db: Annotated[Database, Depends(get_db)],
    range: Literal["1h", "6h", "12h", "24h", "7d"] = "1h",
):
    end = time.time()
    span = RANGES[range]
    start = end - span
    bucket = max(PERSIST_INTERVAL_S, span / MAX_POINTS)
    return {
        "range": range,
        "start": start,
        "end": end,
        "bucket_s": bucket,
        "points": db.reading_series(start, end, bucket),
        "stats": db.reading_stats(start, end),
    }


@router.get("/readings")
async def readings(
    db: Annotated[Database, Depends(get_db)],
    start: float | None = None,
    end: float | None = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    total, items = db.list_readings(start, end, limit, offset)
    return {"total": total, "items": items}


@router.get("/export")
async def export(db: Annotated[Database, Depends(get_db)], start: float | None = None, end: float | None = None):
    rows = ((iso(r["ts"]), r["temperature"], r["moisture"]) for r in db.iter_readings(start, end))
    return csv_response("ecocom-readings.csv", ["timestamp", "temperature_c", "moisture_pct"], rows)
