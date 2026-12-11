"""Обновление снимка OSM: python -m server.import_osm (аналог npm run import:osm)."""

import json
import re
from datetime import datetime, timezone

import httpx

from .db import ROOT, open_db, run, transaction

# Все косметические и SPA-места в bbox Астаны: парикмахерские, салоны (beauty=*), массаж, спа.
QUERY = (
    "[out:json][timeout:60];("
    'nwr["shop"~"^(hairdresser|beauty|massage)$"](51.02,71.25,51.25,71.65);'
    'nwr["beauty"](51.02,71.25,51.25,71.65);'
    'nwr["amenity"="spa"](51.02,71.25,51.25,71.65);'
    ");out center tags;"
)
ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
SNAPSHOT = ROOT / "server" / "catalog" / "astana-osm.json"


def fetch_elements() -> list[dict]:
    last_error = None
    for endpoint in ENDPOINTS:
        try:
            response = httpx.post(
                endpoint,
                data={"data": QUERY},
                headers={"User-Agent": "TIAO/2.0.1 (Astana salon catalogue)"},
                timeout=55,
            )
            response.raise_for_status()
            return response.json()["elements"]
        except (httpx.HTTPError, ValueError, KeyError) as exc:
            last_error = exc
    raise RuntimeError(
        f"Не удалось загрузить OSM: {last_error}. Повторите позже; существующий каталог сохранён."
    )


def category_of(tags: dict) -> str:
    beauty = tags.get("beauty", "")
    if tags.get("shop") == "hairdresser":
        return "Барбершопы" if re.search(r"barber|барбер", tags.get("name", ""), re.I) else "Салоны красоты"
    if tags.get("shop") == "massage" or tags.get("amenity") == "spa" or beauty in ("massage", "spa"):
        return "Массаж и SPA"
    if beauty == "nails":
        return "Ногтевой сервис"
    if beauty in ("eyebrows", "eyelashes", "brows", "lashes"):
        return "Брови и ресницы"
    return "Салоны красоты"


def build_snapshot(elements: list[dict]) -> dict:
    imported_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
    businesses = []
    for v in elements:
        tags = v.get("tags") or {}
        if not (tags.get("name") or tags.get("name:ru")):
            continue
        lat = v.get("lat", (v.get("center") or {}).get("lat"))
        lng = v.get("lon", (v.get("center") or {}).get("lon"))
        if lat is None or lng is None:
            continue
        address = ", ".join(x for x in [tags.get("addr:street"), tags.get("addr:housenumber")] if x)
        businesses.append({
            "id": f"osm-{v['type']}-{v['id']}",
            "name": tags.get("name:ru") or tags.get("name"),
            "category": category_of(tags),
            "district": tags.get("addr:suburb") or "Не указан",
            "city": "Астана",
            "address": address or "Адрес уточняется — смотрите точку на карте",
            "lat": lat,
            "lng": lng,
            "rating": 0,
            "reviewCount": 0,
            "image": "/salon.svg",
            "description": "Организация из открытого каталога OpenStreetMap. Услуги, цены и актуальность работы уточняйте у салона. Онлайн-запись в TIAO ещё не подключена.",
            "today": False,
            "tag": "Открытый каталог",
            "bookable": False,
            "source": "osm",
            "sourceUrl": f"https://www.openstreetmap.org/{v['type']}/{v['id']}",
            "openingHours": tags.get("opening_hours", ""),
            "importedAt": imported_at,
        })
    return {
        "source": "OpenStreetMap contributors",
        "license": "ODbL 1.0",
        "attributionUrl": "https://www.openstreetmap.org/copyright",
        "importedAt": imported_at,
        "bbox": [51.02, 71.25, 51.25, 71.65],
        "businesses": businesses,
    }


def main() -> None:
    snapshot = build_snapshot(fetch_elements())
    SNAPSHOT.parent.mkdir(parents=True, exist_ok=True)
    SNAPSHOT.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
    conn = open_db()
    try:
        with transaction(conn):
            for b in snapshot["businesses"]:
                run(
                    conn,
                    "INSERT INTO businesses VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
                    b["id"],
                    json.dumps(b, ensure_ascii=False),
                )
    finally:
        conn.close()
    print(
        f"Импортировано {len(snapshot['businesses'])} объектов OSM. "
        "Каталог не является полным списком салонов города."
    )


if __name__ == "__main__":
    main()
