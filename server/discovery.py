"""Подбор мест: ИИ-фильтры (если настроен ключ) или запасной разбор по правилам."""

import math
import os
from urllib.parse import quote

import httpx

from .ai import DISTRICTS, extract_intent
from .nlu import AUDIENCE_LABELS, AUDIENCE_PATTERNS, SERVICE_DEFINITIONS, fallback_filters
from .db import all_rows, parse_data
from .errors import ApiError

ENCODE_URI_SAFE = "-_.!~*'()"  # как у encodeURIComponent


def money(value: float) -> str:
    return f"{int(value):,}".replace(",", " ") + " ₸"


def _sort_key(place: dict):
    matched = place.get("matchedService")
    price = matched["price"] if matched else math.inf
    return (price, -int(bool(place.get("bookable"))), -(place.get("rating") or 0))


def interpret_query(
    message: str,
    history=(),
    env=None,
    http_client: httpx.Client | None = None,
) -> dict:
    """Сетевой шаг (ИИ или правила). Выполняется БЕЗ блокировки базы."""
    filters = fallback_filters(message, history)
    mode, provider = "rules", None
    notice = "Подбор по услуге, бюджету и району."
    try:
        interpreted = extract_intent(message, history=history, env=env, http_client=http_client)
        if interpreted:
            filters = interpreted["filters"]
            mode, provider = "ai", interpreted["provider"]
            notice = "Услуги и цены взяты из каталога TIAO. Свободное время уточняется при записи."
    except Exception:  # любая ошибка ИИ — честный запасной поиск без деталей провайдера
        notice = "ИИ временно недоступен. Использую обычный поиск по услуге и указанным условиям."
    return {"filters": filters, "mode": mode, "provider": provider, "notice": notice}


def assist(
    db,
    message: str,
    history=(),
    env=None,
    http_client: httpx.Client | None = None,
) -> dict:
    return search_places(db, interpret_query(message, history, env, http_client))


def search_places(db, interpreted: dict) -> dict:
    """Чтение каталога из БД по уже разобранным фильтрам."""
    filters = interpreted["filters"]
    mode, provider, notice = interpreted["mode"], interpreted["provider"], interpreted["notice"]
    businesses = parse_data(all_rows(db, "SELECT data FROM businesses"))
    services = parse_data(all_rows(db, "SELECT data FROM services WHERE active=1"))
    excluded = filters.get("excludedCategories") or []
    keyword = (filters.get("keyword") or "").lower().strip()
    service_key = filters.get("service")
    audience = filters.get("audience")
    budget = filters.get("budget")

    matching = []
    for business in businesses:
        if (
            (filters.get("category") and business.get("category") != filters["category"])
            or business.get("category") in excluded
            or (filters.get("bookableOnly") and not business.get("bookable"))
            or (filters.get("district") and business.get("district") != filters["district"])
        ):
            continue
        place_matches = not keyword or keyword in f"{business['name']} {business['category']}".lower()
        # Каждое ограничение по услуге и её цене относится к ОДНОЙ и той же услуге.
        own = sorted(
            (
                s
                for s in services
                if s.get("businessId") == business["id"]
                and (not service_key or SERVICE_DEFINITIONS[service_key][1].search(s["name"]))
                and (not audience or AUDIENCE_PATTERNS[audience].search(s["name"]))
                and (place_matches or (keyword and keyword in s["name"].lower()))
                and isinstance(s.get("price"), (int, float))
                and s["price"] >= 0
            ),
            key=lambda s: s["price"],
        )
        if (service_key or audience or budget or not place_matches) and not own:
            continue
        matched = None
        if own:
            matched = {
                "id": own[0]["id"],
                "name": own[0]["name"],
                "price": own[0]["price"],
                "durationMin": own[0]["durationMin"],
            }
        matching.append({**business, "matchedService": matched})
    matching.sort(key=_sort_key)

    exact = [
        b for b in matching if not budget or (b["matchedService"] and b["matchedService"]["price"] <= budget)
    ]
    results = exact[:6]
    alternatives = []
    if not results and budget:
        alternatives = [
            {**b, "priceDifference": b["matchedService"]["price"] - budget}
            for b in matching
            if b["matchedService"] and b["matchedService"]["price"] > budget
        ][:3]

    # Районы: у мест без известного района фильтр по району их не пропускает — говорим об этом.
    district_note = ""
    if filters.get("district"):
        unknown = sum(1 for b in businesses if b.get("district") not in DISTRICTS)
        if unknown:
            district_note = (
                f" Район не указан в каталоге у {unknown} мест — они не попали в подборку по району."
            )

    chips = [
        label for label in [
            SERVICE_DEFINITIONS[service_key][0] if service_key in SERVICE_DEFINITIONS else None,
            AUDIENCE_LABELS.get(audience),
            filters.get("category"),
            filters.get("keyword"),
            f"До {money(budget)}" if budget else None,
            filters.get("district"),
            "Онлайн-запись" if filters.get("bookableOnly") else None,
            *[f"Без: {c}" for c in excluded],
        ] if label
    ]

    actions = []
    if results:
        answer = (
            f"Подходящих мест: {len(exact)}."
            + (" Показываю первые 6." if len(exact) > len(results) else "")
            + (
                " Указанная услуга укладывается в ваш бюджет."
                if budget
                else " Выберите место, чтобы посмотреть услуги и время."
            )
        )
    elif alternatives:
        minimum = alternatives[0]["matchedService"]["price"]
        answer = (
            f"В каталоге нет подходящей услуги до {money(budget)}. Самый недорогой найденный вариант — "
            f"{money(minimum)}, на {money(minimum - budget)} выше бюджета. Ниже — варианты дороже "
            "указанной суммы; исходный бюджет не изменён."
        )
        actions.append({
            "label": f"Искать до {money(minimum)}",
            "message": f"Измени только бюджет на {minimum} тенге, остальные условия оставь прежними",
        })
    elif budget:
        answer = (
            "В каталоге нет подтверждённых услуг с известной ценой по этим условиям. "
            "Это не означает, что таких услуг нет в Астане: у части мест прайс ещё не добавлен."
        )
    else:
        answer = "По этим условиям в каталоге пока нет подходящих услуг. Уточните название услуги или посмотрите другие места на карте."

    if not results and filters.get("district"):
        actions.append({
            "label": "Все районы",
            "message": "Убери только ограничение по району, остальные условия оставь прежними",
        })

    return {
        "mode": mode,
        "provider": provider,
        "notice": notice + district_note,
        "filters": {k: v for k, v in filters.items() if v is not None},
        "results": results,
        "alternatives": alternatives,
        "chips": chips,
        "actions": actions,
        "message": answer,
    }


def external_places(query: str, env=None, http_client: httpx.Client | None = None) -> dict:
    env = os.environ if env is None else env
    key = env.get("DGIS_API_KEY")
    if not key:
        return {
            "enabled": False,
            "items": [],
            "message": "Для поиска в 2ГИС нужен ключ API. Открытый каталог OSM доступен на карте.",
        }
    client = http_client or httpx.Client(timeout=15)
    try:
        response = client.get(
            "https://catalog.api.2gis.com/3.0/items",
            params={
                "q": query,
                "location": "71.4304,51.1282",
                "radius": "20000",
                "type": "branch",
                "page_size": "20",
                "fields": "items.point",
                "key": key,
            },
        )
    except httpx.HTTPError as exc:
        raise ApiError(502, "2ГИС сейчас недоступен") from exc
    finally:
        if http_client is None:
            client.close()
    if response.status_code != 200:
        raise ApiError(502, "2ГИС сейчас недоступен")
    result = response.json()
    if (result.get("meta") or {}).get("code") != 200:
        raise ApiError(502, "2ГИС не вернул результат. Проверьте доступ ключа на сервере.")
    return {
        "enabled": True,
        "items": [
            {
                "id": v.get("id"),
                "name": v.get("name"),
                "address": v.get("address_name") or "",
                "url": f"https://2gis.kz/astana/firm/{quote(str(v.get('id')), safe=ENCODE_URI_SAFE)}",
            }
            for v in (result.get("result") or {}).get("items") or []
        ],
        "message": "Результаты 2ГИС. Наличие записи в TIAO не подтверждено.",
    }
