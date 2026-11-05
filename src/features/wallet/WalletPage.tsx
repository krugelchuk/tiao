import { useState, useRef, useEffect } from "react";
import {
  Coins,
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { useApp, useToast } from "../../store";
import { api } from "../../services/api";
import { useAsync } from "../../lib/useAsync";
import { dateLabel, money } from "../../lib/format";
export function WalletPage() {
  const { balance, transactions, refreshWallet } = useApp(),
    show = useToast((s) => s.show),
    [amount, setAmount] = useState(5000),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const requestId = useRef(crypto.randomUUID()),
    config = useAsync(api.config);
  useEffect(() => {
    refreshWallet().catch((e) => setError(e.message));
  }, [refreshWallet]);
  const valid =
    Number.isInteger(amount) &&
    amount >= 100 &&
    amount <= 1000000 &&
    amount % 10 === 0;
  return (
    <div className="container page narrow">
      <div className="eyebrow">ВАШ БАЛАНС TIAO</div>
      <h1 className="page-title">Кошелёк</h1>
      <div className="wallet-card">
        <div>
          <span>Доступно токенов</span>
          <h2>
            {balance.toLocaleString("ru")} <small>T</small>
          </h2>
          <p>Эквивалент {money(balance * 10)} · 1 токен = 10 ₸</p>
        </div>
        <Coins size={82} strokeWidth={1} />
      </div>
      <div className="wallet-layout">
        <section className="panel">
          <div className="section-heading">
            <h2>Пополнить баланс</h2>
            <span className="badge blue">БЕЗ СПИСАНИЯ</span>
          </div>
          <p className="muted">
            Посмотрите, как тенге конвертируются в токены.
          </p>
          <form
            className="form-stack mt-5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!valid) return;
              setBusy(true);
              setError("");
              try {
                await api.topup(amount, requestId.current);
                requestId.current = crypto.randomUUID();
                show(`Начислено ${amount / 10} токенов`);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Сумма в тенге
              <input
                type="number"
                value={amount}
                min={100}
                max={1000000}
                step={10}
                disabled={busy}
                onChange={(e) => {
                  setAmount(Number(e.target.value));
                  requestId.current = crypto.randomUUID();
                }}
              />
            </label>
            <div className="topup-presets">
              {[1000, 5000, 10000].map((n) => (
                <button
                  type="button"
                  disabled={busy}
                  key={n}
                  className={n === amount ? "selected" : ""}
                  onClick={() => {
                    setAmount(n);
                    requestId.current = crypto.randomUUID();
                  }}
                >
                  {money(n)}
                </button>
              ))}
            </div>
            <div className="conversion">
              <span>{valid ? money(amount) : "—"}</span>
              <ArrowUpRight size={20} />
              <strong>
                {valid ? (amount / 10).toLocaleString("ru") : "—"} токенов
              </strong>
            </div>
            {error && (
              <p className="error-box" role="alert">
                {error}
              </p>
            )}
            <button
              className="btn btn-primary w-full"
              disabled={busy || !valid || !config.data?.demo}
            >
              <Plus size={17} />
              {busy ? "Начисляем…" : "Пополнить баланс"}
            </button>
            <p className="helper">
              <ShieldCheck size={15} /> Банковская карта не нужна. Реальные
              деньги не списываются. Полученные токены доступны только внутри
              TIAO.
            </p>
          </form>
        </section>
        <section className="panel">
          <h2>Как использовать</h2>
          <p className="muted mt-3">
            Токенами можно покрыть до 50% предоплаты при записи.
          </p>
          <div className="token-example">
            <b>Пример</b>
            <p>Предоплата 2 000 ₸ → до 100 токенов + 1 000 ₸.</p>
          </div>
          <p className="helper">
            После завершённого визита: 1 токен за каждую полную 1 000 ₸
            стоимости услуги. При отмене за 24 часа токены возвращаются.
          </p>
        </section>
      </div>
      <section className="panel mt-6">
        <h2>История операций</h2>
        {!transactions.length ? (
          <p className="muted mt-5">
            Здесь появятся пополнения, списания и бонусы.
          </p>
        ) : (
          transactions.map((t) => (
            <div className="transaction" key={t.id}>
              <span
                className={`transaction-icon ${t.amount > 0 ? "positive" : ""}`}
              >
                {t.amount > 0 ? <ArrowDownLeft /> : <ArrowUpRight />}
              </span>
              <div>
                <b>{t.title}</b>
                <small>{dateLabel(t.date)}</small>
              </div>
              <strong className={t.amount > 0 ? "positive" : ""}>
                {t.amount > 0 ? "+" : ""}
                {t.amount} T
              </strong>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
