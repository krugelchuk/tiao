"""SQLite-слой. Схема и файл базы совпадают с прежней Node-версией."""

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = (Path(__file__).resolve().parent / "migrations" / "001.sql").read_text(
    encoding="utf-8"
)
CITY_OFFSET = timedelta(hours=5)  # Астана, UTC+5 (без перехода на летнее время)


def open_db(path: str | None = None) -> sqlite3.Connection:
    path = path or os.environ.get("DB_PATH") or str(ROOT / "data" / "tiao.sqlite")
    if path != ":memory:":
        Path(path).resolve().parent.mkdir(parents=True, exist_ok=True)
    # Autocommit: транзакции открываются явно через transaction().
    conn = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.executescript(
        "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;"
    )
    conn.executescript(SCHEMA)
    return conn


def one(conn, sql: str, *args):
    row = conn.execute(sql, args).fetchone()
    return dict(row) if row is not None else None


def all_rows(conn, sql: str, *args) -> list[dict]:
    return [dict(row) for row in conn.execute(sql, args).fetchall()]


def run(conn, sql: str, *args) -> sqlite3.Cursor:
    return conn.execute(sql, args)


@contextmanager
def transaction(conn):
    conn.execute("BEGIN IMMEDIATE")
    try:
        yield conn
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    else:
        conn.execute("COMMIT")


def parse_data(rows: list[dict]) -> list[dict]:
    return [json.loads(row["data"]) for row in rows]


def now_ms() -> int:
    return int(datetime.now(timezone.utc).timestamp() * 1000)


def date_at(offset: int = 0) -> str:
    """Дата в Астане со сдвигом в днях (0 — сегодня)."""
    moment = datetime.now(timezone.utc) + CITY_OFFSET + timedelta(days=offset)
    return moment.strftime("%Y-%m-%d")


def start_at(date: str, time: str) -> int:
    moment = datetime.fromisoformat(f"{date}T{time}:00+05:00")
    return int(moment.timestamp() * 1000)
