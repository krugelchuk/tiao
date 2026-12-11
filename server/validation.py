import math
import re
from datetime import datetime

from .errors import ApiError

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
MAX_SAFE_INT = 2**53 - 1


def check(condition, message: str, status: int = 400) -> None:
    if not condition:
        raise ApiError(status, message)


def text(value, minimum: int = 0, maximum: int = 500) -> str:
    check(
        isinstance(value, str)
        and minimum <= len(value.strip()) <= maximum,
        "Проверьте заполнение полей",
    )
    return value.strip()


def is_safe_int(value) -> bool:
    if isinstance(value, bool):
        return False
    if isinstance(value, float):
        if not value.is_integer():
            return False
        value = int(value)
    return isinstance(value, int) and abs(value) <= MAX_SAFE_INT


def integer(value, minimum: int, maximum: int) -> int:
    check(
        is_safe_int(value) and minimum <= value <= maximum,
        "Недопустимое числовое значение",
    )
    return int(value)


def is_number(value) -> bool:
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
    )


def valid_date(value) -> bool:
    if not isinstance(value, str) or not DATE_RE.match(value):
        return False
    try:
        parsed = datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        return False
    return parsed.strftime("%Y-%m-%d") == value


def booking_time_valid(date, time) -> bool:
    return valid_date(date) and isinstance(time, str) and bool(TIME_RE.match(time))


def mins(time: str) -> int:
    return int(time[:2]) * 60 + int(time[3:])
