import { openDb, run, transaction, root } from "./db.mjs";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { seed, refreshExampleLabels } from "./seed.mjs";
import { createApp } from "./app.mjs";
const demo =
  process.argv.includes("--demo") || process.env.DEMO_MODE === "true";
const db = openDb();
const snapshot = resolve(root, "server/catalog/astana-osm.json");
if (existsSync(snapshot))
  transaction(db, () =>
    JSON.parse(readFileSync(snapshot, "utf8")).businesses.forEach((b) =>
      run(
        db,
        "INSERT OR IGNORE INTO businesses VALUES (?,?)",
        b.id,
        JSON.stringify(b),
      ),
    ),
  );
if (demo) await seed(db);
refreshExampleLabels(db);
const port = Number(process.env.PORT || 3001),
  host = process.env.HOST || "127.0.0.1";
const server = createApp(db, { demo });
server.listen(port, host, () =>
  console.log(
    `TIAO: http://${host}:${port} • ${demo ? "без списания денег" : "платежи выключены"}`,
  ),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(() => {
      db.close();
      process.exit(0);
    }),
  );
