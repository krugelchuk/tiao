import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("src/mocks", { recursive: true });
const photos = [
  "photo-1503951914875-452162b0f3f1",
  "photo-1560066984-138dadb4c035",
  "photo-1604654894610-df63bc536371",
  "photo-1544161515-4ab6ce6db874",
  "photo-1521590832167-7bcbfaa6381f",
  "photo-1633681926022-84c23e8cb2e4",
];
const categories = [
  "Барбершопы",
  "Салоны красоты",
  "Ногтевой сервис",
  "Массаж и SPA",
  "Брови и ресницы",
];
const names = [
  "OLD BOY Barbershop",
  "MUSE beauty space",
  "Nail Kitchen",
  "Тишина SPA",
  "BROW ROOM",
  "BRITVA",
  "MONO studio",
  "Лак & кофе",
  "Balance massage",
  "Forma beauty",
  "Gentlemen’s Club",
  "AURA salon",
  "Pinky nail bar",
  "Soul SPA",
  "LAMI studio",
];
const districts = [
  "Есильский",
  "Нура",
  "Алматинский",
  "Сарыаркинский",
  "Байконурский",
];
const serviceNames = [
  ["Мужская стрижка", "Стрижка и оформление бороды", "Оформление бороды"],
  ["Женская стрижка", "Окрашивание волос", "Укладка"],
  ["Маникюр с покрытием", "Педикюр", "Укрепление ногтей"],
  ["Классический массаж", "SPA-ритуал", "Массаж спины"],
  [
    "Коррекция и окрашивание бровей",
    "Ламинирование ресниц",
    "Архитектура бровей",
  ],
];
const businesses = names.map((name, i) => ({
  id: `b${i + 1}`,
  name,
  category: categories[i % 5],
  district: districts[i % 5],
  address: [
    "пр. Кабанбай батыра, 21",
    "ул. Сыганак, 14",
    "пр. Тауелсиздик, 32",
    "ул. Кенесары, 42",
    "пр. Абая, 18",
  ][i % 5],
  rating: [4.9, 4.8, 4.9, 4.7, 5][i % 5],
  reviewCount: 48 + i * 13,
  image: `https://images.unsplash.com/${photos[i % 6]}?auto=format&fit=crop&w=1000&q=85`,
  description:
    "Место, где заботятся о деталях и вашем настроении. Опытные мастера, качественные материалы и время, посвящённое только вам.",
  today: i % 3 !== 2,
  tag: ["Выбор клиентов", "Уютное место", "Новый на TIAO", "", ""][i % 5],
}));
const services = businesses.flatMap((b, i) =>
  serviceNames[i % 5].map((name, j) => ({
    id: `s${i * 3 + j + 1}`,
    businessId: b.id,
    name,
    price: [6000, 9000, 7000, 12000, 5000][i % 5] + j * 2000,
    durationMin: 30 + j * 30,
    prepaymentAmount: [2000, 3000, 2000, 4000, 1500][i % 5] + j * 500,
  })),
);
const masters = businesses.flatMap((b, i) =>
  ["Александр", "Алина"].map((name, j) => ({
    id: `m${i * 2 + j + 1}`,
    businessId: b.id,
    name,
    specialty: j ? "Топ-мастер" : "Мастер",
    avatar: "",
  })),
);
const bookings = Array.from({ length: 25 }, (_, i) => ({
  id: `bk${i + 1}`,
  userId: i < 6 ? "u1" : `u${i + 1}`,
  businessId: i < 6 ? `b${(i % 5) + 1}` : "b1",
  serviceId: i < 6 ? `s${(i % 5) * 3 + 1}` : `s${(i % 3) + 1}`,
  masterId: i < 6 ? `m${(i % 5) * 2 + 1}` : `m${(i % 2) + 1}`,
  date: `2026-10-${String(18 + (i % 13)).padStart(2, "0")}`,
  time: `${String(10 + (i % 8)).padStart(2, "0")}:00`,
  status: [
    "confirmed",
    "confirmed",
    "completed",
    "cancelled",
    "pending_payment",
    "no_show",
  ][i % 6],
  prepaymentPaid: i % 6 === 4 ? 0 : 2000,
  tokensUsed: 0,
  comment: "",
  clientName: [
    "Дана Сулейменова",
    "Арман Касымов",
    "Алия Омарова",
    "Тимур Садыков",
  ][i % 4],
}));
const referrals = Array.from({ length: 8 }, (_, i) => ({
  id: `r${i}`,
  name: ["Алина К.", "Арман Т.", "Дана М.", "Алексей В."][i % 4],
  date: `2026-10-${10 + i}`,
  status: i % 3 ? "booked" : "registered",
  bonus: i % 3 ? 500 : 0,
  role: i < 4 ? "client" : "business",
}));
const transactions = [
  {
    id: "t1",
    date: "2026-10-25",
    title: "Друг записался по приглашению",
    amount: 500,
  },
  {
    id: "t2",
    date: "2026-10-22",
    title: "Оплата части предоплаты",
    amount: -300,
  },
  { id: "t3", date: "2026-10-20", title: "Бонус за визит", amount: 300 },
  {
    id: "t4",
    date: "2026-10-15",
    title: "Добро пожаловать в TIAO",
    amount: 1000,
  },
];
const reviews = businesses.flatMap((b) => [
  {
    id: `rv${b.id}1`,
    businessId: b.id,
    name: "Алина К.",
    date: "2026-10-20",
    rating: 5,
    text: "Очень уютное место. Мастер услышал все пожелания, результатом довольна. Обязательно вернусь!",
  },
  {
    id: `rv${b.id}2`,
    businessId: b.id,
    name: "Арман Т.",
    date: "2026-10-18",
    rating: 5,
    text: "Записался за пару минут, приняли вовремя. Всё понравилось.",
  },
]);
const plans = [
  {
    id: "free",
    name: "Бесплатный",
    price: 0,
    commission: 5,
    features: [
      "До 2 мастеров",
      "Календарь и онлайн-запись",
      "Базовая статистика",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: 9900,
    commission: 3,
    features: [
      "До 10 мастеров",
      "Расширенная аналитика",
      "Напоминания клиентам",
      "Реферальная программа",
    ],
  },
  {
    id: "business",
    name: "Business",
    price: 24900,
    commission: 2,
    features: [
      "Без ограничений по мастерам",
      "Несколько филиалов",
      "Персональный менеджер",
      "Все инструменты Pro",
    ],
  },
];
for (const [name, data] of Object.entries({
  businesses,
  services,
  masters,
  bookings,
  referrals,
  transactions,
  reviews,
  plans,
}))
  writeFileSync(`src/mocks/${name}.json`, JSON.stringify(data, null, 2));
