"""Разные формулировки одного и того же запроса (без ИИ): синонимы, числа, опечатки."""

import pytest

from server.nlu import fallback_filters

CASES = [
    ("Стрижка до семи тысяч", {"service": "haircut", "budget": 7000}),
    ("мне нужна стрижка, бюджет 7 тыс", {"service": "haircut", "budget": 7000}),
    ("постричься за 7к", {"service": "haircut", "budget": 7000}),
    ("Нужна прическа мужчине до 10 000 ₸", {"service": "haircut", "audience": "male", "budget": 10000}),
    ("женская стрижка не дороже 8000", {"service": "haircut", "audience": "female", "budget": 8000}),
    ("детская стрижка до 4 тыс", {"service": "haircut", "audience": "child", "budget": 4000}),
    ("маникюр до 10к", {"service": "manicure", "budget": 10000}),
    ("манкюр до 10к", {"service": "manicure", "budget": 10000}),
    ("сделать ногти в Нуре до 9000", {"service": "manicure", "district": "Нура", "budget": 9000}),
    ("покрасить волосы до 15к", {"service": "coloring", "budget": 15000}),
    ("Педикюр в Сарыарке", {"service": "pedicure", "district": "Сарыаркинский"}),
    ("массаж спины до 12000", {"service": "massage", "budget": 12000}),
    ("борода и бритье до 5 тыс", {"service": "beard", "budget": 5000}),
    ("брови до 3000", {"service": "brows", "budget": 3000}),
    ("наращивание ресниц до 9000", {"service": "lashes", "budget": 9000}),
    ("барбершоп, стрижка до 6000", {"service": "haircut", "category": "Барбершопы", "budget": 6000}),
    ("любой салон, только онлайн запись, стрижка до 7000", {"service": "haircut", "bookableOnly": True, "budget": 7000}),
    ("в Есильском мужская стрижка за 6к", {"service": "haircut", "audience": "male", "district": "Есильский", "budget": 6000}),
    ("стрижка 7000 тенге", {"service": "haircut", "budget": 7000}),
    ("маникюр 10 000 ₸ в Байконуре", {"service": "manicure", "district": "Байконурский", "budget": 10000}),
    ("Дай в алматинском районее за 7к прическу мужскую", {"service": "haircut", "audience": "male", "district": "Алматинский", "budget": 7000}),
    ("ногтевой сервис до 8к", {"category": "Ногтевой сервис", "budget": 8000}),
    ("стрижка на 2 дня", {"service": "haircut"}),  # «2 дня» — не бюджет
    ("стрижка 10 декабря", {"service": "haircut"}),  # дата — не бюджет
]


@pytest.mark.parametrize("query, expected", CASES, ids=[c[0][:40] for c in CASES])
def test_phrasing_is_understood(query, expected):
    filters = fallback_filters(query)
    for key, value in expected.items():
        assert filters.get(key) == value, f"{key}: {filters}"
    if "budget" not in expected:
        assert "budget" not in filters, filters
