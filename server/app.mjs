import { aiProvider } from "./ai.mjs";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFileSync, existsSync, statSync, createReadStream } from "node:fs";
import { resolve, extname, sep } from "node:path";
import {
  all,
  one,
  run,
  transaction,
  dateAt,
  startAt,
  parseData,
  root,
} from "./db.mjs";
import {
  hash,
  token,
  passwordHash,
  passwordMatches,
  publicUser,
} from "./auth.mjs";
import { assist, externalPlaces } from "./discovery.mjs";

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const check = (condition, message, status = 400) => {
  if (!condition) throw new ApiError(status, message);
};
const text = (value, min = 0, max = 500) => {
  check(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.trim().length <= max,
    "Проверьте заполнение полей",
  );
  return value.trim();
};
const integer = (value, min, max) => {
  check(
    Number.isSafeInteger(value) && value >= min && value <= max,
    "Недопустимое числовое значение",
  );
  return value;
};
const jsonData = (db, table, id) => {
  const row = one(db, `SELECT data FROM ${table} WHERE id=?`, id);
  return row ? JSON.parse(row.data) : null;
};
const validDate = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const bookingTimeValid = (date, time) =>
  validDate(date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
function ledger(db, userId, amount, title, eventKey, bookingId = null) {
  const inserted = run(
    db,
    "INSERT OR IGNORE INTO ledger VALUES (?,?,?,?,?,?,?)",
    randomUUID(),
    userId,
    dateAt(),
    title,
    amount,
    bookingId,
    eventKey,
  );
  if (inserted.changes)
    run(db, "UPDATE users SET balance=balance+? WHERE id=?", amount, userId);
}
function slots(db, masterId, date, serviceId) {
  check(validDate(date), "Выберите корректную дату");
  const master = one(
    db,
    "SELECT * FROM masters WHERE id=? AND active=1",
    masterId,
  );
  const serviceRow = one(
    db,
    "SELECT * FROM services WHERE id=? AND active=1",
    serviceId,
  );
  check(
    master && serviceRow && master.businessId === serviceRow.businessId,
    "Услуга и мастер не найдены",
  );
  const service = JSON.parse(serviceRow.data);
  const bookings = all(
    db,
    "SELECT startMin,durationMin FROM bookings WHERE masterId=? AND date=? AND status IN ('confirmed','completed')",
    masterId,
    date,
  );
  return Array.from({ length: 20 }, (_, i) => 600 + i * 30).map((start) => {
    const time = `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`;
    return {
      id: `${masterId}-${date}-${time}`,
      masterId,
      date,
      time,
      available:
        start + service.durationMin <= 1200 &&
        startAt(date, time) > Date.now() &&
        startAt(date, time) < Date.now() + 91 * 86400000 &&
        !bookings.some(
          (b) =>
            b.startMin < start + service.durationMin &&
            b.startMin + b.durationMin > start,
        ),
    };
  });
}
export function createApp(db, { demo = false } = {}) {
  const limits = new Map();
  const limit = (key, max = 30) => {
    const now = Date.now();
    for (const [k, v] of limits) if (v.until < now) limits.delete(k);
    const state = limits.get(key) || { until: now + 15 * 60000, count: 0 };
    state.count++;
    limits.set(key, state);
    check(
      state.count <= max,
      "Слишком много запросов. Повторите через 15 минут.",
      429,
    );
  };
  return createServer(async (req, res) => {
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    };
    const send = (value, status = 200, extra = {}) => {
      res.writeHead(status, { ...headers, ...extra });
      res.end(JSON.stringify(value));
    };
    try {
      const url = new URL(req.url, "http://localhost"),
        path = url.pathname,
        method = req.method;
      if (!path.startsWith("/api/")) {
        check(
          method === "GET" || method === "HEAD",
          "Метод не поддерживается",
          405,
        );
        const base = resolve(root, "dist");
        let file = resolve(base, "." + decodeURIComponent(path));
        check(
          file === base || file.startsWith(base + sep),
          "Недопустимый путь",
          400,
        );
        if (!existsSync(file) || !statSync(file).isFile())
          file = resolve(base, "index.html");
        if (!existsSync(file)) {
          res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
          res.end(
            "API TIAO работает. Для интерфейса: npm run dev или npm run build.",
          );
          return;
        }
        const types = {
          ".html": "text/html; charset=utf-8",
          ".js": "text/javascript",
          ".css": "text/css",
          ".svg": "image/svg+xml",
          ".png": "image/png",
          ".jpg": "image/jpeg",
          ".woff2": "font/woff2",
        };
        res.writeHead(200, {
          "Content-Type": types[extname(file)] || "application/octet-stream",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": file.endsWith("index.html")
            ? "no-cache"
            : "public,max-age=3600",
        });
        if (method === "HEAD") res.end();
        else createReadStream(file).pipe(res);
        return;
      }
      if (!["GET", "HEAD"].includes(method)) {
        const origin = req.headers.origin;
        const allowed = [
          `http://${req.headers.host}`,
          `https://${req.headers.host}`,
          process.env.PUBLIC_ORIGIN,
        ].filter(Boolean);
        check(
          !origin || allowed.includes(origin),
          "Запрос с другого сайта запрещён",
          403,
        );
        check(
          (req.headers["content-type"] || "").includes("application/json"),
          "Требуется JSON",
          415,
        );
      }
      let body = {};
      if (!["GET", "HEAD"].includes(method)) {
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          check(Buffer.byteLength(raw) <= 16384, "Слишком большой запрос", 413);
        }
        try {
          body = JSON.parse(raw || "{}");
        } catch {
          throw new ApiError(400, "Некорректный JSON");
        }
        check(
          body && typeof body === "object" && !Array.isArray(body),
          "Некорректный запрос",
        );
      }
      const cookie = (req.headers.cookie || "")
        .split(";")
        .map((s) => s.trim())
        .find((s) => s.startsWith("tiao_session="))
        ?.slice(13);
      let user = cookie
        ? one(
            db,
            "SELECT u.* FROM sessions s JOIN users u ON u.id=s.userId WHERE s.hash=? AND s.expires>?",
            hash(cookie),
            Date.now(),
          )
        : null;
      const requireUser = (role) => {
        check(user, "Войдите в аккаунт", 401);
        if (role) check(user.role === role, "Недостаточно прав", 403);
        return user;
      };
      const ownedBooking = (id) => {
        requireUser();
        const b = one(db, "SELECT * FROM bookings WHERE id=?", id);
        check(
          b &&
            (user.role === "client"
              ? b.userId === user.id
              : user.role === "master"
                ? b.masterId === user.masterId
                : b.businessId === user.businessId),
          "Запись не найдена",
          404,
        );
        return b;
      };
      const setSession = (id) => {
        const raw = token();
        run(db, "DELETE FROM sessions WHERE expires<?", Date.now());
        if (cookie) run(db, "DELETE FROM sessions WHERE hash=?", hash(cookie));
        run(
          db,
          "INSERT INTO sessions VALUES (?,?,?)",
          hash(raw),
          id,
          Date.now() + 7 * 86400000,
        );
        user = one(db, "SELECT * FROM users WHERE id=?", id);
        return {
          "Set-Cookie": `tiao_session=${raw}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
        };
      };
      if (path === "/api/config" && method === "GET")
        return send({
          demo,
          tokenRate: 10,
          city: "Астана",
          ai: !!aiProvider(),
          aiProvider: aiProvider(),
          places: !!process.env.DGIS_API_KEY,
        });
      if (path === "/api/health") return send({ ok: true });
      if (path === "/api/auth/me" && method === "GET")
        return send(publicUser(user));
      if (path === "/api/auth/logout" && method === "POST") {
        if (cookie) run(db, "DELETE FROM sessions WHERE hash=?", hash(cookie));
        return send({ ok: true }, 200, {
          "Set-Cookie":
            "tiao_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
        });
      }
      if (path === "/api/auth/login" && method === "POST") {
        limit("login:" + req.socket.remoteAddress, 40);
        const email = text(body.email, 3, 254).toLowerCase(),
          password = text(body.password, 1, 128);
        const found = one(db, "SELECT * FROM users WHERE email=?", email);
        check(
          demo || !email.endsWith("@tiao.demo"),
          "Быстрый вход выключен",
          403,
        );
        check(
          await passwordMatches(password, found?.password),
          "Неверная почта или пароль",
          401,
        );
        const cookies = setSession(found.id);
        return send(publicUser(user), 200, cookies);
      }
      if (path === "/api/auth/register" && method === "POST") {
        limit("register:" + req.socket.remoteAddress, 20);
        const name = text(body.name, 2, 60),
          email = text(body.email, 5, 254).toLowerCase(),
          password = text(body.password, 10, 128);
        check(
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
          "Введите корректную почту",
        );
        check(
          !email.endsWith("@tiao.demo"),
          "Этот домен зарезервирован для ознакомительных аккаунтов",
        );
        check(
          ["client", "business", "master"].includes(body.role),
          "Выберите роль",
        );
        const pass = await passwordHash(password),
          id = randomUUID();
        transaction(db, () => {
          check(
            !one(db, "SELECT 1 FROM users WHERE email=?", email),
            "Этот email уже зарегистрирован",
            409,
          );
          let businessId = null,
            masterId = null;
          if (body.role === "business") {
            businessId = randomUUID();
            const name = text(body.businessName, 2, 100),
              address = text(body.address, 5, 200);
            run(
              db,
              "INSERT INTO businesses VALUES (?,?)",
              businessId,
              JSON.stringify({
                id: businessId,
                name,
                address,
                city: "Астана",
                district: "Не указан",
                category: "Салоны красоты",
                rating: 0,
                reviewCount: 0,
                description: "",
                image: "/salon.svg",
                today: true,
                tag: "На TIAO",
                bookable: true,
                source: "owner",
                lat: null,
                lng: null,
              }),
            );
          }
          if (body.role === "master") {
            const invite = one(
              db,
              "SELECT * FROM invites WHERE hash=? AND used=0 AND expires>?",
              hash(text(body.inviteCode, 20, 128)),
              Date.now(),
            );
            check(
              invite && invite.email === email,
              "Приглашение не найдено, истекло или выдано на другую почту",
              403,
            );
            check(
              !one(db, "SELECT 1 FROM users WHERE masterId=?", invite.masterId),
              "У мастера уже есть аккаунт",
              409,
            );
            check(
              one(
                db,
                "SELECT 1 FROM masters WHERE id=? AND active=1",
                invite.masterId,
              ),
              "Мастер больше не работает в салоне",
              409,
            );
            businessId = invite.businessId;
            masterId = invite.masterId;
            run(db, "UPDATE invites SET used=1 WHERE hash=?", invite.hash);
          }
          run(
            db,
            "INSERT INTO users(id,email,name,password,role,businessId,masterId,createdAt) VALUES (?,?,?,?,?,?,?,?)",
            id,
            email,
            name,
            pass,
            body.role,
            businessId,
            masterId,
            Date.now(),
          );
        });
        const cookies = setSession(id);
        return send(publicUser(user), 201, cookies);
      }
      if (path === "/api/auth/profile" && method === "PATCH") {
        requireUser();
        const name = text(body.name, 2, 60),
          email = text(body.email, 5, 254).toLowerCase();
        check(
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
          "Введите корректный email",
        );
        check(
          !one(
            db,
            "SELECT 1 FROM users WHERE email=? AND id<>?",
            email,
            user.id,
          ),
          "Этот email занят",
          409,
        );
        run(
          db,
          "UPDATE users SET name=?,email=?,phone=?,district=?,category=? WHERE id=?",
          name,
          email,
          text(body.phone, 0, 30),
          text(body.district, 0, 100),
          text(body.category, 0, 100),
          user.id,
        );
        return send(
          publicUser(one(db, "SELECT * FROM users WHERE id=?", user.id)),
        );
      }
      if (path === "/api/businesses" && method === "GET")
        return send(parseData(all(db, "SELECT data FROM businesses")));
      if (
        ["/api/services", "/api/masters"].includes(path) &&
        method === "GET"
      ) {
        const table = path.slice(5);
        return send(
          parseData(all(db, `SELECT data FROM ${table} WHERE active=1`)),
        );
      }
      if (path === "/api/reviews" && method === "GET") return send([]);
      if (path === "/api/referrals" && method === "GET") {
        requireUser();
        return send([]);
      }
      if (path === "/api/plans" && method === "GET")
        return send(
          JSON.parse(
            readFileSync(resolve(root, "src/mocks/plans.json"), "utf8"),
          ),
        );
      if (path === "/api/slots" && method === "GET")
        return send(
          slots(
            db,
            url.searchParams.get("masterId"),
            url.searchParams.get("date"),
            url.searchParams.get("serviceId"),
          ),
        );
      if (path === "/api/bookings" && method === "GET") {
        requireUser();
        const field =
          user.role === "client"
            ? "userId"
            : user.role === "master"
              ? "masterId"
              : "businessId";
        return send(
          all(
            db,
            `SELECT * FROM bookings WHERE ${field}=? ORDER BY date DESC,time`,
            user[field] || user.id,
          ),
        );
      }
      if (path === "/api/bookings" && method === "POST") {
        requireUser("client");
        check(
          demo,
          "Платёжный сервис ещё не подключён. Подтверждение предоплаты пока недоступно.",
          503,
        );
        const serviceId = text(body.serviceId, 1, 100),
          masterId = text(body.masterId, 1, 100),
          date = text(body.date, 10, 10),
          time = text(body.time, 5, 5);
        check(bookingTimeValid(date, time), "Некорректная дата или время");
        check(!body.fail, "Платёж отклонён. Баланс не изменён.", 402);
        const booking = transaction(db, () => {
          const service = jsonData(db, "services", serviceId);
          check(
            service && jsonData(db, "businesses", service.businessId)?.bookable,
            "Запись в этот салон пока недоступна",
          );
          check(
            slots(db, masterId, date, serviceId).find((s) => s.time === time)
              ?.available,
            "Это время уже занято или недоступно. Выберите другое.",
            409,
          );
          const balance = one(
            db,
            "SELECT balance FROM users WHERE id=?",
            user.id,
          ).balance;
          const tokensUsed = body.useTokens
            ? Math.min(balance, Math.floor(service.prepaymentAmount / 20))
            : 0;
          const id = randomUUID();
          run(
            db,
            "INSERT INTO bookings VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            id,
            user.id,
            service.businessId,
            masterId,
            serviceId,
            date,
            time,
            mins(time),
            service.durationMin,
            "confirmed",
            service.price,
            service.prepaymentAmount,
            tokensUsed,
            service.name,
            user.name,
            text(body.comment || "", 0, 500),
            Date.now(),
          );
          if (tokensUsed)
            ledger(
              db,
              user.id,
              -tokensUsed,
              "Оплата записи токенами",
              `pay:${id}`,
              id,
            );
          return one(db, "SELECT * FROM bookings WHERE id=?", id);
        });
        return send(booking, 201);
      }
      const action = path.match(/^\/api\/bookings\/([^/]+)\/(cancel|status)$/);
      if (action && method === "POST")
        return send(
          transaction(db, () => {
            const b = ownedBooking(action[1]);
            check(
              b.status === "confirmed",
              "Статус этой записи уже изменён",
              409,
            );
            if (action[2] === "cancel") {
              requireUser("client");
              check(
                startAt(b.date, b.time) > Date.now(),
                "Время записи уже наступило",
                409,
              );
              const refunded = startAt(b.date, b.time) - Date.now() >= 86400000;
              run(
                db,
                "UPDATE bookings SET status='cancelled' WHERE id=?",
                b.id,
              );
              if (refunded && b.tokensUsed)
                ledger(
                  db,
                  b.userId,
                  b.tokensUsed,
                  "Возврат токенов за отмену",
                  `refund:${b.id}`,
                  b.id,
                );
              return { refunded };
            }
            check(
              ["business", "master"].includes(user.role),
              "Недостаточно прав",
              403,
            );
            check(
              ["completed", "no_show"].includes(body.status),
              "Недопустимый статус",
            );
            check(
              startAt(b.date, b.time) <= Date.now(),
              "Визит ещё не начался",
              409,
            );
            run(
              db,
              "UPDATE bookings SET status=? WHERE id=?",
              body.status,
              b.id,
            );
            if (body.status === "completed")
              ledger(
                db,
                b.userId,
                Math.floor(b.price / 1000),
                "Бонус за завершённый визит",
                `visit:${b.id}`,
                b.id,
              );
            return { ok: true };
          }),
        );
      if (path === "/api/wallet" && method === "GET") {
        requireUser("client");
        return send({
          balance: one(db, "SELECT balance FROM users WHERE id=?", user.id)
            .balance,
          transactions: all(
            db,
            "SELECT id,date,title,amount,bookingId FROM ledger WHERE userId=? ORDER BY rowid DESC",
            user.id,
          ),
        });
      }
      if (path === "/api/wallet/topup" && method === "POST") {
        requireUser("client");
        check(demo, "Пополнение без списания денег выключено", 403);
        const amount = integer(body.amount, 100, 1000000);
        check(amount % 10 === 0, "Сумма должна быть кратна 10 ₸");
        const key = text(body.requestId, 10, 100);
        transaction(db, () =>
          ledger(
            db,
            user.id,
            amount / 10,
            "Пополнение • деньги не списаны",
            `topup:${user.id}:${key}`,
          ),
        );
        return send({ ok: true });
      }
      const entity = path.match(/^\/api\/(services|masters)(?:\/([^/]+))?$/);
      if (entity && ["POST", "DELETE"].includes(method)) {
        requireUser("business");
        const table = entity[1],
          id = method === "DELETE" ? entity[2] : text(body.id, 1, 100);
        const existing = one(db, `SELECT * FROM ${table} WHERE id=?`, id);
        check(
          !existing || existing.businessId === user.businessId,
          "Нет доступа к этой записи",
          403,
        );
        if (method === "DELETE") {
          check(existing, "Запись не найдена", 404);
          check(
            !one(
              db,
              `SELECT 1 FROM bookings WHERE ${table === "services" ? "serviceId" : "masterId"}=? AND status='confirmed'`,
              id,
            ),
            "Есть активные записи. Сначала завершите их.",
            409,
          );
          if (table === "masters")
            check(
              !one(db, "SELECT 1 FROM users WHERE masterId=?", id),
              "Сначала отключите аккаунт сотрудника; удаление связанного мастера недоступно",
              409,
            );
          run(db, `UPDATE ${table} SET active=0 WHERE id=?`, id);
          return send({ ok: true });
        }
        const value = {
          id,
          businessId: user.businessId,
          name: text(body.name, 2, 100),
        };
        if (table === "services") {
          value.price = integer(body.price, 100, 10000000);
          value.durationMin = integer(body.durationMin, 5, 480);
          value.prepaymentAmount = integer(
            body.prepaymentAmount,
            1,
            value.price,
          );
        } else {
          value.specialty = text(body.specialty, 2, 100);
          value.avatar = "";
        }
        run(
          db,
          `INSERT INTO ${table}(id,businessId,data) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,active=1`,
          id,
          user.businessId,
          JSON.stringify(value),
        );
        return send(value);
      }
      if (path === "/api/invites" && method === "POST") {
        requireUser("business");
        const masterId = text(body.masterId, 1, 100),
          email = text(body.email, 5, 254).toLowerCase();
        check(
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
          "Введите корректный email",
        );
        check(
          one(
            db,
            "SELECT 1 FROM masters WHERE id=? AND businessId=? AND active=1",
            masterId,
            user.businessId,
          ),
          "Мастер не найден",
          404,
        );
        check(
          !one(
            db,
            "SELECT 1 FROM users WHERE email=? OR masterId=?",
            email,
            masterId,
          ),
          "Аккаунт с этой почтой или для этого мастера уже существует",
          409,
        );
        const code = token(),
          expires = Date.now() + 72 * 3600000;
        transaction(db, () => {
          run(db, "DELETE FROM invites WHERE masterId=?", masterId);
          run(
            db,
            "INSERT INTO invites VALUES (?,?,?,?,?,0)",
            hash(code),
            user.businessId,
            masterId,
            email,
            expires,
          );
        });
        return send({ code, expires, email });
      }
      if (path === "/api/settings") {
        requireUser("business");
        const business = jsonData(db, "businesses", user.businessId),
          current = one(
            db,
            "SELECT * FROM settings WHERE businessId=?",
            user.businessId,
          );
        if (method === "GET")
          return send({
            ...business,
            ...(current ? JSON.parse(current.data) : {}),
          });
        if (method === "POST") {
          const next = {
            ...business,
            name: text(body.name, 2, 100),
            address: text(body.address, 5, 200),
            description: text(body.description || "", 0, 600),
            policy:
              "Бесплатная отмена не позднее чем за 24 часа до визита. При более поздней отмене или неявке предоплата не возвращается.",
          };
          if (body.category) {
            check(
              [
                "Барбершопы",
                "Салоны красоты",
                "Ногтевой сервис",
                "Массаж и SPA",
                "Брови и ресницы",
              ].includes(body.category),
              "Выберите категорию",
            );
            next.category = body.category;
          }
          if (body.district) next.district = text(body.district, 1, 60);
          for (const [key, min, max] of [
            ["lat", -90, 90],
            ["lng", -180, 180],
          ])
            if (body[key] !== undefined) {
              if (body[key] === null || body[key] === "") {
                next[key] = null;
                continue;
              }
              const n = Number(body[key]);
              check(
                Number.isFinite(n) && n >= min && n <= max,
                "Неверные координаты",
              );
              next[key] = n;
            }
          check(
            (next.lat == null) === (next.lng == null),
            "Укажите обе координаты или оставьте оба поля пустыми",
          );
          transaction(db, () => {
            run(
              db,
              "UPDATE businesses SET data=? WHERE id=?",
              JSON.stringify(next),
              user.businessId,
            );
            run(
              db,
              "INSERT INTO settings(businessId,data) VALUES (?,?) ON CONFLICT(businessId) DO UPDATE SET data=excluded.data",
              user.businessId,
              JSON.stringify(next),
            );
          });
          return send({ ok: true });
        }
      }
      if (path === "/api/plan") {
        requireUser("business");
        if (method === "GET")
          return send(
            one(
              db,
              "SELECT plan FROM settings WHERE businessId=?",
              user.businessId,
            )?.plan || "free",
          );
        if (method === "POST") {
          check(demo, "Платные тарифы ещё не подключены", 503);
          check(
            ["free", "pro", "business"].includes(body.id),
            "Неизвестный тариф",
          );
          run(
            db,
            "INSERT INTO settings(businessId,data,plan) VALUES (?,'{}',?) ON CONFLICT(businessId) DO UPDATE SET plan=excluded.plan",
            user.businessId,
            body.id,
          );
          return send({ ok: true });
        }
      }
      if (path === "/api/analytics" && method === "GET") {
        requireUser("business");
        const days = Number(url.searchParams.get("days") || 7);
        check([7, 30].includes(days), "Неверный период");
        const rows = all(
          db,
          "SELECT * FROM bookings WHERE businessId=? AND date>=? AND date<=?",
          user.businessId,
          dateAt(1 - days),
          dateAt(),
        );
        const count = (status) =>
          rows.filter((b) => b.status === status).length;
        const revenue = rows
          .filter((b) => b.status === "completed")
          .reduce((s, b) => s + b.price, 0);
        const noShow = count("no_show"),
          completed = count("completed");
        return send({
          days,
          total: rows.length,
          completed,
          noShow,
          cancelled: count("cancelled"),
          revenue,
          noShowRate:
            completed + noShow
              ? Math.round((noShow / (completed + noShow)) * 100)
              : 0,
          lostRevenue: rows
            .filter((b) => b.status === "no_show")
            .reduce((s, b) => s + Math.max(0, b.price - b.prepaymentPaid), 0),
          chart: Array.from({ length: days }, (_, i) => {
            const date = dateAt(i - days + 1),
              day = rows.filter((b) => b.date === date);
            return {
              date,
              revenue: day
                .filter((b) => b.status === "completed")
                .reduce((s, b) => s + b.price, 0),
              completed: day.filter((b) => b.status === "completed").length,
              noShow: day.filter((b) => b.status === "no_show").length,
              cancelled: day.filter((b) => b.status === "cancelled").length,
            };
          }),
        });
      }
      if (path === "/api/assistant" && method === "POST") {
        limit("ai:" + req.socket.remoteAddress, 40);
        const history = body.history ?? [];
        check(
          Array.isArray(history) && history.length <= 4,
          "Слишком длинная история поиска",
        );
        const context = history.map((value) => text(value, 2, 600));
        return send(
          await assist(db, text(body.message, 2, 600), { history: context }),
        );
      }
      if (path === "/api/places" && method === "GET") {
        limit("places:" + req.socket.remoteAddress, 40);
        return send(
          await externalPlaces(
            text(url.searchParams.get("q") || "Салоны красоты", 2, 100),
          ),
        );
      }
      throw new ApiError(404, "Маршрут не найден");
    } catch (error) {
      if (error.message?.includes("SLOT_CONFLICT"))
        return send({ error: "Это время уже занято. Выберите другое." }, 409);
      const status = error.status || 500;
      if (status === 500) console.error("API error:", error.message);
      send(
        {
          error:
            status === 500
              ? "Не удалось выполнить запрос. Попробуйте ещё раз."
              : error.message,
        },
        status,
      );
    }
  });
}
