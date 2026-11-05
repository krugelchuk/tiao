import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { join, dirname, basename, resolve } from "node:path";
import { tmpdir } from "node:os";
import { openDb, one, run, dateAt } from "./db.mjs";
import { seed } from "./seed.mjs";
import { createApp } from "./app.mjs";
test("TIAO: end-to-end API, authorization and money invariants", async (t) => {
  const db = openDb(":memory:");
  await seed(db);
  const server = createApp(db, { demo: true });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api`;
  t.after(() => {
    server.close();
    db.close();
  });
  function client() {
    let cookie = "";
    return async (path, method = "GET", body, extra = {}) => {
      const response = await fetch(base + path, {
        method,
        headers: { "Content-Type": "application/json", cookie, ...extra },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (response.headers.get("set-cookie"))
        cookie = response.headers.get("set-cookie").split(";")[0];
      return { status: response.status, data: await response.json(), cookie };
    };
  }
  const anon = client(),
    a = client(),
    b = client(),
    owner = client(),
    master = client(),
    outsider = client();
  let service, firstMaster, booking, invite;
  const registration = (email, role = "client", other = {}) => ({
    name: "Тестовый клиент",
    email,
    password: "TestingPass2026!",
    role,
    ...other,
  });
  await t.test("anonymous booking data is private", async () => {
    assert.equal((await anon("/bookings")).status, 401);
    assert.equal((await anon("/analytics")).status, 401);
  });
  await t.test(
    "registration creates separate accounts, passwords are hashed",
    async () => {
      const r = await a(
        "/auth/register",
        "POST",
        registration("alpha@example.test"),
      );
      assert.equal(r.status, 201);
      assert.equal(r.data.password, undefined);
      assert.equal(r.data.tokensBalance, 0);
      assert.ok(
        !one(
          db,
          "SELECT password FROM users WHERE email=?",
          "alpha@example.test",
        ).password.includes("TestingPass"),
      );
      assert.equal(
        (await b("/auth/register", "POST", registration("beta@example.test")))
          .status,
        201,
      );
      assert.equal(
        (
          await anon(
            "/auth/register",
            "POST",
            registration("ALPHA@example.test"),
          )
        ).status,
        409,
      );
      assert.equal(
        (await anon("/auth/register", "POST", registration("bad", "client")))
          .status,
        400,
      );
    },
  );
  await t.test(
    "login rejects wrong password and sessions survive fresh clients",
    async () => {
      assert.equal(
        (
          await anon("/auth/login", "POST", {
            email: "alpha@example.test",
            password: "bad",
          })
        ).status,
        401,
      );
      assert.equal(
        (
          await anon("/auth/login", "POST", {
            email: "alpha@example.test",
            password: "TestingPass2026!",
          })
        ).status,
        200,
      );
      assert.equal((await anon("/auth/me")).data.email, "alpha@example.test");
      assert.ok((await anon("/auth/me")).cookie.startsWith("tiao_session="));
      assert.equal((await anon("/auth/logout", "POST", {})).status, 200);
      assert.equal((await anon("/auth/me")).data, null);
    },
  );
  await t.test(
    "owner and master accounts have server-assigned scope",
    async () => {
      await owner("/auth/login", "POST", {
        email: "owner@tiao.demo",
        password: "TiaoDemo2026!",
      });
      await master("/auth/login", "POST", {
        email: "master@tiao.demo",
        password: "TiaoDemo2026!",
      });
      await outsider(
        "/auth/register",
        "POST",
        registration("outsider@example.test", "business", {
          businessName: "Другой салон",
          address: "Астана, тестовый адрес 15",
        }),
      );
      assert.deepEqual((await outsider("/bookings")).data, []);
      const services = (await a("/services")).data;
      service = services.find((s) => s.businessId === "b1");
      firstMaster = (await a("/masters")).data.find(
        (m) => m.businessId === "b1",
      );
      assert.equal(
        (await a("/services", "POST", { ...service, price: 1 })).status,
        403,
      );
      assert.equal((await outsider("/services", "POST", service)).status, 403);
      service = {
        ...service,
        durationMin: 90,
        price: 6000,
        prepaymentAmount: 2000,
      };
      assert.equal((await owner("/services", "POST", service)).status, 200);
      assert.equal((await master("/analytics")).status, 403);
    },
  );
  await t.test("wallet rate 1:10 and idempotent topup", async () => {
    assert.equal(
      (
        await a("/wallet/topup", "POST", {
          amount: 1000,
          requestId: "topup-test-0001",
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await a("/wallet/topup", "POST", {
          amount: 1000,
          requestId: "topup-test-0001",
        })
      ).status,
      200,
    );
    assert.equal((await a("/wallet")).data.balance, 100);
    assert.equal((await b("/wallet")).data.balance, 0);
    assert.equal(
      (
        await a("/wallet/topup", "POST", {
          amount: -100,
          requestId: "invalid-00001",
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await a("/wallet/topup", "POST", {
          amount: 101,
          requestId: "invalid-00002",
        })
      ).status,
      400,
    );
  });
  const draft = () => ({
    serviceId: service.id,
    masterId: firstMaster.id,
    date: dateAt(10),
    time: "10:00",
    comment: "API test",
    useTokens: true,
  });
  await t.test(
    "payment failure leaves wallet and bookings untouched",
    async () => {
      assert.equal(
        (await a("/bookings", "POST", { ...draft(), fail: true })).status,
        402,
      );
      assert.equal((await a("/wallet")).data.balance, 100);
      assert.equal((await a("/bookings")).data.length, 0);
    },
  );
  await t.test(
    "booking deducts 100 tokens = 1000 KZT, respects ownership",
    async () => {
      const r = await a("/bookings", "POST", draft());
      assert.equal(r.status, 201);
      booking = r.data;
      assert.equal(booking.tokensUsed, 100);
      assert.equal(booking.prepaymentPaid, 2000);
      assert.equal((await a("/wallet")).data.balance, 0);
      assert.equal((await b("/bookings")).data.length, 0);
      assert.equal(
        (await b(`/bookings/${booking.id}/cancel`, "POST", {})).status,
        404,
      );
      assert.equal(
        (
          await outsider(`/bookings/${booking.id}/status`, "POST", {
            status: "completed",
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await a(`/bookings/${booking.id}/status`, "POST", {
            status: "completed",
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await master(`/bookings/${booking.id}/status`, "POST", {
            status: "completed",
          })
        ).status,
        409,
      );
      assert.ok(
        (await master("/bookings")).data.every(
          (b) => b.masterId === firstMaster.id,
        ),
      );
    },
  );
  await t.test(
    "duration overlaps and simultaneous bookings cannot double-book",
    async () => {
      assert.equal(
        (await b("/bookings", "POST", { ...draft(), time: "10:30" })).status,
        409,
      );
      const results = await Promise.all([
        a("/bookings", "POST", { ...draft(), time: "18:00" }),
        b("/bookings", "POST", { ...draft(), time: "18:00" }),
      ]);
      assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
      assert.equal(
        (
          await a(
            `/slots?masterId=${firstMaster.id}&serviceId=${service.id}&date=${dateAt(10)}`,
          )
        ).data.find((s) => s.time === "10:30").available,
        false,
      );
    },
  );
  await t.test(
    "early cancellation refunds once and frees the slot",
    async () => {
      assert.equal(
        (await a(`/bookings/${booking.id}/cancel`, "POST", {})).data.refunded,
        true,
      );
      assert.equal((await a("/wallet")).data.balance, 100);
      assert.equal(
        (await a(`/bookings/${booking.id}/cancel`, "POST", {})).status,
        409,
      );
      assert.equal((await a("/wallet")).data.balance, 100);
      assert.equal((await b("/bookings", "POST", draft())).status, 201);
    },
  );
  await t.test(
    "invalid masters, dates and forged amounts are rejected or ignored",
    async () => {
      assert.equal(
        (await a("/bookings", "POST", { ...draft(), masterId: "missing" }))
          .status,
        400,
      );
      assert.equal(
        (await a("/bookings", "POST", { ...draft(), date: "2026-02-31" }))
          .status,
        400,
      );
      assert.equal(
        (await a("/bookings", "POST", { ...draft(), time: "23:30" })).status,
        409,
      );
      const r = await a("/bookings", "POST", {
        ...draft(),
        date: dateAt(11),
        tokensUsed: -500,
        businessId: "other",
        price: 1,
        prepaymentPaid: 0,
      });
      assert.equal(r.status, 201);
      assert.equal(r.data.price, 6000);
      assert.equal(r.data.businessId, "b1");
      assert.equal(r.data.tokensUsed, 100);
    },
  );
  await t.test(
    "master registration requires single-use email-bound invitation",
    async () => {
      assert.equal(
        (
          await anon(
            "/auth/register",
            "POST",
            registration("staff@example.test", "master", {
              inviteCode: "invented-code-000000000000",
            }),
          )
        ).status,
        403,
      );
      const m = {
        id: "test-master",
        businessId: "b1",
        name: "Новый мастер",
        specialty: "Стрижки",
      };
      assert.equal((await owner("/masters", "POST", m)).status, 200);
      invite = (
        await owner("/invites", "POST", {
          masterId: m.id,
          email: "staff@example.test",
        })
      ).data;
      assert.equal(
        (
          await anon(
            "/auth/register",
            "POST",
            registration("wrong@example.test", "master", {
              inviteCode: invite.code,
            }),
          )
        ).status,
        403,
      );
      const r = await anon(
        "/auth/register",
        "POST",
        registration("staff@example.test", "master", {
          inviteCode: invite.code,
        }),
      );
      assert.equal(r.status, 201);
      assert.equal(r.data.masterId, m.id);
      assert.deepEqual((await anon("/bookings")).data, []);
      assert.equal(
        (
          await a(
            "/auth/register",
            "POST",
            registration("reuse@example.test", "master", {
              inviteCode: invite.code,
            }),
          )
        ).status,
        403,
      );
    },
  );
  await t.test(
    "completion rewards once and analytics retain historical price",
    async () => {
      const userId = one(
        db,
        "SELECT id FROM users WHERE email=?",
        "beta@example.test",
      ).id;
      run(
        db,
        "INSERT INTO bookings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        "test-past",
        userId,
        "b1",
        firstMaster.id,
        service.id,
        dateAt(-20),
        "18:00",
        1080,
        60,
        "confirmed",
        7000,
        2000,
        0,
        "Историческая услуга",
        "Клиент",
        "",
        Date.now(),
      );
      const before = (await owner("/analytics?days=30")).data.revenue;
      assert.equal(
        (
          await master("/bookings/test-past/status", "POST", {
            status: "completed",
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await master("/bookings/test-past/status", "POST", {
            status: "completed",
          })
        ).status,
        409,
      );
      assert.equal((await b("/wallet")).data.balance, 7);
      await owner("/services", "POST", { ...service, price: 99999 });
      assert.equal(
        (await owner("/analytics?days=30")).data.revenue,
        before + 7000,
      );
      assert.equal((await outsider("/analytics?days=30")).data.revenue, 0);
    },
  );
  await t.test(
    "CSRF, client role escalation and active entity deletion blocked",
    async () => {
      assert.equal(
        (
          await a(
            "/wallet/topup",
            "POST",
            { amount: 1000, requestId: "csrf-test-11111" },
            { origin: "https://evil.example" },
          )
        ).status,
        403,
      );
      const before = (await b("/auth/me")).data;
      const r = await b("/auth/profile", "PATCH", {
        ...before,
        phone: "",
        role: "business",
        businessId: "b1",
        balance: 99999,
      });
      assert.equal(r.data.role, "client");
      assert.equal(r.data.businessId, null);
      assert.equal(r.data.tokensBalance, 7);
      assert.equal(
        (await owner(`/services/${service.id}`, "DELETE", {})).status,
        409,
      );
    },
  );
  await t.test(
    "assistant is honest about fallback and matches real catalog constraints",
    async () => {
      const result = await a("/assistant", "POST", {
        message: "Маникюр до 10 000 ₸",
      });
      assert.equal(result.status, 200);
      assert.equal(result.data.mode, "rules");
      assert.ok(
        result.data.results.every((b) => b.category === "Ногтевой сервис"),
      );
      assert.equal((await a("/places?q=Салоны")).data.enabled, false);
    },
  );
  await t.test(
    "owner settings persist coordinates and cannot overwrite another salon",
    async () => {
      const settings = (await outsider("/settings")).data;
      const result = await outsider("/settings", "POST", {
        ...settings,
        name: "Новый филиал",
        category: "Барбершопы",
        district: "Нура",
        lat: "51.13",
        lng: "71.42",
        id: "b1",
      });
      assert.equal(result.status, 200);
      const updated = (await outsider("/settings")).data;
      assert.equal(updated.lat, 51.13);
      assert.equal(updated.category, "Барбершопы");
      assert.notEqual(updated.id, "b1");
      assert.equal(
        (
          await outsider("/settings", "POST", {
            ...updated,
            lat: "",
            lng: "71.42",
          })
        ).status,
        400,
      );
      assert.equal((await owner("/settings")).data.name, "OLD BOY Barbershop");
    },
  );
});
test("clean mode disables demo accounts and payments", async (t) => {
  const db = openDb(":memory:");
  await seed(db);
  const server = createApp(db, { demo: false });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    db.close();
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const login = await fetch(base + "/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "owner@tiao.demo",
      password: "TiaoDemo2026!",
    }),
  });
  assert.equal(login.status, 403);
  const register = await fetch(base + "/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Новый клиент",
      email: "clean@example.test",
      password: "TestingPass2026!",
      role: "client",
    }),
  });
  assert.equal(register.status, 201);
  const cookie = register.headers.get("set-cookie").split(";")[0];
  const topup = await fetch(base + "/wallet/topup", {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ amount: 1000, requestId: "clean-test-0001" }),
  });
  assert.equal(topup.status, 403);
});
test("accounts, sessions and wallet ledger persist after a full server restart", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tiao-test-")),
    path = join(dir, "db.sqlite");
  let db = openDb(path),
    server;
  async function start() {
    server = createApp(db, { demo: true });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    return `http://127.0.0.1:${server.address().port}/api`;
  }
  async function stop() {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
  try {
    let base = await start();
    const registration = await fetch(base + "/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Постоянный клиент",
        email: "persistent@example.test",
        password: "TestingPass2026!",
        role: "client",
      }),
    });
    assert.equal(registration.status, 201);
    const cookie = registration.headers.get("set-cookie").split(";")[0];
    await fetch(base + "/wallet/topup", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ amount: 1000, requestId: "persistent-0001" }),
    });
    await stop();
    db = openDb(path);
    base = await start();
    const me = await (
      await fetch(base + "/auth/me", { headers: { cookie } })
    ).json();
    assert.equal(me.email, "persistent@example.test");
    const wallet = await (
      await fetch(base + "/wallet", { headers: { cookie } })
    ).json();
    assert.equal(wallet.balance, 100);
    assert.equal(wallet.transactions.length, 1);
  } finally {
    await stop();
    assert.equal(resolve(dirname(dir)), resolve(tmpdir()));
    assert.ok(basename(dir).startsWith("tiao-test-"));
    rmSync(dir, { recursive: true, force: true });
  }
});
