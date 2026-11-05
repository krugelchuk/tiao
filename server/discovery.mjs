import { all, parseData } from "./db.mjs";
import { extractIntent } from "./ai.mjs";

const serviceDefinitions = {
  haircut: { label: "Стрижка", pattern: /стриж|haircut|шаш қию/i },
  manicure: { label: "Маникюр", pattern: /маник|manicure/i },
  pedicure: { label: "Педикюр", pattern: /педик|pedicure/i },
  coloring: { label: "Окрашивание", pattern: /окраш|колор|coloring/i },
  styling: { label: "Укладка", pattern: /уклад|styling/i },
  beard: { label: "Борода", pattern: /бород|beard/i },
  massage: { label: "Массаж", pattern: /массаж|massage/i },
  brows: { label: "Брови", pattern: /бров|brow/i },
  lashes: { label: "Ресницы", pattern: /ресниц|lash/i },
};
const audienceLabels = {
  male: "Мужская услуга",
  female: "Женская услуга",
  child: "Для ребёнка",
};
const audiencePatterns = {
  male: /мужск|men's|еркек/i,
  female: /женск|women's|әйел/i,
  child: /детск|ребен|ребён|child|балалар/i,
};
const money = (value) => value.toLocaleString("ru-RU") + " ₸";

function ordinaryFilters(message) {
  const lower = message.toLowerCase();
  const budget = lower.match(
    /(?:до|бюджет(?:ом)?(?:\s+на)?|не дороже)\s*(\d[\d\s]*)(тыс|к(?=\s|$))?/,
  );
  const filters = {};
  if (budget)
    filters.budget =
      Number(budget[1].replace(/\s/g, "")) * (budget[2] ? 1000 : 1);
  filters.service = Object.entries(serviceDefinitions).find(([, d]) =>
    d.pattern.test(lower),
  )?.[0];
  filters.audience = Object.entries(audiencePatterns).find(([, pattern]) =>
    pattern.test(lower),
  )?.[0];
  const categories = [
    [/барбершоп|барбер/, "Барбершопы"],
    [/салон красоты|салоны красоты/, "Салоны красоты"],
    [/ногтевой сервис/, "Ногтевой сервис"],
    [/spa|спа/, "Массаж и SPA"],
    [/брови и ресницы/, "Брови и ресницы"],
  ];
  filters.category = categories.find(([pattern]) => pattern.test(lower))?.[1];
  filters.district = [
    "Есильский",
    "Нура",
    "Алматинский",
    "Сарыаркинский",
    "Байконурский",
  ].find((v) => lower.includes(v.toLowerCase().slice(0, 5)));
  return filters;
}

function fallbackFilters(message, history = []) {
  let filters = {};
  for (const text of [...history.slice(-4), message]) {
    const current = ordinaryFilters(text);
    const followup =
      !current.service &&
      /только|теперь|остальные условия|^а?\s*до\s*\d|убери|убрать|без (?:бюджета|ограничения)/i.test(
        text,
      );
    filters = followup
      ? {
          ...filters,
          ...Object.fromEntries(
            Object.entries(current).filter(([, value]) => value !== undefined),
          ),
        }
      : current;
    if (
      /без (?:бюджета|ограничения (?:по )?(?:цене|бюджету))|(?:убери|убрать).*бюджет/i.test(
        text,
      )
    )
      delete filters.budget;
    if (/все районы|(?:убери|убрать).*район/i.test(text))
      delete filters.district;
  }
  return filters;
}

export async function assist(db, message, options = {}) {
  let filters = fallbackFilters(message, options.history),
    mode = "rules",
    provider = null;
  let notice = "Подбор по услуге, бюджету и району.";
  try {
    const interpreted = await extractIntent(message, options);
    if (interpreted) {
      filters = interpreted.filters;
      mode = "ai";
      provider = interpreted.provider;
      notice =
        "Услуги и цены взяты из каталога TIAO. Свободное время уточняется при записи.";
    }
  } catch {
    notice =
      "ИИ временно недоступен. Использую обычный поиск по услуге и указанным условиям.";
  }
  const businesses = parseData(all(db, "SELECT data FROM businesses"));
  const services = parseData(
    all(db, "SELECT data FROM services WHERE active=1"),
  );
  const matching = businesses
    .flatMap((b) => {
      if (
        (filters.category && b.category !== filters.category) ||
        filters.excludedCategories?.includes(b.category) ||
        (filters.bookableOnly && !b.bookable) ||
        (filters.district && b.district !== filters.district)
      )
        return [];
      const keyword = filters.keyword?.toLowerCase().trim();
      const placeMatches =
        !keyword || `${b.name} ${b.category}`.toLowerCase().includes(keyword);
      // Every service constraint and its budget must match the SAME service.
      const own = services
        .filter(
          (s) =>
            s.businessId === b.id &&
            (!filters.service ||
              serviceDefinitions[filters.service].pattern.test(s.name)) &&
            (!filters.audience ||
              audiencePatterns[filters.audience].test(s.name)) &&
            (placeMatches || s.name.toLowerCase().includes(keyword)) &&
            Number.isFinite(s.price) &&
            s.price >= 0,
        )
        .sort((a, b) => a.price - b.price);
      if (
        (filters.service ||
          filters.audience ||
          filters.budget ||
          !placeMatches) &&
        !own.length
      )
        return [];
      return [
        {
          ...b,
          matchedService: own.length
            ? {
                id: own[0].id,
                name: own[0].name,
                price: own[0].price,
                durationMin: own[0].durationMin,
              }
            : null,
        },
      ];
    })
    .sort(
      (a, b) =>
        (a.matchedService?.price ?? Infinity) -
          (b.matchedService?.price ?? Infinity) ||
        Number(b.bookable) - Number(a.bookable) ||
        (b.rating || 0) - (a.rating || 0),
    );
  const exact = matching.filter(
    (b) => !filters.budget || b.matchedService?.price <= filters.budget,
  );
  const results = exact.slice(0, 6);
  const alternatives =
    !results.length && filters.budget
      ? matching
          .filter((b) => b.matchedService?.price > filters.budget)
          .slice(0, 3)
          .map((b) => ({
            ...b,
            priceDifference: b.matchedService.price - filters.budget,
          }))
      : [];
  const chips = [
    serviceDefinitions[filters.service]?.label,
    audienceLabels[filters.audience],
    filters.category,
    filters.keyword,
    filters.budget ? `До ${money(filters.budget)}` : null,
    filters.district,
    filters.bookableOnly ? "Онлайн-запись" : null,
    ...(filters.excludedCategories || []).map((c) => `Без: ${c}`),
  ].filter(Boolean);
  const actions = [];
  let answer;
  if (results.length) {
    answer = `Подходящих мест: ${exact.length}.${exact.length > results.length ? " Показываю первые 6." : ""} ${filters.budget ? "Указанная услуга укладывается в ваш бюджет." : "Выберите место, чтобы посмотреть услуги и время."}`;
  } else if (alternatives.length) {
    const minimum = alternatives[0].matchedService.price;
    answer = `В каталоге нет подходящей услуги до ${money(filters.budget)}. Самый недорогой найденный вариант — ${money(minimum)}, на ${money(minimum - filters.budget)} выше бюджета. Ниже — варианты дороже указанной суммы; исходный бюджет не изменён.`;
    actions.push({
      label: `Искать до ${money(minimum)}`,
      message: `Измени только бюджет на ${minimum} тенге, остальные условия оставь прежними`,
    });
  } else {
    answer = filters.budget
      ? "В каталоге нет подтверждённых услуг с известной ценой по этим условиям. Это не означает, что таких услуг нет в Астане: у части мест прайс ещё не добавлен."
      : "По этим условиям в каталоге пока нет подходящих услуг. Уточните название услуги или посмотрите другие места на карте.";
  }
  if (!results.length && filters.district)
    actions.push({
      label: "Все районы",
      message:
        "Убери только ограничение по району, остальные условия оставь прежними",
    });
  return {
    mode,
    provider,
    notice,
    filters,
    results,
    alternatives,
    chips,
    actions,
    message: answer,
  };
}
export async function externalPlaces(query) {
  if (!process.env.DGIS_API_KEY)
    return {
      enabled: false,
      items: [],
      message:
        "Для поиска в 2ГИС нужен ключ API. Открытый каталог OSM доступен на карте.",
    };
  const url = new URL("https://catalog.api.2gis.com/3.0/items");
  for (const [k, v] of Object.entries({
    q: query,
    location: "71.4304,51.1282",
    radius: "20000",
    type: "branch",
    page_size: "20",
    fields: "items.point",
    key: process.env.DGIS_API_KEY,
  }))
    url.searchParams.set(k, v);
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok)
    throw Object.assign(new Error("2ГИС сейчас недоступен"), { status: 502 });
  const result = await response.json();
  if (result.meta?.code !== 200)
    throw Object.assign(
      new Error("2ГИС не вернул результат. Проверьте доступ ключа на сервере."),
      { status: 502 },
    );
  return {
    enabled: true,
    items: (result.result?.items || []).map((v) => ({
      id: v.id,
      name: v.name,
      address: v.address_name || "",
      url: `https://2gis.kz/astana/firm/${encodeURIComponent(v.id)}`,
    })),
    message: "Результаты 2ГИС. Наличие записи в TIAO не подтверждено.",
  };
}
