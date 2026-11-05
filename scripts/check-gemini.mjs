import { extractIntent, DEFAULT_GEMINI_MODEL } from "../server/ai.mjs";

if (!process.env.GEMINI_API_KEY?.trim()) {
  console.error(
    "GEMINI_API_KEY не заполнен в .env. Сохраните ключ и повторите npm run check:gemini.",
  );
  process.exitCode = 2;
} else {
  try {
    const result = await extractIntent(
      "А теперь до 7 тысяч, только с онлайн-записью",
      {
        history: ["Нужен маникюр в Астане"],
      },
    );
    if (
      result?.provider !== "gemini" ||
      result.filters.service !== "manicure" ||
      result.filters.budget !== 7000 ||
      !result.filters.bookableOnly
    ) {
      throw new Error("UNEXPECTED_FILTERS");
    }
    console.log(
      "Gemini: подключение работает. Модель: " +
        (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL),
    );
    console.log(
      "Проверено: контекст запроса, маникюр, бюджет 7 000 ₸, онлайн-запись.",
    );
  } catch (error) {
    const code = /^AI_HTTP_\d{3}$|^INVALID_AI_MODEL$|^UNEXPECTED_FILTERS$/.test(
      error.message,
    )
      ? error.message
      : "AI_CONNECTION_OR_RESPONSE_ERROR";
    console.error("Проверка Gemini не пройдена: " + code);
    if (code === "AI_HTTP_429")
      console.error("Проверьте квоту и тариф проекта в Google AI Studio.");
    else if (["AI_HTTP_401", "AI_HTTP_403"].includes(code))
      console.error("Проверьте ключ, доступ к API и ограничения проекта.");
    else if (code === "AI_HTTP_404")
      console.error(
        "Проверьте доступность модели GEMINI_MODEL для вашего проекта.",
      );
    else console.error("Проверьте подключение к интернету и настройки модели.");
    process.exitCode = 1;
  }
}
