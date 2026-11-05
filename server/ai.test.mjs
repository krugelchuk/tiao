import test from "node:test";
import assert from "node:assert/strict";
import { extractIntent, aiProvider, normalizeIntent } from "./ai.mjs";
import { assist } from "./discovery.mjs";
import { openDb } from "./db.mjs";
import { seed, refreshExampleLabels } from "./seed.mjs";
const env = {
  GEMINI_API_KEY: "fake-test-key",
  GEMINI_MODEL: "gemini-3.5-flash-lite",
};
const intent = {
  category: "Ногтевой сервис",
  budget: 7000,
  district: null,
  keyword: null,
  excludedCategories: ["Барбершопы"],
  bookableOnly: true,
};
const reply = (payload = intent, finishReason = "STOP") =>
  new Response(
    JSON.stringify({
      candidates: [
        {
          finishReason,
          content: { parts: [{ text: JSON.stringify(payload) }] },
        },
      ],
    }),
    { status: 200 },
  );

test("Gemini uses its official server endpoint, header auth and bounded search context", async () => {
  let calls = 0;
  const result = await extractIntent("А теперь до 7 тысяч", {
    env,
    history: ["Нужен маникюр"],
    fetchImpl: async (url, options) => {
      calls++;
      assert.equal(
        url,
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      );
      assert.ok(!url.includes("fake-test-key"));
      assert.equal(options.headers["x-goog-api-key"], "fake-test-key");
      assert.equal(options.redirect, "error");
      const body = JSON.parse(options.body);
      assert.equal(body.generationConfig.responseMimeType, "application/json");
      const text = body.contents[0].parts[0].text;
      assert.ok(text.includes("Нужен маникюр"));
      assert.ok(text.includes("А теперь до 7 тысяч"));
      assert.ok(!text.includes("fake-test-key"));
      assert.ok(!text.includes("bookings"));
      return reply();
    },
  });
  assert.equal(calls, 1);
  assert.equal(result.provider, "gemini");
  assert.equal(result.filters.budget, 7000);
  assert.equal(result.filters.bookableOnly, true);
});

test("No configured key causes no network request", async () => {
  assert.equal(aiProvider({}), null);
  const result = await extractIntent("маникюр", {
    env: {},
    fetchImpl: () => {
      throw new Error("Network must not be called");
    },
  });
  assert.equal(result, null);
});

test("AI values are allowlisted, bounded and unknown JSON fields are dropped", () => {
  const result = normalizeIntent({
    category: "made-up",
    budget: -1,
    district: "secret",
    keyword: " x ".repeat(100),
    excludedCategories: ["Барбершопы", "made-up", "Барбершопы"],
    bookableOnly: "true",
    apiKey: "secret",
    sql: "DROP TABLE users",
  });
  assert.equal(result.category, undefined);
  assert.equal(result.budget, undefined);
  assert.equal(result.district, undefined);
  assert.equal(result.keyword.length, 80);
  assert.deepEqual(result.excludedCategories, ["Барбершопы"]);
  assert.equal(result.bookableOnly, false);
  assert.equal(result.apiKey, undefined);
  assert.equal(result.sql, undefined);
  assert.throws(() => normalizeIntent([]));
  assert.throws(() => normalizeIntent({}));
});

test("Gemini blocked, truncated and malformed responses are rejected", async () => {
  for (const response of [
    reply(intent, "MAX_TOKENS"),
    reply(intent, "SAFETY"),
    new Response("{}"),
    new Response("not JSON"),
  ]) {
    await assert.rejects(() =>
      extractIntent("Маникюр", { env, fetchImpl: async () => response }),
    );
  }
  await assert.rejects(
    () =>
      extractIntent("Маникюр", {
        env: { ...env, GEMINI_MODEL: "../../unsafe" },
        fetchImpl: () => {
          throw new Error("Unexpected request");
        },
      }),
    /INVALID_AI_MODEL/,
  );
});

test("AI filters query database records and cannot invent salons or bypass price constraints", async () => {
  const db = openDb(":memory:");
  await seed(db);
  try {
    const result = await assist(db, "Маникюр до семи тысяч", {
      env,
      fetchImpl: async () =>
        reply({ ...intent, results: [{ id: "invented-salon" }] }),
    });
    assert.equal(result.mode, "ai");
    assert.equal(result.provider, "gemini");
    assert.ok(result.results.length > 0);
    assert.ok(
      result.results.every(
        (b) =>
          b.category === "Ногтевой сервис" &&
          b.bookable &&
          b.id !== "invented-salon",
      ),
    );
    assert.ok(!JSON.stringify(result).includes("fake-test-key"));
  } finally {
    db.close();
  }
});

test("Quota errors and outages fall back honestly without leaking provider error content", async () => {
  const db = openDb(":memory:");
  await seed(db);
  try {
    const result = await assist(db, "Маникюр до 10 000 ₸", {
      env,
      fetchImpl: async () =>
        new Response("fake-test-key private quota detail", { status: 429 }),
    });
    assert.equal(result.mode, "rules");
    assert.equal(result.provider, null);
    assert.match(result.notice, /временно недоступен/);
    assert.ok(result.results.length > 0);
    assert.ok(!JSON.stringify(result).includes("fake-test-key"));
    const timedOut = await assist(db, "Маникюр", {
      env,
      fetchImpl: async () => {
        throw new Error("timeout");
      },
    });
    assert.equal(timedOut.mode, "rules");
  } finally {
    db.close();
  }
});

test("Refreshing existing example labels preserves account and ledger amounts", async () => {
  const db = openDb(":memory:");
  await seed(db);
  try {
    const old = db.prepare("SELECT data FROM businesses WHERE id=?").get("b1");
    const b = JSON.parse(old.data);
    b.tag = "Демо-салон";
    db.prepare("UPDATE businesses SET data=? WHERE id=?").run(
      JSON.stringify(b),
      "b1",
    );
    const accounts = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
    refreshExampleLabels(db);
    refreshExampleLabels(db);
    assert.equal(
      JSON.parse(
        db.prepare("SELECT data FROM businesses WHERE id=?").get("b1").data,
      ).tag,
      "Пример салона",
    );
    assert.equal(
      db.prepare("SELECT COUNT(*) AS n FROM users").get().n,
      accounts,
    );
  } finally {
    db.close();
  }
});

const haircutIntent = {
  category: null,
  service: "haircut",
  audience: null,
  budget: 5000,
  district: null,
  keyword: null,
  excludedCategories: [],
  bookableOnly: false,
};
test("Haircut under 5000 gives priced alternatives without pretending to meet the budget", async () => {
  const db = openDb(":memory:");
  await seed(db);
  try {
    const result = await assist(db, "Стрижка до 5000", {
      env,
      history: ["Маникюр до 10 000 ₸"],
      fetchImpl: async () => reply(haircutIntent),
    });
    assert.equal(result.results.length, 0);
    assert.equal(result.alternatives.length, 3);
    assert.equal(result.filters.budget, 5000);
    assert.ok(result.chips.includes("Стрижка"));
    assert.ok(
      result.alternatives.every(
        (b) =>
          b.matchedService.price === 6000 &&
          /стриж/i.test(b.matchedService.name) &&
          b.priceDifference === 1000,
      ),
    );
    assert.ok(!result.message.includes("убрать район"));
    assert.match(result.message, /выше бюджета/);
    assert.equal(result.actions.length, 1);
    assert.match(result.actions[0].message, /6000/);
  } finally {
    db.close();
  }
});
test("Generic haircut includes both barbershops and beauty salons; explicit audience is respected", async () => {
  const db = openDb(":memory:");
  await seed(db);
  try {
    const result = await assist(db, "Стрижка до 10000", {
      env,
      fetchImpl: async () => reply({ ...haircutIntent, budget: 10000 }),
    });
    assert.ok(result.results.some((b) => b.category === "Барбершопы"));
    assert.ok(result.results.some((b) => b.category === "Салоны красоты"));
    const female = await assist(db, "Женская стрижка до 10000", {
      env,
      fetchImpl: async () =>
        reply({ ...haircutIntent, budget: 10000, audience: "female" }),
    });
    assert.ok(female.results.length);
    assert.ok(
      female.results.every((b) => /Женская/.test(b.matchedService.name)),
    );
  } finally {
    db.close();
  }
});
test("A cheap unrelated service never qualifies an expensive haircut for a budget", async () => {
  const db = openDb(":memory:");
  await seed(db);
  try {
    const row = db.prepare("SELECT data FROM services WHERE id=?").get("s3");
    const service = JSON.parse(row.data);
    service.price = 500;
    db.prepare("UPDATE services SET data=? WHERE id=?").run(
      JSON.stringify(service),
      "s3",
    );
    const result = await assist(db, "Стрижка до 5000", {
      env,
      fetchImpl: async () => reply(haircutIntent),
    });
    assert.equal(result.results.length, 0);
    assert.ok(
      result.alternatives.every((b) => b.matchedService.price === 6000),
    );
  } finally {
    db.close();
  }
});
test("Specific service budget does not use a cheaper service in the same category", async () => {
  const db = openDb(":memory:");
  await seed(db);
  try {
    const result = await assist(db, "Педикюр до 7000", {
      env,
      fetchImpl: async () =>
        reply({ ...haircutIntent, service: "pedicure", budget: 7000 }),
    });
    assert.equal(result.results.length, 0);
    assert.ok(result.alternatives.length);
    assert.ok(
      result.alternatives.every(
        (b) =>
          /Педикюр/.test(b.matchedService.name) &&
          b.matchedService.price === 9000,
      ),
    );
  } finally {
    db.close();
  }
});
test("Alternatives keep district and exclusions, and offline search keeps the budget honest", async () => {
  const db = openDb(":memory:");
  await seed(db);
  try {
    const result = await assist(db, "Стрижка до 5000", {
      env,
      fetchImpl: async () =>
        reply({
          ...haircutIntent,
          district: "Нура",
          excludedCategories: ["Барбершопы"],
        }),
    });
    assert.ok(
      [...result.results, ...result.alternatives].every(
        (b) => b.district === "Нура" && b.category !== "Барбершопы",
      ),
    );
    assert.ok(result.actions.some((a) => a.label === "Все районы"));
    const fallback = await assist(db, "Стрижка до 5000", { env: {} });
    assert.equal(fallback.mode, "rules");
    assert.equal(fallback.results.length, 0);
    assert.ok(fallback.alternatives.length);
  } finally {
    db.close();
  }
});

test("Provider failure still retains haircut context when the budget action is clicked", async () => {
  const db = openDb(":memory:");
  await seed(db);
  try {
    const result = await assist(
      db,
      "Измени только бюджет на 6000 тенге, остальные условия оставь прежними",
      {
        history: ["Маникюр до 10 000 ₸", "Стрижка до 5000"],
        env,
        fetchImpl: async () => new Response("", { status: 503 }),
      },
    );
    assert.equal(result.mode, "rules");
    assert.equal(result.filters.service, "haircut");
    assert.equal(result.filters.budget, 6000);
    assert.ok(result.results.length);
    assert.ok(
      result.results.every(
        (b) =>
          /стриж/i.test(b.matchedService.name) &&
          b.matchedService.price <= 6000,
      ),
    );
  } finally {
    db.close();
  }
});
test("Offline follow-up removes only the requested constraint", async () => {
  const db = openDb(":memory:");
  await seed(db);
  try {
    const result = await assist(
      db,
      "Убери только ограничение по району, остальные условия оставь прежними",
      { history: ["Мужская стрижка до 6000 в Есильском районе"], env: {} },
    );
    assert.equal(result.filters.district, undefined);
    assert.equal(result.filters.service, "haircut");
    assert.equal(result.filters.audience, "male");
    assert.equal(result.filters.budget, 6000);
    assert.ok(result.results.length);
  } finally {
    db.close();
  }
});
