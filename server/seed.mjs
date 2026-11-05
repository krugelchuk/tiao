import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { all, one, run, transaction, dateAt } from "./db.mjs";
import { passwordHash } from "./auth.mjs";
const data = (file) =>
  JSON.parse(
    readFileSync(new URL(`../src/mocks/${file}.json`, import.meta.url), "utf8"),
  );
export function refreshExampleLabels(db) {
  transaction(db, () => {
    for (const row of all(db, "SELECT id,data FROM businesses")) {
      const business = JSON.parse(row.data);
      if (business.source !== "demo" || business.tag === "Пример салона")
        continue;
      business.tag = "Пример салона";
      business.coordinateNote = "Условные координаты примерного салона";
      run(
        db,
        "UPDATE businesses SET data=? WHERE id=?",
        JSON.stringify(business),
        row.id,
      );
    }
    run(
      db,
      "UPDATE bookings SET comment=? WHERE comment=?",
      "Пример записи",
      "Демонстрационная запись",
    );
    run(
      db,
      "UPDATE ledger SET title=? WHERE title=?",
      "Пополнение • деньги не списаны",
      "Демо-пополнение • деньги не списаны",
    );
  });
}
export async function seed(db) {
  if (one(db, "SELECT 1 FROM metadata WHERE key='demo-seeded'")) return;
  const password = await passwordHash("TiaoDemo2026!");
  transaction(db, () => {
    data("businesses").forEach((b, i) =>
      run(
        db,
        "INSERT OR IGNORE INTO businesses VALUES (?,?)",
        b.id,
        JSON.stringify({
          ...b,
          lat: 51.128 + (i % 5) * 0.009,
          lng: 71.399 + Math.floor(i / 5) * 0.025,
          city: "Астана",
          source: "demo",
          bookable: true,
          tag: "Пример салона",
          coordinateNote: "Условные координаты примерного салона",
        }),
      ),
    );
    for (const table of ["masters", "services"])
      data(table).forEach((v) =>
        run(
          db,
          `INSERT OR IGNORE INTO ${table}(id,businessId,data) VALUES (?,?,?)`,
          v.id,
          v.businessId,
          JSON.stringify(v),
        ),
      );
    for (const [id, email, name, role, businessId, masterId] of [
      ["demo-client", "client@tiao.demo", "Дана", "client", null, null],
      [
        "demo-owner",
        "owner@tiao.demo",
        "Владелец OLD BOY",
        "business",
        "b1",
        null,
      ],
      [
        "demo-master",
        "master@tiao.demo",
        "Мастер OLD BOY",
        "master",
        "b1",
        data("masters")[0].id,
      ],
    ])
      run(
        db,
        "INSERT INTO users(id,email,name,password,role,businessId,masterId,createdAt) VALUES (?,?,?,?,?,?,?,?)",
        id,
        email,
        name,
        password,
        role,
        businessId,
        masterId,
        Date.now(),
      );
    const masters = data("masters").filter((m) => m.businessId === "b1");
    const services = data("services").filter((s) => s.businessId === "b1");
    for (let i = 0; i < 36; i++) {
      const service = services[i % services.length],
        master = masters[i % masters.length];
      const offset = i < 28 ? -Math.floor(i / 2) - 1 : Math.floor((i - 28) / 2);
      const hour = i % 2 ? 15 : 10,
        status =
          offset < 0
            ? i % 6 === 0
              ? "no_show"
              : i % 7 === 0
                ? "cancelled"
                : "completed"
            : "confirmed";
      run(
        db,
        `INSERT INTO bookings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        randomUUID(),
        "demo-client",
        "b1",
        master.id,
        service.id,
        dateAt(offset),
        `${hour}:00`,
        hour * 60,
        service.durationMin,
        status,
        service.price,
        service.prepaymentAmount,
        0,
        service.name,
        "Дана",
        "Пример записи",
        Date.now(),
      );
    }
    run(db, "INSERT INTO metadata VALUES ('demo-seeded','1')");
  });
}
