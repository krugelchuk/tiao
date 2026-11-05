import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { openDb, run, transaction, root } from "../server/db.mjs";
const query =
  '[out:json][timeout:40];nwr["shop"~"^(hairdresser|beauty|massage)$"](51.02,71.25,51.25,71.65);out center tags;';
const endpoints = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
let response, lastError;
for (const endpoint of endpoints) {
  try {
    const r = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "TIAO/2.0.1 (Astana salon catalogue)",
      },
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(55000),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    response = await r.json();
    break;
  } catch (e) {
    lastError = e;
  }
}
if (!response)
  throw new Error(
    `Не удалось загрузить OSM: ${lastError.message}. Повторите позже; существующий каталог сохранён.`,
  );
const importedAt = new Date().toISOString();
const businesses = response.elements
  .filter((v) => v.tags?.name || v.tags?.["name:ru"])
  .map((v) => {
    const t = v.tags,
      id = `osm-${v.type}-${v.id}`;
    return {
      id,
      name: t["name:ru"] || t.name,
      category:
        t.shop === "hairdresser"
          ? /barber|барбер/i.test(t.name || "")
            ? "Барбершопы"
            : "Салоны красоты"
          : t.shop === "massage"
            ? "Массаж и SPA"
            : t.beauty === "nails"
              ? "Ногтевой сервис"
              : "Салоны красоты",
      district: t["addr:suburb"] || "Не указан",
      city: "Астана",
      address:
        [t["addr:street"], t["addr:housenumber"]].filter(Boolean).join(", ") ||
        "Адрес уточняется — смотрите точку на карте",
      lat: v.lat ?? v.center?.lat,
      lng: v.lon ?? v.center?.lon,
      rating: 0,
      reviewCount: 0,
      image: "/salon.svg",
      description:
        "Организация из открытого каталога OpenStreetMap. Услуги, цены и актуальность работы уточняйте у салона. Онлайн-запись в TIAO ещё не подключена.",
      today: false,
      tag: "Открытый каталог",
      bookable: false,
      source: "osm",
      sourceUrl: `https://www.openstreetmap.org/${v.type}/${v.id}`,
      openingHours: t.opening_hours || "",
      importedAt,
    };
  })
  .filter((v) => Number.isFinite(v.lat) && Number.isFinite(v.lng));
const snapshot = {
  source: "OpenStreetMap contributors",
  license: "ODbL 1.0",
  attributionUrl: "https://www.openstreetmap.org/copyright",
  importedAt,
  bbox: [51.02, 71.25, 51.25, 71.65],
  businesses,
};
mkdirSync(resolve(root, "server/catalog"), { recursive: true });
writeFileSync(
  resolve(root, "server/catalog/astana-osm.json"),
  JSON.stringify(snapshot, null, 2),
);
const db = openDb();
transaction(db, () =>
  businesses.forEach((b) =>
    run(
      db,
      "INSERT INTO businesses VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
      b.id,
      JSON.stringify(b),
    ),
  ),
);
db.close();
console.log(
  `Импортировано ${businesses.length} объектов OSM. Каталог не является полным списком салонов города.`,
);
