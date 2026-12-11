"""Импорт салонов Астаны через ОФИЦИАЛЬНЫЙ API 2ГИС: python -m server.import_2gis

Нужен ключ DGIS_API_KEY (его выдаёт 2ГИС). Парсинг сайта 2ГИС здесь намеренно не сделан:
это нарушает условия использования. Используйте данные по условиям вашего договора с 2ГИС:
проверьте лицензию на хранение и показ, требования к атрибуции и сроки кэширования.
В ответе API нет цен и свободного времени — карточки помечаются как каталожные.
"""

import json
import os
import re
import sys
from datetime import datetime, timezone

import httpx
from dotenv import load_dotenv

from .db import ROOT, open_db, run, transaction

API = "https://catalog.api.2gis.com/3.0/items"
ASTANA_CENTER = "71.4304,51.1282"
RADIUS_M = "20000"
QUERIES = ["салон красоты", "барбершоп", "маникюр", "массаж и спа", "наращивание ресниц брови"]
PAGE_SIZE = 50
MAX_PAGES = 20  # защита от бесконечной пагинации
SNAPSHOT = ROOT / "server" / "catalog" / "astana-2gis.json"


def category_of(name: str, rubrics: list[str]) -> str:
    text = " ".join([name, *rubrics]).lower()
    if re.search(r"барбер|barber", text):
        return "Барбершопы"
    if re.search(r"маник|ногт|nail", text):
        return "Ногтевой сервис"
    if re.search(r"массаж|спа|spa", text):
        return "Массаж и SPA"
    if re.search(r"бров|ресниц", text):
        return "Брови и ресницы"
    return "Салоны красоты"


def fetch_items(key: str, client: httpx.Client) -> list[dict]:
    seen: dict[str, dict] = {}
    for query in QUERIES:
        for page in range(1, MAX_PAGES + 1):
            response = client.get(
                API,
                params={
                    "q": query,
                    "location": ASTANA_CENTER,
                    "radius": RADIUS_M,
                    "type": "branch",
                    "page": str(page),
                    "page_size": str(PAGE_SIZE),
                    "fields": "items.point,items.address,items.rubrics",
                    "key": key,
                },
            )
            response.raise_for_status()
            body = response.json()
            if (body.get("meta") or {}).get("code") != 200:
                raise RuntimeError(f"2ГИС вернул код {body.get('meta', {}).get('code')}")
            result = body.get("result") or {}
            items = result.get("items") or []
            for item in items:
                seen.setdefault(str(item["id"]), item)
            total = result.get("total") or 0
            if not items or page * PAGE_SIZE >= total:
                break
    return list(seen.values())


def build_businesses(items: list[dict]) -> list[dict]:
    imported_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
    businesses = []
    for item in items:
        point = item.get("point") or {}
        if point.get("lat") is None or point.get("lon") is None:
            continue
        rubrics = [r.get("name", "") for r in item.get("rubrics") or [] if isinstance(r, dict)]
        name = item.get("name") or ""
        if not name:
            continue
        businesses.append({
            "id": f"2gis-{item['id']}",
            "name": name,
            "category": category_of(name, rubrics),
            "district": "Не указан",
            "city": "Астана",
            "address": item.get("address_name") or "Адрес уточняется — смотрите точку на карте",
            "lat": point["lat"],
            "lng": point["lon"],
            "rating": 0,
            "reviewCount": 0,
            "image": "/salon.svg",
            "description": "Организация из каталога 2ГИС. Услуги, цены и актуальность работы уточняйте у салона. Онлайн-запись в TIAO ещё не подключена.",
            "today": False,
            "tag": "Каталог 2ГИС",
            "bookable": False,
            "source": "2gis",
            "sourceUrl": f"https://2gis.kz/astana/firm/{item['id']}",
            "openingHours": "",
            "importedAt": imported_at,
        })
    return businesses


def main() -> int:
    load_dotenv(ROOT / ".env")  # ключ берётся из .env в корне проекта
    key = (os.environ.get("DGIS_API_KEY") or "").strip()
    if not key:
        print("DGIS_API_KEY не заполнен в .env. Ключ выдаёт 2ГИС по договору.", file=sys.stderr)
        return 2
    try:
        with httpx.Client(timeout=20) as client:
            items = fetch_items(key, client)
    except (httpx.HTTPError, RuntimeError, ValueError) as exc:
        print(f"Не удалось загрузить каталог 2ГИС: {exc}. Существующие данные сохранены.", file=sys.stderr)
        return 1
    businesses = build_businesses(items)
    SNAPSHOT.parent.mkdir(parents=True, exist_ok=True)
    SNAPSHOT.write_text(
        json.dumps({"source": "2GIS API", "businesses": businesses}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    conn = open_db()
    try:
        with transaction(conn):
            for b in businesses:
                run(
                    conn,
                    "INSERT INTO businesses VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
                    b["id"],
                    json.dumps(b, ensure_ascii=False),
                )
    finally:
        conn.close()
    print(f"Импортировано {len(businesses)} мест из 2ГИС.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
