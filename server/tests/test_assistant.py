"""Помощник подбора: ИИ-путь (подставной ответ модели), запасной путь по правилам, фильтры.

Перенос из ai.test.mjs и filters.test.mjs. Сети нет: ответы Gemini даёт httpx.MockTransport.
"""

import json
import re

import httpx
import pytest

from server.ai import AIError, ai_provider, extract_intent, normalize_intent
from server.db import open_db, run
from server.discovery import assist
from server.seed import seed

ENV = {"GEMINI_API_KEY": "fake-test-key", "GEMINI_MODEL": "gemini-3.5-flash-lite"}
NO_AI = {}

INTENT = {
    "category": "Ногтевой сервис",
    "budget": 7000,
    "district": None,
    "keyword": None,
    "excludedCategories": ["Барбершопы"],
    "bookableOnly": True,
}
HAIRCUT = {
    "category": None,
    "service": "haircut",
    "audience": None,
    "budget": 5000,
    "district": None,
    "keyword": None,
    "excludedCategories": [],
    "bookableOnly": False,
}


def gemini_reply(payload=INTENT, finish="STOP") -> httpx.Response:
    return httpx.Response(
        200,
        json={"candidates": [{"finishReason": finish, "content": {"parts": [{"text": json.dumps(payload, ensure_ascii=False)}]}}]},
    )


def mock(handler) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler))


def fixed(response_factory):
    return mock(lambda request: response_factory())


@pytest.fixture
def db():
    conn = open_db(":memory:")
    seed(conn)
    yield conn
    conn.close()


# --- Разбор ответа модели и allowlist ---------------------------------------

def test_gemini_uses_official_endpoint_header_auth_and_bounded_context():
    seen = {}

    def handler(request: httpx.Request):
        seen["url"] = str(request.url)
        seen["key"] = request.headers["x-goog-api-key"]
        body = json.loads(request.content)
        seen["body"] = body
        return gemini_reply()

    result = extract_intent(
        "А теперь до 7 тысяч",
        history=["Нужен маникюр"],
        env=ENV,
        http_client=mock(handler),
    )
    assert seen["url"] == "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"
    assert "fake-test-key" not in seen["url"]
    assert seen["key"] == "fake-test-key"
    assert seen["body"]["generationConfig"]["responseMimeType"] == "application/json"
    text = seen["body"]["contents"][0]["parts"][0]["text"]
    assert "Нужен маникюр" in text and "А теперь до 7 тысяч" in text
    assert "fake-test-key" not in text
    assert "bookings" not in text
    assert result["provider"] == "gemini"
    assert result["filters"]["budget"] == 7000
    assert result["filters"]["bookableOnly"] is True


def test_no_configured_key_means_no_network_request():
    assert ai_provider({}) is None
    calls = []
    result = extract_intent("маникюр", env={}, http_client=mock(lambda r: calls.append(r) or gemini_reply()))
    assert result is None
    assert calls == []


def test_ai_values_are_allowlisted_and_unknown_fields_dropped():
    result = normalize_intent(
        {
            "category": "made-up",
            "budget": -1,
            "district": "secret",
            "keyword": " x " * 100,
            "excludedCategories": ["Барбершопы", "made-up", "Барбершопы"],
            "bookableOnly": "true",
            "apiKey": "secret",
            "sql": "DROP TABLE users",
        }
    )
    assert "category" not in result
    assert "budget" not in result
    assert "district" not in result
    assert len(result["keyword"]) == 80
    assert result["excludedCategories"] == ["Барбершопы"]
    assert result["bookableOnly"] is False
    assert "apiKey" not in result and "sql" not in result
    with pytest.raises(AIError):
        normalize_intent([])
    with pytest.raises(AIError):
        normalize_intent({})


def test_budget_returned_as_text_is_accepted():
    assert normalize_intent({"budget": "7 000"})["budget"] == 7000
    assert normalize_intent({"budget": "7000"})["budget"] == 7000
    assert "budget" not in normalize_intent({"budget": "много"})
    assert "budget" not in normalize_intent({"budget": -5})


@pytest.mark.parametrize(
    "response",
    [
        lambda: gemini_reply(INTENT, "MAX_TOKENS"),
        lambda: gemini_reply(INTENT, "SAFETY"),
        lambda: httpx.Response(200, json={}),
        lambda: httpx.Response(200, text="not JSON"),
    ],
)
def test_blocked_truncated_and_malformed_responses_are_rejected(response):
    with pytest.raises(Exception):
        extract_intent("Маникюр", env=ENV, http_client=fixed(response))


def test_invalid_model_name_is_rejected_before_any_request():
    def boom(request):
        raise AssertionError("network must not be called")

    with pytest.raises(AIError, match="INVALID_AI_MODEL"):
        extract_intent("Маникюр", env={**ENV, "GEMINI_MODEL": "../../unsafe"}, http_client=mock(boom))


# --- Поиск по базе с ИИ-фильтрами -------------------------------------------

def test_ai_filters_query_database_and_cannot_invent_salons(db):
    result = assist(
        db,
        "Маникюр до семи тысяч",
        env=ENV,
        http_client=fixed(lambda: gemini_reply({**INTENT, "results": [{"id": "invented-salon"}]})),
    )
    assert result["mode"] == "ai"
    assert result["provider"] == "gemini"
    assert result["results"]
    assert all(
        b["category"] == "Ногтевой сервис" and b["bookable"] and b["id"] != "invented-salon"
        for b in result["results"]
    )
    assert "fake-test-key" not in json.dumps(result)


def test_quota_errors_and_outages_fall_back_honestly(db):
    result = assist(
        db,
        "Маникюр до 10 000 ₸",
        env=ENV,
        http_client=fixed(lambda: httpx.Response(429, text="fake-test-key private quota detail")),
    )
    assert result["mode"] == "rules"
    assert result["provider"] is None
    assert "временно недоступен" in result["notice"]
    assert result["results"]
    assert "fake-test-key" not in json.dumps(result)

    def timeout(request):
        raise httpx.ConnectTimeout("timeout")

    assert assist(db, "Маникюр", env=ENV, http_client=mock(timeout))["mode"] == "rules"


# --- Фильтры по правилам (без ключа ИИ) -------------------------------------

def test_haircut_under_5000_gives_priced_alternatives_without_pretending(db):
    result = assist(
        db,
        "Стрижка до 5000",
        history=["Маникюр до 10 000 ₸"],
        env=ENV,
        http_client=fixed(lambda: gemini_reply(HAIRCUT)),
    )
    assert result["results"] == []
    assert len(result["alternatives"]) == 3
    assert result["filters"]["budget"] == 5000
    assert "Стрижка" in result["chips"]
    for alt in result["alternatives"]:
        assert alt["matchedService"]["price"] == 6000
        assert re.search("стриж", alt["matchedService"]["name"], re.I)
        assert alt["priceDifference"] == 1000
    assert "убрать район" not in result["message"]
    assert "выше бюджета" in result["message"]
    assert len(result["actions"]) == 1
    assert "6000" in result["actions"][0]["message"]


def test_generic_haircut_includes_barbershops_and_salons_and_audience_is_respected(db):
    result = assist(db, "Стрижка до 10000", env=ENV, http_client=fixed(lambda: gemini_reply({**HAIRCUT, "budget": 10000})))
    assert any(b["category"] == "Барбершопы" for b in result["results"])
    assert any(b["category"] == "Салоны красоты" for b in result["results"])
    female = assist(
        db,
        "Женская стрижка до 10000",
        env=ENV,
        http_client=fixed(lambda: gemini_reply({**HAIRCUT, "budget": 10000, "audience": "female"})),
    )
    assert female["results"]
    assert all(re.search("Женская", b["matchedService"]["name"]) for b in female["results"])


def test_cheap_unrelated_service_never_qualifies_an_expensive_haircut(db):
    row = db.execute("SELECT data FROM services WHERE id=?", ("s3",)).fetchone()
    service = json.loads(row["data"])
    service["price"] = 500
    run(db, "UPDATE services SET data=? WHERE id=?", json.dumps(service, ensure_ascii=False), "s3")
    result = assist(db, "Стрижка до 5000", env=ENV, http_client=fixed(lambda: gemini_reply(HAIRCUT)))
    assert result["results"] == []
    assert all(b["matchedService"]["price"] == 6000 for b in result["alternatives"])


def test_specific_service_budget_does_not_use_a_cheaper_service_in_the_same_category(db):
    result = assist(
        db,
        "Педикюр до 7000",
        env=ENV,
        http_client=fixed(lambda: gemini_reply({**HAIRCUT, "service": "pedicure", "budget": 7000})),
    )
    assert result["results"] == []
    assert result["alternatives"]
    assert all(
        re.search("Педикюр", b["matchedService"]["name"]) and b["matchedService"]["price"] == 9000
        for b in result["alternatives"]
    )


def test_alternatives_keep_district_and_exclusions_and_offer_all_districts(db):
    result = assist(
        db,
        "Стрижка до 5000",
        env=ENV,
        http_client=fixed(lambda: gemini_reply({**HAIRCUT, "district": "Нура", "excludedCategories": ["Барбершопы"]})),
    )
    assert all(b["district"] == "Нура" and b["category"] != "Барбершопы" for b in result["results"] + result["alternatives"])
    assert any(a["label"] == "Все районы" for a in result["actions"])
    fallback = assist(db, "Стрижка до 5000", env=NO_AI)
    assert fallback["mode"] == "rules"
    assert fallback["results"] == []
    assert fallback["alternatives"]


def test_provider_failure_keeps_haircut_context_for_budget_action(db):
    result = assist(
        db,
        "Измени только бюджет на 6000 тенге, остальные условия оставь прежними",
        history=["Маникюр до 10 000 ₸", "Стрижка до 5000"],
        env=ENV,
        http_client=fixed(lambda: httpx.Response(503, text="")),
    )
    assert result["mode"] == "rules"
    assert result["filters"]["service"] == "haircut"
    assert result["filters"]["budget"] == 6000
    assert result["results"]
    assert all(re.search("стриж", b["matchedService"]["name"], re.I) and b["matchedService"]["price"] <= 6000 for b in result["results"])


def test_offline_followup_removes_only_the_requested_constraint(db):
    result = assist(
        db,
        "Убери только ограничение по району, остальные условия оставь прежними",
        history=["Мужская стрижка до 6000 в Есильском районе"],
        env=NO_AI,
    )
    assert "district" not in result["filters"]
    assert result["filters"]["service"] == "haircut"
    assert result["filters"]["audience"] == "male"
    assert result["filters"]["budget"] == 6000
    assert result["results"]


# --- Районы и исключения, которые были сломаны ------------------------------

def test_district_in_locative_case_is_recognised_and_city_name_is_not_a_district(db):
    nura = assist(db, "Стрижка в Нуре до 7000", env=NO_AI)
    assert nura["filters"]["district"] == "Нура"
    assert nura["results"] == []
    assert nura["alternatives"]
    assert all(b["district"] == "Нура" for b in nura["alternatives"])
    assert all(b["matchedService"]["price"] > 7000 for b in nura["alternatives"])
    assert "выше бюджета" in nura["message"]
    assert "district" not in assist(db, "Маникюр в Алматы до 8000", env=NO_AI)["filters"]
    assert assist(db, "Маникюр в Алматинском районе до 8000", env=NO_AI)["filters"]["district"] == "Алматинский"


def test_not_barbershop_excludes_the_category_instead_of_selecting_it(db):
    result = assist(db, "Стрижка до 10000 не барбершоп", env=NO_AI)
    assert "category" not in result["filters"]
    assert result["filters"]["excludedCategories"] == ["Барбершопы"]
    assert result["results"]
    assert all(b["category"] != "Барбершопы" for b in result["results"])


def test_budget_followup_keeps_earlier_category_exclusions(db):
    result = assist(db, "А до 9000?", history=["Стрижка до 10000 не барбершоп"], env=NO_AI)
    assert result["filters"]["service"] == "haircut"
    assert result["filters"]["budget"] == 9000
    assert result["filters"]["excludedCategories"] == ["Барбершопы"]
    assert all(b["category"] != "Барбершопы" for b in result["results"])


def test_district_filter_reports_places_without_a_district(db):
    db.execute(
        "INSERT INTO businesses VALUES (?,?)",
        (
            "osm-test",
            json.dumps(
                {
                    "id": "osm-test",
                    "name": "Тестовый OSM-салон",
                    "category": "Салоны красоты",
                    "district": "Не указан",
                    "address": "Адрес уточняется",
                    "rating": 0,
                    "bookable": False,
                    "source": "osm",
                },
                ensure_ascii=False,
            ),
        ),
    )
    result = assist(db, "Стрижка в Нуре", env=NO_AI)
    assert re.search(r"Район не указан в каталоге у \d+ мест", result["notice"])
    assert all(b["district"] == "Нура" for b in result["results"])


def test_colloquial_budget_and_haircut_words_from_real_query(db):
    # Фраза из реального запроса: «за 7к», «прическу», опечатка «районее».
    result = assist(db, "Дай в алматинском районее за 7к прическу мужскую", env=NO_AI)
    assert result["filters"] == {
        "budget": 7000,
        "service": "haircut",
        "audience": "male",
        "excludedCategories": [],
        "district": "Алматинский",
    }
    assert "До 7 000 ₸" in result["chips"]
    assert "Стрижка" in result["chips"]
    assert "Алматинский" in result["chips"]


@pytest.mark.parametrize(
    "query, budget",
    [("Стрижка до 7 тыс", 7000), ("Стрижка за 5000", 5000), ("Мужская прическа до 15000", 15000), ("Маникюр за 8к", 8000)],
)
def test_budget_words_are_recognised_in_all_common_forms(db, query, budget):
    assert assist(db, query, env=NO_AI)["filters"]["budget"] == budget
