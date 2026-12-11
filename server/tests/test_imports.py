"""Импорт каталога: маппинг категорий, пагинация 2ГИС и отказ без ключа (сети нет, ответы подставные)."""

import httpx
import pytest

from server import import_2gis, import_osm


def test_2gis_pagination_collects_all_pages_and_dedupes():
    calls = []

    def handler(request: httpx.Request):
        page = int(request.url.params["page"])
        calls.append((request.url.params["q"], page))
        # Первая страница каждого запроса — 2 места (одно повторяется), total=2.
        items = [{"id": "1", "name": "Ясмин", "point": {"lat": 51.1, "lon": 71.4}}]
        if page == 1:
            items.append({"id": "2", "name": "Nail Bar", "point": {"lat": 51.2, "lon": 71.5}})
        else:
            items = []
        return httpx.Response(200, json={"meta": {"code": 200}, "result": {"items": items, "total": 2}})

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        items = import_2gis.fetch_items("test-key", client)
    assert sorted(i["id"] for i in items) == ["1", "2"]  # повторы схлопнуты
    assert all(page == 1 for _, page in calls)  # total=2 < page_size, второй страницы не нужно


def test_2gis_error_code_is_reported_not_silently_empty():
    def handler(request):
        return httpx.Response(200, json={"meta": {"code": 403, "error": {"message": "forbidden"}}})

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(RuntimeError):
            import_2gis.fetch_items("bad-key", client)


def test_2gis_businesses_map_to_catalog_schema_without_fake_prices():
    items = [
        {"id": "77", "name": "Барбершоп Гарри", "point": {"lat": 51.13, "lon": 71.42}, "rubrics": [{"name": "Барбершоп"}], "address_name": "ул. Тест, 1"},
        {"id": "78", "name": "Без координат", "rubrics": []},
    ]
    businesses = import_2gis.build_businesses(items)
    assert len(businesses) == 1
    b = businesses[0]
    assert b["id"] == "2gis-77"
    assert b["category"] == "Барбершопы"
    assert b["source"] == "2gis"
    assert b["bookable"] is False
    assert "price" not in b


@pytest.mark.parametrize(
    "name, rubrics, category",
    [
        ("Nail Kitchen", ["Маникюр"], "Ногтевой сервис"),
        ("Тишина SPA", [], "Массаж и SPA"),
        ("BROW ROOM", ["Наращивание ресниц"], "Брови и ресницы"),
        ("MUSE beauty", ["Салон красоты"], "Салоны красоты"),
    ],
)
def test_category_mapping(name, rubrics, category):
    assert import_2gis.category_of(name, rubrics) == category


def test_osm_query_covers_beauty_spa_and_hairdressers():
    assert "hairdresser" in import_osm.QUERY and '"beauty"' in import_osm.QUERY and "spa" in import_osm.QUERY
    assert import_osm.category_of({"beauty": "nails"}) == "Ногтевой сервис"
    assert import_osm.category_of({"beauty": "eyelashes"}) == "Брови и ресницы"
    assert import_osm.category_of({"amenity": "spa"}) == "Массаж и SPA"


def test_2gis_import_refuses_to_run_without_key(monkeypatch, capsys):
    monkeypatch.delenv("DGIS_API_KEY", raising=False)
    assert import_2gis.main() == 2
    assert "DGIS_API_KEY" in capsys.readouterr().err


def test_2gis_import_reads_key_from_dotenv_file(monkeypatch, tmp_path):
    # Ключ лежит в .env в корне проекта: импорт должен его увидеть без переменных окружения.
    monkeypatch.delenv("DGIS_API_KEY", raising=False)
    env_file = import_2gis.ROOT / ".env"
    existed = env_file.exists()
    original = env_file.read_text(encoding="utf-8") if existed else None
    try:
        env_file.write_text("DGIS_API_KEY=test-from-file\n", encoding="utf-8")
        seen = {}

        def fake_fetch(key, client):
            seen["key"] = key
            return []

        monkeypatch.setattr(import_2gis, "fetch_items", fake_fetch)
        monkeypatch.setattr(import_2gis, "SNAPSHOT", tmp_path / "astana-2gis.json")
        import_2gis.main()
        assert seen["key"] == "test-from-file"
    finally:
        if existed:
            env_file.write_text(original, encoding="utf-8")
        else:
            env_file.unlink()
