import { useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles, ArrowUpRight, Send, MapPin } from "lucide-react";
import { api, type Suggestion, type SuggestedBusiness } from "../services/api";
export function Assistant() {
  const [message, setMessage] = useState(""),
    [history, setHistory] = useState<string[]>([]),
    [result, setResult] = useState<Suggestion>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function ask(value: string, fresh = false) {
    if (value.trim().length < 2) return;
    setMessage(value);
    setBusy(true);
    setError("");
    try {
      const context = fresh ? [] : history.slice(-4);
      setResult(await api.assistant(value, context));
      setHistory([...context, value].slice(-4));
      setMessage("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="container page assistant-page">
      <div className="assistant-intro">
        <span className="assistant-symbol">
          <Sparkles size={32} />
        </span>
        <div className="eyebrow">TIAO ПОМОЩНИК</div>
        <h1>
          Ваш запрос.
          <br />
          <span>Подходящее место.</span>
        </h1>
        <p>
          Расскажите, что ищете. Например: «Мужская стрижка до 7 000 ₸ в
          Есильском районе».
        </p>
      </div>
      <div className="assistant-prompts">
        {[
          "Мужская стрижка до 7 000 ₸",
          "Маникюр до 10 000 ₸",
          "Массаж и SPA",
        ].map((q) => (
          <button disabled={busy} key={q} onClick={() => ask(q, true)}>
            {q}
            <ArrowUpRight size={15} />
          </button>
        ))}
      </div>
      {history.length > 0 && (
        <div className="assistant-context">
          <div>
            {history.map((q, i) => (
              <p key={i}>{q}</p>
            ))}
          </div>
          <button
            type="button"
            className="link-button"
            disabled={busy}
            onClick={() => {
              setHistory([]);
              setResult(undefined);
              setMessage("");
              setError("");
            }}
          >
            Новый поиск
          </button>
        </div>
      )}
      <form
        className="assistant-form"
        onSubmit={(e) => {
          e.preventDefault();
          ask(message);
        }}
      >
        <label className="sr-only" htmlFor="assistant-message">
          Что вы ищете?
        </label>
        <textarea
          id="assistant-message"
          rows={2}
          maxLength={600}
          minLength={2}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={
            history.length
              ? "Уточните запрос — например, «до 5 000 ₸»"
              : "Что хотите найти?"
          }
        />
        <button
          className="btn btn-primary"
          disabled={busy || message.trim().length < 2}
        >
          {busy ? "Подбираю…" : "Подобрать"}
          <Send size={17} />
        </button>
      </form>
      {error && (
        <div className="error-box" role="alert">
          {error}
        </div>
      )}
      {result ? (
        <section className="assistant-answer" aria-live="polite">
          <div className="assistant-answer-title">
            <Sparkles size={20} />
            <b>
              {result.mode === "ai"
                ? result.provider === "gemini"
                  ? "Подбор с Gemini"
                  : "ИИ-подбор"
                : "Подбор из каталога"}
            </b>
          </div>
          <p>{result.message}</p>
          <small className="muted">{result.notice}</small>
          <div className="assistant-filters" aria-label="Условия поиска">
            {(result.chips || []).map((chip) => (
              <span key={chip}>{chip}</span>
            ))}
          </div>
          <div className="assistant-results">
            {result.results.map((b) => (
              <ResultCard key={b.id} business={b} />
            ))}
          </div>
          {!!result.alternatives?.length && (
            <div className="assistant-alternatives">
              <h2>Ближайшие варианты по цене</h2>
              <p className="muted">Эти услуги стоят дороже вашего бюджета.</p>
              <div className="assistant-results">
                {result.alternatives.map((b) => (
                  <ResultCard key={b.id} business={b} />
                ))}
              </div>
            </div>
          )}
          {!!result.actions?.length && (
            <div className="assistant-prompts assistant-actions">
              {result.actions.map((action) => (
                <button
                  key={action.label}
                  disabled={busy}
                  onClick={() => ask(action.message)}
                >
                  {action.label}
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <p className="helper text-center">
          Подбор учитывает категорию, бюджет и район. Свободное время уточняется
          при записи.
        </p>
      )}
      <Link to="/search?view=map" className="text-link justify-center mt-6">
        Посмотреть все места на карте <ArrowUpRight size={16} />
      </Link>
    </div>
  );
}

function ResultCard({ business: b }: { business: SuggestedBusiness }) {
  return (
    <Link to={`/business/${b.id}`} className="assistant-result">
      <span className="result-icon">✂</span>
      <div className="assistant-result-details">
        <small>
          {b.category} ·{" "}
          {b.source === "demo"
            ? "Пример"
            : b.bookable
              ? "Онлайн-запись"
              : "OSM"}
        </small>
        <h3>{b.name}</h3>
        {b.matchedService && (
          <div className="assistant-service">
            <strong>
              {b.matchedService.name} ·{" "}
              {b.matchedService.price.toLocaleString("ru-RU")} ₸
            </strong>
            <span>
              {b.matchedService.durationMin} мин
              {b.priceDifference
                ? ` · На ${b.priceDifference.toLocaleString("ru-RU")} ₸ дороже бюджета`
                : ""}
            </span>
          </div>
        )}
        <p>
          <MapPin size={13} />
          {b.address}
        </p>
      </div>
      <ArrowUpRight size={20} />
    </Link>
  );
}
