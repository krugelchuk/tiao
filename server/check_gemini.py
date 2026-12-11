"""Проверка подключения к Gemini: python -m server.check_gemini (аналог npm run check:gemini)."""

import os
import sys

from dotenv import load_dotenv

from .ai import DEFAULT_GEMINI_MODEL, extract_intent
from .db import ROOT


def main() -> int:
    load_dotenv(ROOT / ".env")
    if not (os.environ.get("GEMINI_API_KEY") or "").strip():
        print("GEMINI_API_KEY не заполнен в .env. Сохраните ключ и повторите npm run check:gemini.", file=sys.stderr)
        return 2
    try:
        result = extract_intent(
            "А теперь до 7 тысяч, только с онлайн-записью",
            history=["Нужен маникюр в Астане"],
        )
        filters = (result or {}).get("filters", {})
        if (result or {}).get("provider") != "gemini" or filters.get("service") != "manicure" \
                or filters.get("budget") != 7000 or not filters.get("bookableOnly"):
            raise RuntimeError("UNEXPECTED_FILTERS")
        print("Gemini: подключение работает. Модель: " + (os.environ.get("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL))
        print("Проверено: контекст запроса, маникюр, бюджет 7 000 ₸, онлайн-запись.")
        return 0
    except Exception as error:  # noqa: BLE001 — выводим только код, без деталей ответа провайдера
        message = str(error)
        code = message if (message.startswith("AI_HTTP_") or message in ("INVALID_AI_MODEL", "UNEXPECTED_FILTERS")) \
            else "AI_CONNECTION_OR_RESPONSE_ERROR"
        print("Проверка Gemini не пройдена: " + code, file=sys.stderr)
        if code == "AI_HTTP_429":
            print("Проверьте квоту и тариф проекта в Google AI Studio.", file=sys.stderr)
        elif code in ("AI_HTTP_401", "AI_HTTP_403"):
            print("Проверьте ключ, доступ к API и ограничения проекта.", file=sys.stderr)
        elif code == "AI_HTTP_404":
            print("Проверьте доступность модели GEMINI_MODEL для вашего проекта.", file=sys.stderr)
        else:
            print("Проверьте подключение к интернету и настройки модели.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
