"""Защита изменяющих запросов: Origin, JSON, размер тела.

Заменяет прежний proxy-тест: теперь проверяется сам API, а не конфигурация Vite.
"""

import json

import pytest
from fastapi.testclient import TestClient

from server.app import create_app
from server.db import open_db
from server.seed import seed


@pytest.fixture
def client():
    db = open_db(":memory:")
    seed(db)
    yield TestClient(create_app(db, demo=True), base_url="http://127.0.0.1:3001")
    db.close()


LOGIN = {"email": "client@tiao.demo", "password": "TiaoDemo2026!"}


def test_same_origin_login_and_session_work(client):
    response = client.post("/api/auth/login", json=LOGIN, headers={"origin": "http://127.0.0.1:3001"})
    assert response.status_code == 200
    assert client.get("/api/auth/me").json()["email"] == "client@tiao.demo"
    assistant = client.post("/api/assistant", json={"message": "Стрижка до 5000"}, headers={"origin": "http://127.0.0.1:3001"})
    assert assistant.status_code == 200
    assert assistant.json()["alternatives"]


def test_foreign_origin_is_rejected_even_with_forwarded_headers(client):
    response = client.post(
        "/api/auth/login",
        json=LOGIN,
        headers={"origin": "https://foreign.example", "x-forwarded-host": "foreign.example", "x-forwarded-proto": "https"},
    )
    assert response.status_code == 403
    assert "другого сайта" in response.json()["error"]


def test_mutating_request_requires_json(client):
    response = client.post("/api/auth/login", content=json.dumps(LOGIN), headers={"content-type": "text/plain"})
    assert response.status_code == 415


def test_oversized_body_is_rejected(client):
    response = client.post("/api/auth/login", json={"email": "x" * 20000, "password": "y"})
    assert response.status_code == 413


def test_public_origin_from_environment_is_allowed(monkeypatch, client):
    monkeypatch.setenv("PUBLIC_ORIGIN", "https://tiao.example")
    response = client.post("/api/auth/login", json=LOGIN, headers={"origin": "https://tiao.example"})
    assert response.status_code == 200
