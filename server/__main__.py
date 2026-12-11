"""Запуск: python -m server [--demo]. Аналог прежнего `node server/index.mjs`."""

import argparse
import json
import logging
import os

import uvicorn
from dotenv import load_dotenv

from .app import create_app
from .db import ROOT, open_db, run, transaction
from .seed import refresh_example_labels, seed

CATALOG_DIR = ROOT / "server" / "catalog"


def load_snapshot(conn) -> None:
    """Снимки каталога (astana-osm.json, astana-2gis.json и др.). Существующие записи не перезаписываются."""
    for path in sorted(CATALOG_DIR.glob("astana-*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        with transaction(conn):
            for business in data["businesses"]:
                run(
                    conn,
                    "INSERT OR IGNORE INTO businesses VALUES (?,?)",
                    business["id"],
                    json.dumps(business, ensure_ascii=False),
                )


def main() -> None:
    parser = argparse.ArgumentParser(description="TIAO API")
    parser.add_argument("--demo", action="store_true", help="демо-аккаунты и примерные записи")
    args = parser.parse_args()

    load_dotenv(ROOT / ".env")  # если файла нет — переменные берутся из окружения
    demo = args.demo or os.environ.get("DEMO_MODE") == "true"
    port = int(os.environ.get("PORT", "3001"))
    host = os.environ.get("HOST", "127.0.0.1")

    logging.basicConfig(level=logging.INFO)
    conn = open_db()
    try:
        load_snapshot(conn)
        if demo:
            seed(conn)
        refresh_example_labels(conn)
        app = create_app(conn, demo=demo)
        print(
            f"TIAO: http://{host}:{port} • "
            f"{'без списания денег' if demo else 'платежи выключены'}"
        )
        uvicorn.run(app, host=host, port=port, log_level="warning")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
