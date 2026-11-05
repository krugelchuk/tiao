import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer, loadConfigFromFile } from "vite";
import { createApp } from "./app.mjs";
import { openDb } from "./db.mjs";
import { seed } from "./seed.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

for (const mode of ["server", "preview"]) {
  test(`${mode} proxy allows same-site login and assistant but rejects foreign origins`, async (t) => {
    const db = openDb(":memory:");
    await seed(db);
    const backend = createApp(db, { demo: true });
    backend.listen(0, "127.0.0.1");
    await once(backend, "listening");
    t.after(async () => {
      await new Promise((resolve) => backend.close(resolve));
      db.close();
    });
    const loaded = await loadConfigFromFile(
      { command: "serve", mode: "development", isPreview: mode === "preview" },
      undefined,
      root,
    );
    const options = loaded.config[mode].proxy["/api"];
    const proxyOptions =
      typeof options === "string"
        ? { target: options, changeOrigin: true }
        : options;
    const frontend = await createViteServer({
      configFile: false,
      root,
      logLevel: "silent",
      server: {
        host: "127.0.0.1",
        port: 0,
        strictPort: true,
        hmr: false,
        proxy: {
          "/api": {
            ...proxyOptions,
            target: `http://127.0.0.1:${backend.address().port}`,
          },
        },
      },
    });
    t.after(() => frontend.close());
    await frontend.listen();
    const origin = `http://127.0.0.1:${frontend.httpServer.address().port}`;
    const post = (path, body, extra = {}) =>
      fetch(origin + "/api" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", origin, ...extra },
        body: JSON.stringify(body),
      });
    const login = await post("/auth/login", {
      email: "client@tiao.demo",
      password: "TiaoDemo2026!",
    });
    assert.equal(login.status, 200, await login.text());
    const cookie = login.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookie);
    const profile = await fetch(origin + "/api/auth/me", {
      headers: { cookie },
    });
    assert.equal((await profile.json()).email, "client@tiao.demo");
    const assistant = await post("/assistant", { message: "Стрижка до 5000" });
    assert.equal(assistant.status, 200);
    assert.ok((await assistant.json()).alternatives.length);
    const hostile = await post(
      "/auth/login",
      { email: "client@tiao.demo", password: "TiaoDemo2026!" },
      {
        origin: "https://foreign.example",
        "x-forwarded-host": "foreign.example",
        "x-forwarded-proto": "https",
      },
    );
    assert.equal(hostile.status, 403);
    assert.match((await hostile.json()).error, /другого сайта/);
  });
}
