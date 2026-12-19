from typing import Annotated

from fastapi import APIRouter, Depends, Query

from ..db import Database
from ..deps import csv_response, get_db, iso
from ..schemas import LogCategory, LogLevel

router = APIRouter(prefix="/api/logs", tags=["logs"])


class LogFilter:
    def __init__(
        self,
        start: float | None = None,
        end: float | None = None,
        category: LogCategory | None = None,
        level: LogLevel | None = None,
        q: Annotated[str | None, Query(max_length=200)] = None,
    ):
        self.args = (start, end, category, level, q.strip() if q else None)


@router.get("")
async def list_logs(
    db: Annotated[Database, Depends(get_db)],
    f: Annotated[LogFilter, Depends()],
    limit: Annotated[int, Query(ge=1, le=500)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    total, items = db.list_logs(*f.args, limit, offset)
    return {"total": total, "items": items}


@router.get("/export")
async def export_logs(db: Annotated[Database, Depends(get_db)], f: Annotated[LogFilter, Depends()]):
    rows = ((iso(r["ts"]), r["category"], r["level"], r["message"]) for r in db.iter_logs(*f.args))
    return csv_response("ecocom-logs.csv", ["timestamp", "category", "level", "message"], rows)
