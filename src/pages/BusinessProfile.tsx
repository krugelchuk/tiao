import { copy } from "../i18n/ru";
import { Link, useParams } from "react-router-dom";
import {
  MapPin,
  Clock3,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { api } from "../services/api";
import { useAsync } from "../lib/useAsync";
import { money } from "../lib/format";
import { ru } from "../i18n/ru";
import { BranchMap } from "../components/BranchMap";
import {
  Avatar,
  EmptyState,
  ErrorState,
  Rating,
  Skeleton,
} from "../components/ui";
export function BusinessProfile() {
  const { id } = useParams();
  const { data, loading, error, reload } = useAsync(
    () =>
      Promise.all([
        api.businesses(),
        api.services(),
        api.masters(),
        api.reviews(),
      ]),
    [id],
  );
  if (loading)
    return (
      <div className="container page">
        <Skeleton />
      </div>
    );
  if (error) return <ErrorState error={error} retry={reload} />;
  const business = data?.[0].find((b) => b.id === id);
  if (!data || !business)
    return (
      <EmptyState title={copy.businessprofile_307}>
        <Link to="/search">{copy.businessprofile_308}</Link>
      </EmptyState>
    );
  if (business.source === "osm")
    return (
      <div className="container page">
        <Link className="back-link" to="/search?view=map">
          <ArrowLeft size={16} />К карте салонов
        </Link>
        <div className="profile-heading">
          <div>
            <span className="eyebrow">ОТКРЫТЫЙ КАТАЛОГ • АСТАНА</span>
            <h1 className="page-title">{business.name}</h1>
            <p className="muted">{business.category}</p>
          </div>
          <span className="badge blue">OpenStreetMap</span>
        </div>
        <div className="external-profile">
          <section className="panel">
            <h2>О месте</h2>
            <p className="muted mt-4">{business.description}</p>
            <div className="info-line">
              <MapPin size={19} />
              <p>{business.address}</p>
            </div>
            {business.openingHours && (
              <p>Часы работы из источника: {business.openingHours}</p>
            )}
            <div className="notice mt-6">
              <p>
                Этот салон ещё не подключён к TIAO. Онлайн-запись, цены и
                расписание мастеров недоступны.
              </p>
            </div>
            {business.sourceUrl && (
              <a
                className="btn btn-primary mt-6"
                href={business.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                Открыть источник
                <ArrowRight size={16} />
              </a>
            )}
            <p className="helper">
              Данные: © OpenStreetMap contributors, ODbL.{" "}
              {business.importedAt &&
                `Загружены ${new Date(business.importedAt).toLocaleDateString("ru")}.`}{" "}
              Рейтинги и отзывы не импортировались.
            </p>
          </section>
          <BranchMap businesses={[business]} />
        </div>
      </div>
    );
  return (
    <div className="container page">
      <Link className="back-link" to="/search">
        <ArrowLeft size={16} />
        {copy.businessprofile_309}
      </Link>
      <div className="profile-heading">
        <div>
          <span className="eyebrow">{business.category}</span>
          <h1 className="page-title">{business.name}</h1>
          <Rating rating={business.rating} count={business.reviewCount} />
        </div>
        <span className="address">
          <MapPin size={17} />
          {business.district}
          {copy.businessprofile_310}
          {business.address}
        </span>
      </div>
      {business.source === "demo" && (
        <div className="demo-profile-note">
          Пример карточки салона. Название, услуги, оценки и фотографии приведены для ознакомления.
        </div>
      )}
      <div className="gallery">
        <img
          src={business.image}
          alt={copy.businessprofile_311(business.name)}
        />
        <img
          src="https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=800&q=85"
          alt={copy.businessprofile_312}
        />
        <img
          src="https://images.unsplash.com/photo-1633681926022-84c23e8cb2e4?auto=format&fit=crop&w=800&q=85"
          alt={copy.businessprofile_313}
        />
      </div>
      <div className="profile-layout">
        <div>
          <section className="panel">
            <h2>{copy.businessprofile_314}</h2>
            <p className="muted">{copy.businessprofile_315}</p>
            {data[1]
              .filter((s) => s.businessId === id)
              .map((s) => (
                <div className="service-row" key={s.id}>
                  <div>
                    <h3>{s.name}</h3>
                    <span className="address">
                      <Clock3 size={14} />
                      {s.durationMin}
                      {copy.businessprofile_316}
                      {money(s.prepaymentAmount)}
                    </span>
                  </div>
                  <div className="service-action">
                    <b>{money(s.price)}</b>
                    <Link to={`/booking/${s.id}`} className="btn btn-primary">
                      {copy.businessprofile_317}
                      <ArrowRight size={15} />
                    </Link>
                  </div>
                </div>
              ))}
          </section>
          <section className="panel mt-5">
            <h2>{copy.businessprofile_318}</h2>
            <div className="master-list">
              {data[2]
                .filter((m) => m.businessId === id)
                .map((m) => (
                  <div className="master-item" key={m.id}>
                    <Avatar name={m.name} />
                    <div>
                      <b>{m.name}</b>
                      <small>{m.specialty}</small>
                    </div>
                  </div>
                ))}
            </div>
          </section>
          <section className="panel mt-5">
            <h2>{copy.businessprofile_319}</h2>
            <p className="muted text-sm">{copy.businessprofile_320}</p>
            {data[3]
              .filter((r) => r.businessId === id)
              .map((r) => (
                <article className="review" key={r.id}>
                  <div className="flex items-center gap-3">
                    <Avatar name={r.name} />
                    <b>{r.name}</b>
                    <Rating rating={r.rating} />
                  </div>
                  <p>{r.text}</p>
                </article>
              ))}
          </section>
        </div>
        <aside>
          <div className="panel">
            <h2>{copy.businessprofile_321}</h2>
            <p className="muted leading-7 mt-3">{business.description}</p>
            <div className="info-line">
              <MapPin size={18} />
              <span>
                {copy.businessprofile_322}
                {business.address}
                <small>
                  {business.district}
                  {copy.businessprofile_323}
                </small>
              </span>
            </div>
            <div className="info-line">
              <Clock3 size={18} />
              <span>{copy.businessprofile_324}</span>
            </div>
            <hr />
            <div className="info-line">
              <ShieldCheck size={22} />
              <b>{copy.businessprofile_325}</b>
            </div>
            <p className="muted text-sm leading-6">{ru.cancelPolicy}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
