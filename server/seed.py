"""Демо-данные: учебные аккаунты, салон OLD BOY и 36 записей. Только при --demo."""

import json
import uuid

from .auth import password_hash
from .db import ROOT, all_rows, date_at, now_ms, one, run, transaction

MOCKS = ROOT / "src" / "mocks"


def _data(name: str) -> list[dict]:
    return json.loads((MOCKS / f"{name}.json").read_text(encoding="utf-8"))


def refresh_example_labels(conn) -> None:
    """Старые подписи демо-данных обновляются без удаления аккаунтов и сумм."""
    with transaction(conn):
        for row in all_rows(conn, "SELECT id, data FROM businesses"):
            business = json.loads(row["data"])
            if business.get("source") != "demo" or business.get("tag") == "Пример салона":
                continue
            business["tag"] = "Пример салона"
            business["coordinateNote"] = "Условные координаты примерного салона"
            run(conn, "UPDATE businesses SET data=? WHERE id=?", json.dumps(business, ensure_ascii=False), row["id"])
        run(conn, "UPDATE bookings SET comment=? WHERE comment=?", "Пример записи", "Демонстрационная запись")
        run(
            conn,
            "UPDATE ledger SET title=? WHERE title=?",
            "Пополнение • деньги не списаны",
            "Демо-пополнение • деньги не списаны",
        )


def seed(conn) -> None:
    if one(conn, "SELECT 1 FROM metadata WHERE key='demo-seeded'"):
        return
    password = password_hash("TiaoDemo2026!")
    with transaction(conn):
        for i, b in enumerate(_data("businesses")):
            value = {
                **b,
                "lat": 51.128 + (i % 5) * 0.009,
                "lng": 71.399 + (i // 5) * 0.025,
                "city": "Астана",
                "source": "demo",
                "bookable": True,
                "tag": "Пример салона",
                "coordinateNote": "Условные координаты примерного салона",
            }
            run(
                conn,
                "INSERT OR IGNORE INTO businesses VALUES (?,?)",
                b["id"],
                json.dumps(value, ensure_ascii=False),
            )
        for table in ("masters", "services"):
            for v in _data(table):
                run(
                    conn,
                    f"INSERT OR IGNORE INTO {table}(id,businessId,data) VALUES (?,?,?)",
                    v["id"],
                    v["businessId"],
                    json.dumps(v, ensure_ascii=False),
                )
        masters_all = _data("masters")
        accounts = [
            ("demo-client", "client@tiao.demo", "Дана", "client", None, None),
            ("demo-owner", "owner@tiao.demo", "Владелец OLD BOY", "business", "b1", None),
            ("demo-master", "master@tiao.demo", "Мастер OLD BOY", "master", "b1", masters_all[0]["id"]),
        ]
        for account_id, email, name, role, business_id, master_id in accounts:
            run(
                conn,
                "INSERT INTO users(id,email,name,password,role,businessId,masterId,createdAt) VALUES (?,?,?,?,?,?,?,?)",
                account_id,
                email,
                name,
                password,
                role,
                business_id,
                master_id,
                now_ms(),
            )
        masters = [m for m in masters_all if m["businessId"] == "b1"]
        services = [s for s in _data("services") if s["businessId"] == "b1"]
        for i in range(36):
            service = services[i % len(services)]
            master = masters[i % len(masters)]
            offset = -(i // 2) - 1 if i < 28 else (i - 28) // 2
            hour = 15 if i % 2 else 10
            if offset < 0:
                status = "no_show" if i % 6 == 0 else ("cancelled" if i % 7 == 0 else "completed")
            else:
                status = "confirmed"
            run(
                conn,
                "INSERT INTO bookings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                str(uuid.uuid4()),
                "demo-client",
                "b1",
                master["id"],
                service["id"],
                date_at(offset),
                f"{hour}:00",
                hour * 60,
                service["durationMin"],
                status,
                service["price"],
                service["prepaymentAmount"],
                0,
                service["name"],
                "Дана",
                "Пример записи",
                now_ms(),
            )
        run(conn, "INSERT INTO metadata VALUES ('demo-seeded','1')")
