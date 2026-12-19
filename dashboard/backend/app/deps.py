import csv
import io
from collections.abc import Iterable
from datetime import datetime

from fastapi import Request, Response

from .controller import Controller
from .db import Database


def get_controller(request: Request) -> Controller:
    return request.app.state.controller


def get_db(request: Request) -> Database:
    return request.app.state.db


def iso(ts: float) -> str:
    return datetime.fromtimestamp(ts).astimezone().isoformat(timespec="seconds")


def csv_response(filename: str, header: list[str], rows: Iterable[Iterable]) -> Response:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(header)
    writer.writerows(rows)
    return Response(
        buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
