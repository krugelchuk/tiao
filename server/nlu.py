"""Разбор поискового запроса по правилам — когда ИИ недоступен или не настроен.

Понимает разные формулировки: синонимы услуг и аудитории, падежи, «ё» и «е»,
числа словами («семь тысяч», «до семи»), «7к», «за 7 тыс», «7000 тенге»,
опечатки в названиях услуг («манкюр»), исключения («не барбершоп»),
онлайн-запись и районы в любом падеже.
"""

import difflib
import re


def normalize(text: str) -> str:
    return text.lower().replace("ё", "е")


SERVICE_DEFINITIONS = {
    "haircut": ("Стрижка", re.compile(r"стриж|постри|подстри|прическ|причес|haircut", re.I)),
    "manicure": ("Маникюр", re.compile(r"маник|манык|манкюр|manicure|ногт(?:и|ей)\b", re.I)),
    "pedicure": ("Педикюр", re.compile(r"педик|педек|pedicure", re.I)),
    "coloring": ("Окрашивание", re.compile(r"окраш|покрас|колор|тонир|coloring", re.I)),
    "styling": ("Укладка", re.compile(r"уклад|styling", re.I)),
    "beard": ("Борода", re.compile(r"бород|бритье|брить|щетин|beard", re.I)),
    "massage": ("Массаж", re.compile(r"массаж|massage", re.I)),
    "brows": ("Брови", re.compile(r"бров|brow", re.I)),
    "lashes": ("Ресницы", re.compile(r"ресниц|наращ|lash", re.I)),
}
# Слова для опечаток: если точного совпадения нет, ищем ближайшее слово (порог 0.8).
SERVICE_WORDS = {
    "маникюр": "manicure", "педикюр": "pedicure", "стрижка": "haircut", "прическа": "haircut",
    "окрашивание": "coloring", "укладка": "styling", "борода": "beard", "массаж": "massage",
    "брови": "brows", "ресницы": "lashes",
}
AUDIENCE_LABELS = {"male": "Мужская услуга", "female": "Женская услуга", "child": "Для ребёнка"}
# Порядок важен: детская услуга важнее «мужской/женской».
AUDIENCE_PATTERNS = {
    "child": re.compile(r"детск|дет(?:ей|ям|и)\b|ребен|малыш|мальчик|девочк|подрост|child", re.I),
    "male": re.compile(r"мужск|мужчин|мужик|парн|пацан|men's", re.I),
    "female": re.compile(r"женск|женщин|девуш|дамск|women's", re.I),
}
DISTRICT_PATTERNS = {
    "Есильский": re.compile(r"(?<![а-я])есил[а-я]*", re.I),
    "Нура": re.compile(r"(?<![а-я])нур[аеыу](?![а-я])", re.I),
    "Алматинский": re.compile(r"(?<![а-я])алматинск[а-я]*", re.I),
    "Сарыаркинский": re.compile(r"(?<![а-я])сарыарк[а-я]*", re.I),
    "Байконурский": re.compile(r"(?<![а-я])байконур[а-я]*", re.I),
}
CATEGORY_PATTERNS = [
    (re.compile(r"(?<![а-я])барбер[а-я]*|мужск[а-я]*\s+(?:зал|парикмахер)", re.I), "Барбершопы"),
    (re.compile(r"салон[а-я]*\s+красот[а-я]*|женск[а-я]*\s+салон[а-я]*", re.I), "Салоны красоты"),
    (re.compile(r"ногтев[а-я]*", re.I), "Ногтевой сервис"),
    (re.compile(r"(?<![a-zа-я])(?:spa|спа)(?![a-zа-я])", re.I), "Массаж и SPA"),
    (re.compile(r"брови\s+и\s+ресниц[а-я]*", re.I), "Брови и ресницы"),
]
BOOKABLE_RE = re.compile(r"онлайн|online|без звонк|сразу записа|забронир|бронь", re.I)
FOLLOWUP_RE = re.compile(
    r"только|теперь|остальные условия|^а?\s*до\s*\d|убери|убрать|без (?:бюджета|ограничения)"
)
NO_BUDGET_RE = re.compile(
    r"без (?:бюджета|ограничения (?:по )?(?:цене|бюджету))|(?:убери|убрать).*бюджет"
)
NO_DISTRICT_RE = re.compile(r"все районы|(?:убери|убрать).*район", re.I)
NEGATION_RE = re.compile(r"(?:^|[\s,])(?:не|кроме|без)\s*$", re.I)

NUMBER_WORDS = {
    "один": 1, "одна": 1, "два": 2, "две": 2, "двух": 2, "три": 3, "трех": 3,
    "четыре": 4, "четырех": 4, "пять": 5, "пяти": 5, "шесть": 6, "шести": 6,
    "семь": 7, "семи": 7, "восемь": 8, "восьми": 8, "девять": 9, "девяти": 9,
    "десять": 10, "десяти": 10, "одиннадцать": 11, "одиннадцати": 11,
    "двенадцать": 12, "двенадцати": 12, "пятнадцать": 15, "пятнадцати": 15,
    "двадцать": 20, "двадцати": 20, "тридцать": 30, "тридцати": 30,
    "сорок": 40, "сорока": 40, "пятьдесят": 50, "пятидесяти": 50,
}
_WORD_ALT = "|".join(re.escape(w) for w in sorted(NUMBER_WORDS, key=len, reverse=True))
_CONTEXT = (
    r"до|за|бюджет(?:ом)?|не\s+дороже|не\s+больше|не\s+выше|максимум|в\s+пределах"
    r"|примерно|около|дешевле|меньше|под"
)
# Сумма: число (цифрами или словами) с необязательным словом-контекстом и единицей.
MONEY_RE = re.compile(
    rf"(?P<ctx>(?:{_CONTEXT})\s*)?"
    rf"(?:(?P<num>\d(?:[\d\s]*\d)?)|(?<![а-я])(?P<word>{_WORD_ALT})(?![а-я]))"
    r"\s*(?P<unit>тыс[а-я]*|к(?![а-я])|k(?![a-z])|₸|тг|тенге)?"
)


def _budget_from(lower: str) -> int | None:
    """Первая сумма, которая выглядит как бюджет.

    Сумма нужна с контекстом («до», «за») или единицей («7к», «7 тыс», «₸»),
    иначе «10 декабря» или «2 дня» станут бюджетом.
    """
    for m in MONEY_RE.finditer(lower):
        ctx, unit, word = m.group("ctx"), m.group("unit"), m.group("word")
        if not (ctx or unit):
            continue
        value = NUMBER_WORDS[word] if word else int(re.sub(r"\s", "", m.group("num")))
        if unit and unit.startswith(("тыс", "к", "k")):
            value *= 1000
        elif word and not unit and value < 100:
            value *= 1000  # «до семи» — семь тысяч
        elif not word and not unit and value < 100:
            continue  # «до 7» без единицы неоднозначно — не бюджет
        if value > 0:
            return value
    return None


def _service_from(lower: str) -> str | None:
    for key, (_, pattern) in SERVICE_DEFINITIONS.items():
        if pattern.search(lower):
            return key
    for token in re.findall(r"[а-я]{5,}", lower):  # опечатки: «манкюр», «прическу»
        close = difflib.get_close_matches(token, list(SERVICE_WORDS), n=1, cutoff=0.8)
        if close:
            return SERVICE_WORDS[close[0]]
    return None


def _negated(lower: str, index: int) -> bool:
    return bool(NEGATION_RE.search(lower[:index]))


def ordinary_filters(message: str) -> dict:
    lower = normalize(message)
    filters: dict = {}
    budget = _budget_from(lower)
    if budget:
        filters["budget"] = budget
    service = _service_from(lower)
    if service:
        filters["service"] = service
    audience = next((key for key, pattern in AUDIENCE_PATTERNS.items() if pattern.search(lower)), None)
    if audience:
        filters["audience"] = audience
    # «не барбершоп» исключает категорию, а не выбирает её.
    filters["excludedCategories"] = []
    for pattern, name in CATEGORY_PATTERNS:
        match = pattern.search(lower)
        if not match:
            continue
        if _negated(lower, match.start()):
            if name not in filters["excludedCategories"]:
                filters["excludedCategories"].append(name)
        elif "category" not in filters:
            filters["category"] = name
    # Несколько разных районов в одном запросе неоднозначны: фильтр не применяем.
    mentioned = [name for name, pattern in DISTRICT_PATTERNS.items() if pattern.search(lower)]
    if len(mentioned) == 1:
        filters["district"] = mentioned[0]
    if BOOKABLE_RE.search(lower):
        filters["bookableOnly"] = True
    return filters


def fallback_filters(message: str, history=()) -> dict:
    filters: dict = {}
    for text in [*list(history)[-4:], message]:
        current = ordinary_filters(text)
        followup = not current.get("service") and bool(FOLLOWUP_RE.search(normalize(text)))
        if followup:
            merged = {**filters, **current}
            # Исключения накапливаются: follow-up «а до 9000» не должен их стереть.
            merged["excludedCategories"] = list(
                dict.fromkeys([*filters.get("excludedCategories", []), *current.get("excludedCategories", [])])
            )
            filters = merged
        else:
            filters = current
        if NO_BUDGET_RE.search(normalize(text)):
            filters.pop("budget", None)
        if NO_DISTRICT_RE.search(normalize(text)):
            filters.pop("district", None)
    return filters
