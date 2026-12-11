"""Сквозные проверки API: роли, кошелёк, бронирование, кабинет салона.

Перенос из app.test.mjs. Каждый «актёр» — отдельный клиент с собственной cookie.
"""

import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from server.app import create_app
from server.auth import sha256
from server.db import date_at, one, open_db, run
from server.seed import seed

PASSWORD = "TestingPass2026!"


def call(client, method, path, body=None, headers=None):
    kwargs = {"headers": headers or {}}
    if method != "GET":
        kwargs["json"] = {} if body is None else body
    response = client.request(method, "/api" + path, **kwargs)
    data = response.json() if response.content else None
    return response.status_code, data


def registration(email, role="client", **extra):
    return {"name": "Тестовый клиент", "email": email, "password": PASSWORD, "role": role, **extra}


@pytest.fixture
def world():
    db = open_db(":memory:")
    seed(db)
    app = create_app(db, demo=True)
    yield db, app
    db.close()


def test_end_to_end_api_authorization_and_money_invariants(world):
    db, app = world
    anon, a, b, owner, master, outsider = (TestClient(app) for _ in range(6))

    # Анонимный доступ к приватным данным закрыт.
    assert call(anon, "GET", "/bookings")[0] == 401
    assert call(anon, "GET", "/analytics")[0] == 401

    # Регистрация: отдельные аккаунты, пароль захэширован, дубликаты запрещены.
    status, data = call(a, "POST", "/auth/register", registration("alpha@example.test"))
    assert status == 201
    assert "password" not in data
    assert data["tokensBalance"] == 0
    assert "TestingPass" not in one(db, "SELECT password FROM users WHERE email=?", "alpha@example.test")["password"]
    assert call(b, "POST", "/auth/register", registration("beta@example.test"))[0] == 201
    assert call(anon, "POST", "/auth/register", registration("ALPHA@example.test"))[0] == 409
    assert call(anon, "POST", "/auth/register", registration("bad", "client"))[0] == 400

    # Вход: неверный пароль — 401; сессия живёт, выход её удаляет.
    assert call(anon, "POST", "/auth/login", {"email": "alpha@example.test", "password": "bad"})[0] == 401
    assert call(anon, "POST", "/auth/login", {"email": "alpha@example.test", "password": PASSWORD})[0] == 200
    assert call(anon, "GET", "/auth/me")[1]["email"] == "alpha@example.test"
    assert call(anon, "POST", "/auth/logout", {})[0] == 200
    assert call(anon, "GET", "/auth/me")[1] is None

    # Роли назначает сервер: демо-владелец и мастер, посторонний салон.
    call(owner, "POST", "/auth/login", {"email": "owner@tiao.demo", "password": "TiaoDemo2026!"})
    call(master, "POST", "/auth/login", {"email": "master@tiao.demo", "password": "TiaoDemo2026!"})
    call(
        outsider,
        "POST",
        "/auth/register",
        registration(
            "outsider@example.test", "business", businessName="Другой салон", address="Астана, тестовый адрес 15"
        ),
    )
    assert call(outsider, "GET", "/bookings")[1] == []
    services = call(a, "GET", "/services")[1]
    service = next(s for s in services if s["businessId"] == "b1")
    first_master = next(m for m in call(a, "GET", "/masters")[1] if m["businessId"] == "b1")
    assert call(a, "POST", "/services", {**service, "price": 1})[0] == 403
    assert call(outsider, "POST", "/services", service)[0] == 403
    service = {**service, "durationMin": 90, "price": 6000, "prepaymentAmount": 2000}
    assert call(owner, "POST", "/services", service)[0] == 200
    assert call(master, "GET", "/analytics")[0] == 403

    # Кошелёк: курс 1:10, повторный topup с тем же requestId не начисляет дважды.
    topup = {"amount": 1000, "requestId": "topup-test-0001"}
    assert call(a, "POST", "/wallet/topup", topup)[0] == 200
    assert call(a, "POST", "/wallet/topup", topup)[0] == 200
    assert call(a, "GET", "/wallet")[1]["balance"] == 100
    assert call(b, "GET", "/wallet")[1]["balance"] == 0
    assert call(a, "POST", "/wallet/topup", {"amount": -100, "requestId": "invalid-00001"})[0] == 400
    assert call(a, "POST", "/wallet/topup", {"amount": 101, "requestId": "invalid-00002"})[0] == 400

    def draft(**overrides):
        return {
            "serviceId": service["id"],
            "masterId": first_master["id"],
            "date": date_at(10),
            "time": "10:00",
            "comment": "API test",
            "useTokens": True,
            **overrides,
        }

    # Ошибка оплаты ничего не меняет.
    assert call(a, "POST", "/bookings", {**draft(), "fail": True})[0] == 402
    assert call(a, "GET", "/wallet")[1]["balance"] == 100
    assert call(a, "GET", "/bookings")[1] == []

    # Запись списывает 100 токенов (= 1000 ₸), видна только владельцу.
    status, booking = call(a, "POST", "/bookings", draft())
    assert status == 201
    assert booking["tokensUsed"] == 100
    assert booking["prepaymentPaid"] == 2000
    assert call(a, "GET", "/wallet")[1]["balance"] == 0
    assert call(b, "GET", "/bookings")[1] == []
    assert call(b, "POST", f"/bookings/{booking['id']}/cancel")[0] == 404
    assert call(outsider, "POST", f"/bookings/{booking['id']}/status", {"status": "completed"})[0] == 404
    assert call(a, "POST", f"/bookings/{booking['id']}/status", {"status": "completed"})[0] == 403
    assert call(master, "POST", f"/bookings/{booking['id']}/status", {"status": "completed"})[0] == 409
    assert all(x["masterId"] == first_master["id"] for x in call(master, "GET", "/bookings")[1])

    # Пересечение по длительности и гонка двух клиентов не дают двойной записи.
    assert call(b, "POST", "/bookings", draft(time="10:30"))[0] == 409
    first, second = call(a, "POST", "/bookings", draft(time="18:00")), call(b, "POST", "/bookings", draft(time="18:00"))
    assert sorted([first[0], second[0]]) == [201, 409]
    slots = call(a, "GET", f"/slots?masterId={first_master['id']}&serviceId={service['id']}&date={date_at(10)}")[1]
    assert next(s for s in slots if s["time"] == "10:30")["available"] is False

    # Отмена за сутки и больше возвращает токены один раз; повторная отмена — 409.
    assert call(a, "POST", f"/bookings/{booking['id']}/cancel")[1]["refunded"] is True
    assert call(a, "GET", "/wallet")[1]["balance"] == 100
    assert call(a, "POST", f"/bookings/{booking['id']}/cancel")[0] == 409
    assert call(a, "GET", "/wallet")[1]["balance"] == 100
    assert call(b, "POST", "/bookings", draft())[0] == 201

    # Некорректные мастер, дата и подделанные суммы отклоняются или игнорируются.
    assert call(a, "POST", "/bookings", draft(masterId="missing"))[0] == 400
    assert call(a, "POST", "/bookings", draft(date="2026-02-31"))[0] == 400
    assert call(a, "POST", "/bookings", draft(time="23:30"))[0] == 409
    status, forged = call(
        a,
        "POST",
        "/bookings",
        draft(date=date_at(11), tokensUsed=-500, businessId="other", price=1, prepaymentPaid=0),
    )
    assert status == 201
    assert forged["price"] == 6000
    assert forged["businessId"] == "b1"
    assert forged["tokensUsed"] == 100

    # Приглашение мастера: одноразовое, привязанное к почте.
    assert call(anon, "POST", "/auth/register", registration("staff@example.test", "master", inviteCode="invented-code-000000000000"))[0] == 403
    assert call(owner, "POST", "/masters", {"id": "test-master", "businessId": "b1", "name": "Новый мастер", "specialty": "Стрижки"})[0] == 200
    status, invite = call(owner, "POST", "/invites", {"masterId": "test-master", "email": "staff@example.test"})
    assert status == 200
    assert call(anon, "POST", "/auth/register", registration("wrong@example.test", "master", inviteCode=invite["code"]))[0] == 403
    status, joined = call(anon, "POST", "/auth/register", registration("staff@example.test", "master", inviteCode=invite["code"]))
    assert status == 201
    assert joined["masterId"] == "test-master"
    assert call(anon, "GET", "/bookings")[1] == []
    assert call(a, "POST", "/auth/register", registration("reuse@example.test", "master", inviteCode=invite["code"]))[0] == 403

    # Завершение начисляет бонус один раз; аналитика хранит историческую цену.
    beta_id = one(db, "SELECT id FROM users WHERE email=?", "beta@example.test")["id"]
    run(
        db,
        "INSERT INTO bookings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        "test-past",
        beta_id,
        "b1",
        first_master["id"],
        service["id"],
        date_at(-20),
        "18:00",
        1080,
        60,
        "confirmed",
        7000,
        2000,
        0,
        "Историческая услуга",
        "Клиент",
        "",
        1,
    )
    before = call(owner, "GET", "/analytics?days=30")[1]["revenue"]
    assert call(master, "POST", "/bookings/test-past/status", {"status": "completed"})[0] == 200
    assert call(master, "POST", "/bookings/test-past/status", {"status": "completed"})[0] == 409
    assert call(b, "GET", "/wallet")[1]["balance"] == 7
    call(owner, "POST", "/services", {**service, "price": 99999})
    assert call(owner, "GET", "/analytics?days=30")[1]["revenue"] == before + 7000
    assert call(outsider, "GET", "/analytics?days=30")[1]["revenue"] == 0

    # CSRF, эскалация роли и удаление активной услуги заблокированы.
    assert call(a, "POST", "/wallet/topup", {"amount": 1000, "requestId": "csrf-test-11111"}, {"origin": "https://evil.example"})[0] == 403
    before_profile = call(b, "GET", "/auth/me")[1]
    status, profile = call(
        b,
        "PATCH",
        "/auth/profile",
        {**before_profile, "phone": "", "role": "business", "businessId": "b1", "balance": 99999},
    )
    assert profile["role"] == "client"
    assert profile["businessId"] is None
    assert profile["tokensBalance"] == 7
    assert call(owner, "DELETE", f"/services/{service['id']}")[0] == 409

    # Помощник без ключа ИИ честно работает по правилам и соблюдает каталог.
    status, result = call(a, "POST", "/assistant", {"message": "Маникюр до 10 000 ₸"})
    assert status == 200
    assert result["mode"] == "rules"
    assert all(x["category"] == "Ногтевой сервис" for x in result["results"])
    assert call(a, "GET", "/places?q=Салоны")[1]["enabled"] is False

    # Настройки салона сохраняют координаты и не перезаписывают чужой салон.
    settings = call(outsider, "GET", "/settings")[1]
    status, _ = call(
        outsider,
        "POST",
        "/settings",
        {**settings, "name": "Новый филиал", "category": "Барбершопы", "district": "Нура", "lat": "51.13", "lng": "71.42", "id": "b1"},
    )
    assert status == 200
    updated = call(outsider, "GET", "/settings")[1]
    assert updated["lat"] == 51.13
    assert updated["category"] == "Барбершопы"
    assert updated["id"] != "b1"
    assert call(outsider, "POST", "/settings", {**updated, "lat": "", "lng": "71.42"})[0] == 400
    assert call(owner, "GET", "/settings")[1]["name"] == "OLD BOY Barbershop"


def test_clean_mode_disables_demo_accounts_and_payments():
    db = open_db(":memory:")
    seed(db)
    client = TestClient(create_app(db, demo=False))
    try:
        assert call(client, "POST", "/auth/login", {"email": "owner@tiao.demo", "password": "TiaoDemo2026!"})[0] == 403
        status, _ = call(client, "POST", "/auth/register", registration("clean@example.test"))
        assert status == 201
        assert call(client, "POST", "/wallet/topup", {"amount": 1000, "requestId": "clean-test-0001"})[0] == 403
    finally:
        db.close()


def test_accounts_sessions_and_ledger_survive_a_full_restart():
    with tempfile.TemporaryDirectory(prefix="tiao-test-") as directory:
        path = str(Path(directory) / "db.sqlite")
        db = open_db(path)
        client = TestClient(create_app(db, demo=True))
        status, _ = call(client, "POST", "/auth/register", registration("persistent@example.test"))
        assert status == 201
        call(client, "POST", "/wallet/topup", {"amount": 1000, "requestId": "persistent-0001"})
        cookie = client.cookies.get("tiao_session")
        db.close()

        db = open_db(path)
        try:
            fresh = TestClient(create_app(db, demo=True))
            fresh.cookies.set("tiao_session", cookie)
            assert call(fresh, "GET", "/auth/me")[1]["email"] == "persistent@example.test"
            wallet = call(fresh, "GET", "/wallet")[1]
            assert wallet["balance"] == 100
            assert len(wallet["transactions"]) == 1
            assert one(db, "SELECT 1 FROM sessions WHERE hash=?", sha256(cookie))
        finally:
            db.close()
