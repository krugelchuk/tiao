"""HTTP API TIAO на FastAPI. Контракт маршрутов и тексты ошибок совпадают с прежней версией."""

import json
import logging
import math
import os
import sqlite3
import threading
import time
import uuid

from fastapi import APIRouter, Depends, FastAPI, Query, Request, Response
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse

from . import discovery
from .ai import CATEGORIES, ai_provider
from .auth import new_token, password_hash, password_matches, public_user, sha256
from .db import ROOT, all_rows, date_at, now_ms, one, parse_data, run, start_at, transaction
from .errors import ApiError
from .validation import (
    EMAIL_RE,
    booking_time_valid,
    check,
    integer,
    mins,
    text,
    valid_date,
)

log = logging.getLogger("tiao")
DAY_MS = 86_400_000
SESSION_COOKIE = "tiao_session"
MAX_BODY_BYTES = 16_384
ENTITY_TABLES = {"services": "serviceId", "masters": "masterId"}


class RateLimiter:
    """Ограничение частоты в памяти процесса: как и прежде, подходит для одного сервера."""

    def __init__(self) -> None:
        self.entries: dict[str, dict] = {}
        self.lock = threading.Lock()

    def hit(self, key: str, maximum: int = 30) -> None:
        now = time.time() * 1000
        with self.lock:
            for k in [k for k, v in self.entries.items() if v["until"] < now]:
                del self.entries[k]
            state = self.entries.get(key) or {"until": now + 15 * 60_000, "count": 0}
            state["count"] += 1
            self.entries[key] = state
            exceeded = state["count"] > maximum
        if exceeded:
            raise ApiError(429, "Слишком много запросов. Повторите через 15 минут.")


class Ctx:
    """Состояние одного запроса: соединение с БД, сессия и пользователь."""

    def __init__(self, request: Request, conn, cookie: str | None, user: dict | None):
        self.request = request
        self.db = conn
        self.cookie = cookie
        self.user = user
        self.demo: bool = request.app.state.demo
        self.limiter: RateLimiter = request.app.state.limiter

    def require(self, role: str | None = None) -> dict:
        check(self.user, "Войдите в аккаунт", 401)
        if role:
            check(self.user["role"] == role, "Недостаточно прав", 403)
        return self.user

    def limit(self, key: str, maximum: int = 30) -> None:
        self.limiter.hit(key, maximum)

    def owned_booking(self, booking_id: str) -> dict:
        user = self.require()
        booking = one(self.db, "SELECT * FROM bookings WHERE id=?", booking_id)
        if user["role"] == "client":
            allowed = booking and booking["userId"] == user["id"]
        elif user["role"] == "master":
            allowed = booking and booking["masterId"] == user["masterId"]
        else:
            allowed = booking and booking["businessId"] == user["businessId"]
        check(allowed, "Запись не найдена", 404)
        return booking

    def set_session(self, user_id: str, response: Response) -> None:
        raw = new_token()
        run(self.db, "DELETE FROM sessions WHERE expires<?", now_ms())
        if self.cookie:
            run(self.db, "DELETE FROM sessions WHERE hash=?", sha256(self.cookie))
        run(self.db, "INSERT INTO sessions VALUES (?,?,?)", sha256(raw), user_id, now_ms() + 7 * DAY_MS)
        self.user = one(self.db, "SELECT * FROM users WHERE id=?", user_id)
        response.set_cookie(
            SESSION_COOKIE,
            raw,
            max_age=7 * 24 * 3600,
            path="/",
            httponly=True,
            samesite="lax",
            secure=is_production(),
        )


def is_production() -> bool:
    return (os.environ.get("APP_ENV") or os.environ.get("NODE_ENV")) == "production"


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


async def json_body(request: Request) -> dict:
    """Проверки для изменяющих запросов: Origin, JSON, размер. Тело возвращается как dict."""
    if request.method in ("GET", "HEAD"):
        return {}
    origin = request.headers.get("origin")
    host = request.headers.get("host", "")
    allowed = [f"http://{host}", f"https://{host}"]
    if os.environ.get("PUBLIC_ORIGIN"):
        allowed.append(os.environ["PUBLIC_ORIGIN"])
    if origin and origin not in allowed:
        raise ApiError(403, "Запрос с другого сайта запрещён")
    if "application/json" not in request.headers.get("content-type", ""):
        raise ApiError(415, "Требуется JSON")
    raw = await request.body()
    if len(raw) > MAX_BODY_BYTES:
        raise ApiError(413, "Слишком большой запрос")
    try:
        body = json.loads(raw or b"{}")
    except ValueError as exc:
        raise ApiError(400, "Некорректный JSON") from exc
    if not isinstance(body, dict):
        raise ApiError(400, "Некорректный запрос")
    return body


def get_ctx(request: Request):
    """Одно соединение на запрос; блокировка держит запросы к SQLite по очереди."""
    lock: threading.Lock = request.app.state.lock
    conn = request.app.state.db
    with lock:
        cookie = request.cookies.get(SESSION_COOKIE)
        user = None
        if cookie:
            user = one(
                conn,
                "SELECT u.* FROM sessions s JOIN users u ON u.id=s.userId WHERE s.hash=? AND s.expires>?",
                sha256(cookie),
                now_ms(),
            )
        yield Ctx(request, conn, cookie, user)


def jsonData(conn, table: str, item_id: str) -> dict | None:
    row = one(conn, f"SELECT data FROM {table} WHERE id=?", item_id)
    return json.loads(row["data"]) if row else None


def ledger(conn, user_id: str, amount: int, title: str, event_key: str, booking_id: str | None = None) -> None:
    inserted = run(
        conn,
        "INSERT OR IGNORE INTO ledger VALUES (?,?,?,?,?,?,?)",
        str(uuid.uuid4()),
        user_id,
        date_at(),
        title,
        amount,
        booking_id,
        event_key,
    )
    if inserted.rowcount:
        run(conn, "UPDATE users SET balance=balance+? WHERE id=?", amount, user_id)


def slots(conn, master_id: str | None, date: str | None, service_id: str | None) -> list[dict]:
    check(valid_date(date), "Выберите корректную дату")
    master = one(conn, "SELECT * FROM masters WHERE id=? AND active=1", master_id)
    service_row = one(conn, "SELECT * FROM services WHERE id=? AND active=1", service_id)
    check(
        master and service_row and master["businessId"] == service_row["businessId"],
        "Услуга и мастер не найдены",
    )
    service = json.loads(service_row["data"])
    bookings = all_rows(
        conn,
        "SELECT startMin,durationMin FROM bookings WHERE masterId=? AND date=? AND status IN ('confirmed','completed')",
        master_id,
        date,
    )
    now = now_ms()
    result = []
    for start in (600 + i * 30 for i in range(20)):
        time_label = f"{start // 60:02d}:{start % 60:02d}"
        begins = start_at(date, time_label)
        free = not any(
            b["startMin"] < start + service["durationMin"] and b["startMin"] + b["durationMin"] > start
            for b in bookings
        )
        result.append({
            "id": f"{master_id}-{date}-{time_label}",
            "masterId": master_id,
            "date": date,
            "time": time_label,
            "available": start + service["durationMin"] <= 1200
            and begins > now
            and begins < now + 91 * DAY_MS
            and free,
        })
    return result


router = APIRouter(prefix="/api")


# --- Служебные -------------------------------------------------------------

@router.get("/config")
def config(request: Request):
    provider = ai_provider()
    return {
        "demo": request.app.state.demo,
        "tokenRate": 10,
        "city": "Астана",
        "ai": bool(provider),
        "aiProvider": provider,
        "places": bool(os.environ.get("DGIS_API_KEY")),
    }


@router.get("/health")
def health():
    return {"ok": True}


# --- Аккаунты --------------------------------------------------------------

@router.get("/auth/me")
def me(c: Ctx = Depends(get_ctx)):
    return public_user(c.user)


@router.post("/auth/logout")
def logout(response: Response, c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    if c.cookie:
        run(c.db, "DELETE FROM sessions WHERE hash=?", sha256(c.cookie))
    response.set_cookie(SESSION_COOKIE, "", max_age=0, path="/", httponly=True, samesite="lax")
    return {"ok": True}


@router.post("/auth/login")
def login(response: Response, c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    c.limit("login:" + client_ip(c.request), 40)
    email = text(body.get("email"), 3, 254).lower()
    password = text(body.get("password"), 1, 128)
    found = one(c.db, "SELECT * FROM users WHERE email=?", email)
    check(c.demo or not email.endswith("@tiao.demo"), "Быстрый вход выключен", 403)
    check(
        password_matches(password, found["password"] if found else None),
        "Неверная почта или пароль",
        401,
    )
    c.set_session(found["id"], response)
    return public_user(c.user)


@router.post("/auth/register")
def register(response: Response, c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    c.limit("register:" + client_ip(c.request), 20)
    name = text(body.get("name"), 2, 60)
    email = text(body.get("email"), 5, 254).lower()
    password = text(body.get("password"), 10, 128)
    check(EMAIL_RE.match(email), "Введите корректную почту")
    check(not email.endswith("@tiao.demo"), "Этот домен зарезервирован для ознакомительных аккаунтов")
    role = body.get("role")
    check(role in ("client", "business", "master"), "Выберите роль")
    pass_hash = password_hash(password)
    user_id = str(uuid.uuid4())
    with transaction(c.db):
        check(not one(c.db, "SELECT 1 FROM users WHERE email=?", email), "Этот email уже зарегистрирован", 409)
        business_id = master_id = None
        if role == "business":
            business_id = str(uuid.uuid4())
            business_name = text(body.get("businessName"), 2, 100)
            address = text(body.get("address"), 5, 200)
            business = {
                "id": business_id,
                "name": business_name,
                "address": address,
                "city": "Астана",
                "district": "Не указан",
                "category": "Салоны красоты",
                "rating": 0,
                "reviewCount": 0,
                "description": "",
                "image": "/salon.svg",
                "today": True,
                "tag": "На TIAO",
                "bookable": True,
                "source": "owner",
                "lat": None,
                "lng": None,
            }
            run(c.db, "INSERT INTO businesses VALUES (?,?)", business_id, json.dumps(business, ensure_ascii=False))
        if role == "master":
            invite = one(
                c.db,
                "SELECT * FROM invites WHERE hash=? AND used=0 AND expires>?",
                sha256(text(body.get("inviteCode"), 20, 128)),
                now_ms(),
            )
            check(
                invite and invite["email"] == email,
                "Приглашение не найдено, истекло или выдано на другую почту",
                403,
            )
            check(
                not one(c.db, "SELECT 1 FROM users WHERE masterId=?", invite["masterId"]),
                "У мастера уже есть аккаунт",
                409,
            )
            check(
                one(c.db, "SELECT 1 FROM masters WHERE id=? AND active=1", invite["masterId"]),
                "Мастер больше не работает в салоне",
                409,
            )
            business_id = invite["businessId"]
            master_id = invite["masterId"]
            run(c.db, "UPDATE invites SET used=1 WHERE hash=?", invite["hash"])
        run(
            c.db,
            "INSERT INTO users(id,email,name,password,role,businessId,masterId,createdAt) VALUES (?,?,?,?,?,?,?,?)",
            user_id,
            email,
            name,
            pass_hash,
            role,
            business_id,
            master_id,
            now_ms(),
        )
    c.set_session(user_id, response)
    response.status_code = 201
    return public_user(c.user)


@router.patch("/auth/profile")
def update_profile(c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    user = c.require()
    name = text(body.get("name"), 2, 60)
    email = text(body.get("email"), 5, 254).lower()
    check(EMAIL_RE.match(email), "Введите корректный email")
    check(not one(c.db, "SELECT 1 FROM users WHERE email=? AND id<>?", email, user["id"]), "Этот email занят", 409)
    run(
        c.db,
        "UPDATE users SET name=?,email=?,phone=?,district=?,category=? WHERE id=?",
        name,
        email,
        text(body.get("phone"), 0, 30),
        text(body.get("district"), 0, 100),
        text(body.get("category"), 0, 100),
        user["id"],
    )
    return public_user(one(c.db, "SELECT * FROM users WHERE id=?", user["id"]))


# --- Каталог ---------------------------------------------------------------

@router.get("/businesses")
def businesses(c: Ctx = Depends(get_ctx)):
    return parse_data(all_rows(c.db, "SELECT data FROM businesses"))


@router.get("/services")
def services(c: Ctx = Depends(get_ctx)):
    return parse_data(all_rows(c.db, "SELECT data FROM services WHERE active=1"))


@router.get("/masters")
def masters(c: Ctx = Depends(get_ctx)):
    return parse_data(all_rows(c.db, "SELECT data FROM masters WHERE active=1"))


@router.get("/reviews")
def reviews():
    return []


@router.get("/referrals")
def referrals(c: Ctx = Depends(get_ctx)):
    c.require()
    return []


@router.get("/plans")
def plans():
    return json.loads((ROOT / "src" / "mocks" / "plans.json").read_text(encoding="utf-8"))


@router.get("/slots")
def get_slots(
    masterId: str | None = Query(None),
    date: str | None = Query(None),
    serviceId: str | None = Query(None),
    c: Ctx = Depends(get_ctx),
):
    return slots(c.db, masterId, date, serviceId)


# --- Записи и кошелёк ------------------------------------------------------

@router.get("/bookings")
def list_bookings(c: Ctx = Depends(get_ctx)):
    user = c.require()
    field = {"client": "userId", "master": "masterId"}.get(user["role"], "businessId")
    key = user.get(field) or user["id"]
    return all_rows(c.db, f"SELECT * FROM bookings WHERE {field}=? ORDER BY date DESC,time", key)


@router.post("/bookings", status_code=201)
def create_booking(c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    user = c.require("client")
    check(c.demo, "Платёжный сервис ещё не подключён. Подтверждение предоплаты пока недоступно.", 503)
    service_id = text(body.get("serviceId"), 1, 100)
    master_id = text(body.get("masterId"), 1, 100)
    date = text(body.get("date"), 10, 10)
    time_label = text(body.get("time"), 5, 5)
    check(booking_time_valid(date, time_label), "Некорректная дата или время")
    check(not body.get("fail"), "Платёж отклонён. Баланс не изменён.", 402)
    with transaction(c.db):
        service = jsonData(c.db, "services", service_id)
        check(
            service and (jsonData(c.db, "businesses", service["businessId"]) or {}).get("bookable"),
            "Запись в этот салон пока недоступна",
        )
        check(
            next((s["available"] for s in slots(c.db, master_id, date, service_id) if s["time"] == time_label), False),
            "Это время уже занято или недоступно. Выберите другое.",
            409,
        )
        balance = one(c.db, "SELECT balance FROM users WHERE id=?", user["id"])["balance"]
        tokens_used = min(balance, service["prepaymentAmount"] // 20) if body.get("useTokens") else 0
        booking_id = str(uuid.uuid4())
        run(
            c.db,
            "INSERT INTO bookings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            booking_id,
            user["id"],
            service["businessId"],
            master_id,
            service_id,
            date,
            time_label,
            mins(time_label),
            service["durationMin"],
            "confirmed",
            service["price"],
            service["prepaymentAmount"],
            tokens_used,
            service["name"],
            user["name"],
            text(body.get("comment") or "", 0, 500),
            now_ms(),
        )
        if tokens_used:
            ledger(c.db, user["id"], -tokens_used, "Оплата записи токенами", f"pay:{booking_id}", booking_id)
        return one(c.db, "SELECT * FROM bookings WHERE id=?", booking_id)


@router.post("/bookings/{booking_id}/cancel")
def cancel_booking(booking_id: str, c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    with transaction(c.db):
        booking = c.owned_booking(booking_id)
        check(booking["status"] == "confirmed", "Статус этой записи уже изменён", 409)
        c.require("client")
        begins = start_at(booking["date"], booking["time"])
        check(begins > now_ms(), "Время записи уже наступило", 409)
        refunded = begins - now_ms() >= DAY_MS
        run(c.db, "UPDATE bookings SET status='cancelled' WHERE id=?", booking["id"])
        if refunded and booking["tokensUsed"]:
            ledger(
                c.db,
                booking["userId"],
                booking["tokensUsed"],
                "Возврат токенов за отмену",
                f"refund:{booking['id']}",
                booking["id"],
            )
        return {"refunded": refunded}


@router.post("/bookings/{booking_id}/status")
def set_booking_status(booking_id: str, c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    with transaction(c.db):
        booking = c.owned_booking(booking_id)
        check(booking["status"] == "confirmed", "Статус этой записи уже изменён", 409)
        check(c.user["role"] in ("business", "master"), "Недостаточно прав", 403)
        check(body.get("status") in ("completed", "no_show"), "Недопустимый статус")
        check(start_at(booking["date"], booking["time"]) <= now_ms(), "Визит ещё не начался", 409)
        run(c.db, "UPDATE bookings SET status=? WHERE id=?", body["status"], booking["id"])
        if body["status"] == "completed":
            ledger(
                c.db,
                booking["userId"],
                booking["price"] // 1000,
                "Бонус за завершённый визит",
                f"visit:{booking['id']}",
                booking["id"],
            )
        return {"ok": True}


@router.get("/wallet")
def wallet(c: Ctx = Depends(get_ctx)):
    user = c.require("client")
    balance = one(c.db, "SELECT balance FROM users WHERE id=?", user["id"])["balance"]
    transactions = all_rows(
        c.db,
        "SELECT id,date,title,amount,bookingId FROM ledger WHERE userId=? ORDER BY rowid DESC",
        user["id"],
    )
    return {"balance": balance, "transactions": transactions}


@router.post("/wallet/topup")
def topup(c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    user = c.require("client")
    check(c.demo, "Пополнение без списания денег выключено", 403)
    amount = integer(body.get("amount"), 100, 1_000_000)
    check(amount % 10 == 0, "Сумма должна быть кратна 10 ₸")
    key = text(body.get("requestId"), 10, 100)
    with transaction(c.db):
        ledger(c.db, user["id"], amount // 10, "Пополнение • деньги не списаны", f"topup:{user['id']}:{key}")
    return {"ok": True}


# --- Кабинет салона --------------------------------------------------------

def _write_entity(c: Ctx, table: str, body: dict) -> dict:
    user = c.require("business")
    item_id = text(body.get("id"), 1, 100)
    existing = one(c.db, f"SELECT * FROM {table} WHERE id=?", item_id)
    check(not existing or existing["businessId"] == user["businessId"], "Нет доступа к этой записи", 403)
    value = {"id": item_id, "businessId": user["businessId"], "name": text(body.get("name"), 2, 100)}
    if table == "services":
        value["price"] = integer(body.get("price"), 100, 10_000_000)
        value["durationMin"] = integer(body.get("durationMin"), 5, 480)
        value["prepaymentAmount"] = integer(body.get("prepaymentAmount"), 1, value["price"])
    else:
        value["specialty"] = text(body.get("specialty"), 2, 100)
        value["avatar"] = ""
    run(
        c.db,
        f"INSERT INTO {table}(id,businessId,data) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,active=1",
        item_id,
        user["businessId"],
        json.dumps(value, ensure_ascii=False),
    )
    return value


def _delete_entity(c: Ctx, table: str, item_id: str) -> dict:
    user = c.require("business")
    existing = one(c.db, f"SELECT * FROM {table} WHERE id=?", item_id)
    check(not existing or existing["businessId"] == user["businessId"], "Нет доступа к этой записи", 403)
    check(existing, "Запись не найдена", 404)
    column = ENTITY_TABLES[table]
    check(
        not one(c.db, f"SELECT 1 FROM bookings WHERE {column}=? AND status='confirmed'", item_id),
        "Есть активные записи. Сначала завершите их.",
        409,
    )
    if table == "masters":
        check(
            not one(c.db, "SELECT 1 FROM users WHERE masterId=?", item_id),
            "Сначала отключите аккаунт сотрудника; удаление связанного мастера недоступно",
            409,
        )
    run(c.db, f"UPDATE {table} SET active=0 WHERE id=?", item_id)
    return {"ok": True}


@router.post("/services")
def write_service(c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    return _write_entity(c, "services", body)


@router.delete("/services/{item_id}")
def delete_service(item_id: str, c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    return _delete_entity(c, "services", item_id)


@router.post("/masters")
def write_master(c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    return _write_entity(c, "masters", body)


@router.delete("/masters/{item_id}")
def delete_master(item_id: str, c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    return _delete_entity(c, "masters", item_id)


@router.post("/invites")
def create_invite(c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    user = c.require("business")
    master_id = text(body.get("masterId"), 1, 100)
    email = text(body.get("email"), 5, 254).lower()
    check(EMAIL_RE.match(email), "Введите корректный email")
    check(
        one(c.db, "SELECT 1 FROM masters WHERE id=? AND businessId=? AND active=1", master_id, user["businessId"]),
        "Мастер не найден",
        404,
    )
    check(
        not one(c.db, "SELECT 1 FROM users WHERE email=? OR masterId=?", email, master_id),
        "Аккаунт с этой почтой или для этого мастера уже существует",
        409,
    )
    code = new_token()
    expires = now_ms() + 72 * 3600_000
    with transaction(c.db):
        run(c.db, "DELETE FROM invites WHERE masterId=?", master_id)
        run(c.db, "INSERT INTO invites VALUES (?,?,?,?,?,0)", sha256(code), user["businessId"], master_id, email, expires)
    return {"code": code, "expires": expires, "email": email}


@router.get("/settings")
def get_settings(c: Ctx = Depends(get_ctx)):
    user = c.require("business")
    business = jsonData(c.db, "businesses", user["businessId"]) or {}
    current = one(c.db, "SELECT * FROM settings WHERE businessId=?", user["businessId"])
    return {**business, **(json.loads(current["data"]) if current else {})}


@router.post("/settings")
def save_settings(c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    user = c.require("business")
    business = jsonData(c.db, "businesses", user["businessId"]) or {}
    nxt = {
        **business,
        "name": text(body.get("name"), 2, 100),
        "address": text(body.get("address"), 5, 200),
        "description": text(body.get("description") or "", 0, 600),
        "policy": "Бесплатная отмена не позднее чем за 24 часа до визита. При более поздней отмене или неявке предоплата не возвращается.",
    }
    if body.get("category"):
        check(body["category"] in CATEGORIES, "Выберите категорию")
        nxt["category"] = body["category"]
    if body.get("district"):
        nxt["district"] = text(body["district"], 1, 60)
    for key, low, high in (("lat", -90, 90), ("lng", -180, 180)):
        if key not in body:
            continue
        if body[key] is None or body[key] == "":
            nxt[key] = None
            continue
        try:
            number = float(body[key])
        except (TypeError, ValueError):
            number = math.nan
        check(math.isfinite(number) and low <= number <= high, "Неверные координаты")
        nxt[key] = number
    check(
        (nxt.get("lat") is None) == (nxt.get("lng") is None),
        "Укажите обе координаты или оставьте оба поля пустыми",
    )
    with transaction(c.db):
        run(c.db, "UPDATE businesses SET data=? WHERE id=?", json.dumps(nxt, ensure_ascii=False), user["businessId"])
        run(
            c.db,
            "INSERT INTO settings(businessId,data) VALUES (?,?) ON CONFLICT(businessId) DO UPDATE SET data=excluded.data",
            user["businessId"],
            json.dumps(nxt, ensure_ascii=False),
        )
    return {"ok": True}


@router.get("/plan")
def get_plan(c: Ctx = Depends(get_ctx)):
    user = c.require("business")
    row = one(c.db, "SELECT plan FROM settings WHERE businessId=?", user["businessId"])
    return row["plan"] if row else "free"


@router.post("/plan")
def set_plan(c: Ctx = Depends(get_ctx), body: dict = Depends(json_body)):
    user = c.require("business")
    check(c.demo, "Платные тарифы ещё не подключены", 503)
    check(body.get("id") in ("free", "pro", "business"), "Неизвестный тариф")
    run(
        c.db,
        "INSERT INTO settings(businessId,data,plan) VALUES (?,'{}',?) ON CONFLICT(businessId) DO UPDATE SET plan=excluded.plan",
        user["businessId"],
        body["id"],
    )
    return {"ok": True}


@router.get("/analytics")
def analytics(days: str | None = Query(None), c: Ctx = Depends(get_ctx)):
    user = c.require("business")
    try:
        period = float(days) if days else 7
    except ValueError:
        period = math.nan
    check(period in (7, 30), "Неверный период")
    period = int(period)
    rows = all_rows(
        c.db,
        "SELECT * FROM bookings WHERE businessId=? AND date>=? AND date<=?",
        user["businessId"],
        date_at(1 - period),
        date_at(),
    )

    def count(status: str) -> int:
        return sum(1 for b in rows if b["status"] == status)

    def revenue(day_rows) -> int:
        return sum(b["price"] for b in day_rows if b["status"] == "completed")

    no_show, completed = count("no_show"), count("completed")
    rate = math.floor((no_show / (completed + no_show)) * 100 + 0.5) if completed + no_show else 0
    chart = []
    for i in range(period):
        day_date = date_at(i - period + 1)
        day = [b for b in rows if b["date"] == day_date]
        chart.append({
            "date": day_date,
            "revenue": revenue(day),
            "completed": sum(1 for b in day if b["status"] == "completed"),
            "noShow": sum(1 for b in day if b["status"] == "no_show"),
            "cancelled": sum(1 for b in day if b["status"] == "cancelled"),
        })
    return {
        "days": period,
        "total": len(rows),
        "completed": completed,
        "noShow": no_show,
        "cancelled": count("cancelled"),
        "revenue": revenue(rows),
        "noShowRate": rate,
        "lostRevenue": sum(max(0, b["price"] - b["prepaymentPaid"]) for b in rows if b["status"] == "no_show"),
        "chart": chart,
    }


# --- Помощник и внешний каталог -------------------------------------------

@router.post("/assistant")
def assistant(request: Request, body: dict = Depends(json_body)):
    state = request.app.state
    state.limiter.hit("ai:" + client_ip(request), 40)
    history = body.get("history")
    if history is None:
        history = []
    check(isinstance(history, list) and len(history) <= 4, "Слишком длинная история поиска")
    context = [text(value, 2, 600) for value in history]
    message = text(body.get("message"), 2, 600)
    # Сетевой вызов ИИ идёт без блокировки базы; блокируется только чтение каталога.
    interpreted = discovery.interpret_query(message, context, os.environ)
    with state.lock:
        return discovery.search_places(state.db, interpreted)


@router.get("/places")
def places(request: Request, q: str | None = Query(None)):
    request.app.state.limiter.hit("places:" + client_ip(request), 40)
    return discovery.external_places(text(q or "Салоны красоты", 2, 100), os.environ)


# --- Приложение ------------------------------------------------------------

def create_app(conn: sqlite3.Connection, demo: bool = False) -> FastAPI:
    app = FastAPI(title="TIAO", docs_url=None, redoc_url=None, openapi_url=None)
    app.state.db = conn
    app.state.demo = demo
    app.state.lock = threading.Lock()
    app.state.limiter = RateLimiter()

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(ApiError)
    async def api_error(request: Request, exc: ApiError):
        return JSONResponse({"error": exc.message}, status_code=exc.status)

    @app.exception_handler(sqlite3.Error)
    async def db_error(request: Request, exc: sqlite3.Error):
        if "SLOT_CONFLICT" in str(exc):
            return JSONResponse({"error": "Это время уже занято. Выберите другое."}, status_code=409)
        log.exception("Database error")
        return JSONResponse({"error": "Не удалось выполнить запрос. Попробуйте ещё раз."}, status_code=500)

    app.include_router(router)

    @app.api_route(
        "/{full_path:path}",
        methods=["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        include_in_schema=False,
    )
    def frontend(full_path: str, request: Request):
        """Собранный интерфейс из dist/ и SPA-фолбэк на index.html. Неизвестный /api/* — 404."""
        if full_path == "api" or full_path.startswith("api/"):
            raise ApiError(404, "Маршрут не найден")
        if request.method not in ("GET", "HEAD"):
            raise ApiError(405, "Метод не поддерживается")
        base = (ROOT / "dist").resolve()
        target = (base / full_path).resolve()
        if target != base and base not in target.parents:
            raise ApiError(400, "Недопустимый путь")
        if not target.is_file():
            target = base / "index.html"
        if not target.exists():
            return PlainTextResponse("API TIAO работает. Для интерфейса: npm run dev или npm run build.")
        cache = "no-cache" if target.name == "index.html" else "public,max-age=3600"
        return FileResponse(target, headers={"Cache-Control": cache})

    return app
