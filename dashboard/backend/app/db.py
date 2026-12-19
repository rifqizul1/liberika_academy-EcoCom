"""SQLite persistence for sensor readings, activity logs and settings.

All access happens on the asyncio event-loop thread (endpoints are `async def`),
so a single connection is shared safely.
"""

import json
import sqlite3
from collections.abc import Iterator
from pathlib import Path
from typing import Any

SCHEMA = """
CREATE TABLE IF NOT EXISTS readings (
    id INTEGER PRIMARY KEY,
    ts REAL NOT NULL,
    temperature REAL,
    moisture REAL
);
CREATE INDEX IF NOT EXISTS idx_readings_ts ON readings(ts);
CREATE TABLE IF NOT EXISTS logs (
    id INTEGER PRIMARY KEY,
    ts REAL NOT NULL,
    category TEXT NOT NULL,
    level TEXT NOT NULL,
    message TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_logs_ts ON logs(ts);
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""


class Database:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.executescript(SCHEMA)
        self._migrate_nullable_readings()
        self.conn.commit()

    def _migrate_nullable_readings(self) -> None:
        """Databases created before sensors could be absent have NOT NULL value columns."""
        cols = {r["name"]: r["notnull"] for r in self.conn.execute("PRAGMA table_info(readings)")}
        if not (cols.get("temperature") or cols.get("moisture")):
            return
        self.conn.executescript(
            """
            BEGIN;
            ALTER TABLE readings RENAME TO readings_old;
            CREATE TABLE readings (id INTEGER PRIMARY KEY, ts REAL NOT NULL, temperature REAL, moisture REAL);
            INSERT INTO readings SELECT id, ts, temperature, moisture FROM readings_old;
            DROP TABLE readings_old;
            CREATE INDEX IF NOT EXISTS idx_readings_ts ON readings(ts);
            COMMIT;
            """
        )

    def close(self) -> None:
        self.conn.close()

    # --- readings -------------------------------------------------------
    def insert_reading(self, ts: float, temperature: float | None, moisture: float | None) -> None:
        self.conn.execute(
            "INSERT INTO readings (ts, temperature, moisture) VALUES (?, ?, ?)",
            (ts, temperature, moisture),
        )
        self.conn.commit()

    def insert_readings(self, rows: list[tuple[float, float, float]]) -> None:
        self.conn.executemany("INSERT INTO readings (ts, temperature, moisture) VALUES (?, ?, ?)", rows)
        self.conn.commit()

    def latest_reading(self) -> dict[str, Any] | None:
        row = self.conn.execute("SELECT ts, temperature, moisture FROM readings ORDER BY ts DESC LIMIT 1").fetchone()
        return dict(row) if row else None

    def reading_series(self, start: float, end: float, bucket_s: float) -> list[dict[str, Any]]:
        """Readings averaged into fixed-width time buckets (for charts)."""
        rows = self.conn.execute(
            """
            SELECT CAST(ts / :b AS INTEGER) * :b + :b / 2.0 AS ts,
                   ROUND(AVG(temperature), 2) AS temperature,
                   ROUND(AVG(moisture), 2) AS moisture
            FROM readings WHERE ts >= :s AND ts <= :e
            GROUP BY CAST(ts / :b AS INTEGER) ORDER BY ts
            """,
            {"b": bucket_s, "s": start, "e": end},
        )
        return [dict(r) for r in rows]

    def reading_stats(self, start: float, end: float) -> dict[str, Any]:
        r = self.conn.execute(
            """
            SELECT COUNT(*) AS count,
                   MIN(temperature) AS t_min, MAX(temperature) AS t_max, AVG(temperature) AS t_avg,
                   MIN(moisture) AS m_min, MAX(moisture) AS m_max, AVG(moisture) AS m_avg
            FROM readings WHERE ts >= ? AND ts <= ?
            """,
            (start, end),
        ).fetchone()

        def stat(prefix: str) -> dict[str, float] | None:
            if r[f"{prefix}_avg"] is None:  # no values for this sensor in range
                return None
            return {k: round(r[f"{prefix}_{k}"], 2) for k in ("min", "max", "avg")}

        return {"count": r["count"], "temperature": stat("t"), "moisture": stat("m")}

    def list_readings(self, start: float | None, end: float | None, limit: int, offset: int) -> tuple[int, list[dict]]:
        where, params = _range_clause(start, end)
        total = self.conn.execute(f"SELECT COUNT(*) FROM readings {where}", params).fetchone()[0]
        rows = self.conn.execute(
            f"SELECT ts, temperature, moisture FROM readings {where} ORDER BY ts DESC LIMIT ? OFFSET ?",
            [*params, limit, offset],
        )
        return total, [dict(r) for r in rows]

    def iter_readings(self, start: float | None, end: float | None) -> Iterator[sqlite3.Row]:
        where, params = _range_clause(start, end)
        return self.conn.execute(f"SELECT ts, temperature, moisture FROM readings {where} ORDER BY ts", params)

    # --- logs -----------------------------------------------------------
    def insert_log(self, ts: float, category: str, level: str, message: str) -> dict[str, Any]:
        cur = self.conn.execute(
            "INSERT INTO logs (ts, category, level, message) VALUES (?, ?, ?, ?)",
            (ts, category, level, message),
        )
        self.conn.commit()
        return {"id": cur.lastrowid, "ts": ts, "category": category, "level": level, "message": message}

    def insert_logs(self, rows: list[tuple[float, str, str, str]]) -> None:
        self.conn.executemany("INSERT INTO logs (ts, category, level, message) VALUES (?, ?, ?, ?)", rows)
        self.conn.commit()

    def _log_filter(self, start, end, category, level, q) -> tuple[str, list]:
        where, params = _range_clause(start, end)
        clauses = [where.removeprefix("WHERE ")] if where else []
        if category:
            clauses.append("category = ?")
            params.append(category)
        if level:
            clauses.append("level = ?")
            params.append(level)
        if q:
            clauses.append("message LIKE ? ESCAPE '\\'")
            escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            params.append(f"%{escaped}%")
        return ("WHERE " + " AND ".join(clauses)) if clauses else "", params

    def list_logs(self, start, end, category, level, q, limit: int, offset: int) -> tuple[int, list[dict]]:
        where, params = self._log_filter(start, end, category, level, q)
        total = self.conn.execute(f"SELECT COUNT(*) FROM logs {where}", params).fetchone()[0]
        rows = self.conn.execute(
            f"SELECT id, ts, category, level, message FROM logs {where} ORDER BY ts DESC, id DESC LIMIT ? OFFSET ?",
            [*params, limit, offset],
        )
        return total, [dict(r) for r in rows]

    def iter_logs(self, start, end, category, level, q) -> Iterator[sqlite3.Row]:
        where, params = self._log_filter(start, end, category, level, q)
        return self.conn.execute(f"SELECT ts, category, level, message FROM logs {where} ORDER BY ts, id", params)

    # --- settings / maintenance ----------------------------------------
    def get_json(self, key: str) -> Any | None:
        row = self.conn.execute("SELECT value FROM kv WHERE key = ?", (key,)).fetchone()
        return json.loads(row["value"]) if row else None

    def put_json(self, key: str, value: Any) -> None:
        self.conn.execute(
            "INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (key, json.dumps(value)),
        )
        self.conn.commit()

    def prune(self, before: float) -> None:
        self.conn.execute("DELETE FROM readings WHERE ts < ?", (before,))
        self.conn.execute("DELETE FROM logs WHERE ts < ?", (before,))
        self.conn.commit()


def _range_clause(start: float | None, end: float | None) -> tuple[str, list]:
    clauses, params = [], []
    if start is not None:
        clauses.append("ts >= ?")
        params.append(start)
    if end is not None:
        clauses.append("ts <= ?")
        params.append(end)
    return ("WHERE " + " AND ".join(clauses)) if clauses else "", params
