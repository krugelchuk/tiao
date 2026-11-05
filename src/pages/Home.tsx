import { copy } from "../i18n/ru";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ShieldCheck,
  Search,
  MapPin,
  Sparkles,
  Scissors,
  Hand,
  Flower2,
  Eye,
  Heart,
  CalendarCheck,
  Coins,
  ChevronDown,
} from "lucide-react";
import { ru } from "../i18n/ru";
import { api } from "../services/api";
import { useAsync } from "../lib/useAsync";
import { BusinessCard } from "../components/BusinessCard";
import {
  Button,
  ErrorState,
  SectionHeading,
  Skeleton,
  TextLink,
} from "../components/ui";
const icons = [Scissors, Sparkles, Hand, Flower2, Eye];
export function Home() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(copy.searchpage_263);
  const { data, loading, error, reload } = useAsync(() =>
    Promise.all([api.businesses(), api.services()]),
  );
  return (
    <>
      <section className="hero container">
        <div className="hero-copy">
          <div className="hero-pill">
            <span />
            {copy.home_326}
          </div>
          <h1>
            {copy.home_327}
            <br />
            <span>{copy.home_328}</span>
          </h1>
          <p className="hero-description">
            {copy.home_329}
            <br className="desktop-break" />
            {copy.home_330}
          </p>
          <form
            className="hero-search"
            onSubmit={(e) => {
              e.preventDefault();
              navigate(`/search?q=${encodeURIComponent(query)}`);
            }}
          >
            <Search size={21} />
            <input
              aria-label={copy.home_331}
              placeholder={ru.hero.search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Button type="submit">
              {copy.layout_14}
              <ArrowRight size={17} />
            </Button>
          </form>
          <div className="home-new-features">
            <Link to="/search?view=map">
              <MapPin size={15} />
              Карта салонов
            </Link>
            <Link to="/assistant">
              <Sparkles size={15} />
              Подобрать с помощником
            </Link>
            <Link to="/login">
              <Scissors size={15} />
              Кабинет мастера
            </Link>
          </div>
          <div className="hero-reassurance">
            <span>
              <ShieldCheck size={16} />
              {copy.home_332}
            </span>
            <i />
            <span>
              <Coins size={16} />
              {copy.home_333}
            </span>
          </div>
          <div className="social-proof">
            <div className="avatar-stack">
              {[
                "photo-1438761681033-6461ffad8d80",
                "photo-1500648767791-00dcc994a43e",
                "photo-1534528741775-53994a69daeb",
              ].map((p) => (
                <img
                  key={p}
                  src={`https://images.unsplash.com/${p}?auto=format&fit=crop&w=80&h=80&q=80`}
                  alt=""
                />
              ))}
            </div>
            <div>
              <span className="proof-stars">★★★★★</span>
              <small>{copy.home_334}</small>
            </div>
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-photo">
            <img
              src="https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1100&q=90"
              alt={copy.home_335}
            />
            <div className="hero-photo-gradient" />
            <div className="hero-photo-caption">
              <span>{copy.home_336}</span>
              <b>
                {copy.home_337}
                <br />
                {copy.home_338}
              </b>
            </div>
            <span className="photo-location">
              <MapPin size={13} />
              {copy.home_339}
            </span>
          </div>
          <div className="floating-booking">
            <span className="success-icon">
              <Check size={21} />
            </span>
            <div>
              <b>{copy.bookingpage_48}</b>
              <small>{copy.home_340}</small>
            </div>
            <CalendarCheck size={23} className="muted" />
          </div>
          <div className="floating-bonus">
            <span>✦</span>
            <div>
              <b>{copy.home_341}</b>
              <small>{copy.home_342}</small>
            </div>
          </div>
          <span className="hero-sparkle">✳</span>
        </div>
      </section>
      <section className="container categories-section">
        <div className="section-heading compact">
          <h2>{copy.home_343}</h2>
          <Link to="/search">
            <TextLink>{copy.searchpage_263}</TextLink>
          </Link>
        </div>
        <div className="category-grid">
          {ru.categories.slice(1).map((c, i) => {
            const Icon = icons[i];
            return (
              <Link
                to={`/search?category=${encodeURIComponent(c)}`}
                className="category-card"
                key={c}
              >
                <span className={`category-icon color-${i}`}>
                  <Icon size={26} strokeWidth={1.5} />
                </span>
                <div>
                  <b>{c}</b>
                  <small>
                    {
                      [
                        copy.home_344,
                        copy.home_345,
                        copy.home_346,
                        copy.home_347,
                        copy.home_348,
                      ][i]
                    }
                  </small>
                </div>
                <ArrowUpRight size={17} />
              </Link>
            );
          })}
        </div>
      </section>
      <section className="popular-section">
        <div className="container">
          <SectionHeading
            eyebrow={copy.home_349}
            title={copy.home_350}
            text={copy.home_351}
          >
            <Link to="/search" className="btn btn-secondary">
              {copy.businessprofile_309}
              <ArrowUpRight size={16} />
            </Link>
          </SectionHeading>
          <div className="filter-row">
            <div className="chips">
              {[copy.searchpage_263, ...ru.categories.slice(1, 4)].map((c) => (
                <button
                  className={`chip ${category === c ? "active" : ""}`}
                  onClick={() => setCategory(c)}
                  key={c}
                >
                  {c}
                </button>
              ))}
            </div>
            <Link to="/search" className="subtle-link">
              <MapPin size={15} />
              {copy.home_352}
              <ChevronDown size={13} />
            </Link>
          </div>
          {loading ? (
            <Skeleton />
          ) : error ? (
            <ErrorState error={error} retry={reload} />
          ) : (
            data && (
              <div className="grid-cards">
                {data[0]
                  .filter(
                    (b) =>
                      category === copy.searchpage_263 ||
                      b.category === category,
                  )
                  .sort((a, b) => Number(b.bookable) - Number(a.bookable))
                  .slice(0, 3)
                  .map((b) => (
                    <BusinessCard business={b} services={data[1]} key={b.id} />
                  ))}
              </div>
            )
          )}
          <p className="demo-caption">{copy.home_353}</p>
        </div>
      </section>
      <section className="container how-section">
        <SectionHeading eyebrow={copy.home_354} title={copy.home_355} />
        <div className="how-grid">
          {ru.how.map((s, i) => {
            const Icon = [Search, CalendarCheck, Heart][i];
            return (
              <div className="how-card" key={s.title}>
                <div className="how-top">
                  <span className="how-icon">
                    <Icon size={26} strokeWidth={1.5} />
                  </span>
                  <span className="step-number">0{i + 1}</span>
                </div>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            );
          })}
        </div>
      </section>
      <section className="container">
        <div className="business-banner">
          <div>
            <div className="eyebrow">{copy.home_356}</div>
            <h2>
              {copy.home_357}
              <br />
              {copy.home_358}
            </h2>
            <p>
              {copy.home_359}
              <br className="desktop-break" />
              {copy.home_360}
            </p>
            <Link className="btn btn-primary" to="/business/onboarding">
              {copy.home_361}
              <ArrowUpRight size={18} />
            </Link>
          </div>
          <div className="banner-visual">
            <div className="mini-schedule">
              <div className="flex justify-between">
                <b>{copy.home_362}</b>
                <CalendarCheck size={18} />
              </div>
              <small>{copy.home_363}</small>
              {[
                ["10:00", copy.home_364],
                ["11:30", copy.home_365],
                ["13:00", copy.home_364],
              ].map(([time, name]) => (
                <div className="mini-event" key={time}>
                  <span>{time}</span>
                  <div>
                    <b>{name}</b>
                    <small>
                      <Check size={12} />
                      {copy.bookingpage_51}
                    </small>
                  </div>
                </div>
              ))}
            </div>
            <span className="banner-star">✳</span>
          </div>
        </div>
      </section>
    </>
  );
}
