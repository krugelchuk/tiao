import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
export const root = fileURLToPath(new URL("../", import.meta.url));
export function openDb(
  path = process.env.DB_PATH || resolve(root, "data/tiao.sqlite"),
) {
  if (path !== ":memory:")
    mkdirSync(dirname(resolve(path)), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;",
  );
  db.exec(
    readFileSync(new URL("./migrations/001.sql", import.meta.url), "utf8"),
  );
  return db;
}
export const one = (db, sql, ...args) => db.prepare(sql).get(...args);
export const all = (db, sql, ...args) => db.prepare(sql).all(...args);
export const run = (db, sql, ...args) => db.prepare(sql).run(...args);
export function transaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = fn();
    db.exec("COMMIT");
    return value;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export const dateAt = (offset = 0) =>
  new Date(Date.now() + 5 * 3600000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
export const startAt = (date, time) =>
  new Date(`${date}T${time}:00+05:00`).getTime();
export const parseData = (rows) => rows.map((row) => JSON.parse(row.data));
