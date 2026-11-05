import { copy } from "../i18n/ru";
import { Heart, MapPin, Clock3, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { Business, Service } from "../types";
import { useApp } from "../store";
import { money } from "../lib/format";
import { Rating } from "./ui";
export function BusinessCard({
  business,
  services,
}: {
  business: Business;
  services: Service[];
}) {
  const favorites = useApp((s) => s.favorites);
  const toggle = useApp((s) => s.toggleFavorite);
  const min = Math.min(
    ...services.filter((s) => s.businessId === business.id).map((s) => s.price),
  );
  return (
    <article className="business-card">
      <div className="card-photo">
        <Link to={`/business/${business.id}`} tabIndex={-1} aria-hidden="true">
          <img src={business.image} alt="" loading="lazy" />
        </Link>
        {business.tag && (
          <span className="photo-tag">
            {business.tag === copy.businesscard_5 && <StarIcon />}
            {business.tag}
          </span>
        )}
        <button
          className={`favorite ${favorites.includes(business.id) ? "selected" : ""}`}
          onClick={() => toggle(business.id)}
          aria-label={copy.businesscard_6(business.name)}
          aria-pressed={favorites.includes(business.id)}
        >
          <Heart
            size={18}
            fill={favorites.includes(business.id) ? "currentColor" : "none"}
          />
        </button>
        <span className="photo-category">{business.category}</span>
      </div>
      <div className="card-body">
        <div className="flex items-start justify-between gap-2">
          <h3>
            <Link to={`/business/${business.id}`}>{business.name}</Link>
          </h3>
          <ArrowUpRight size={19} className="muted" />
        </div>
        {business.reviewCount > 0 ? (
          <Rating rating={business.rating} count={business.reviewCount} />
        ) : (
          <small className="muted">Отзывов в TIAO пока нет</small>
        )}
        <p className="address">
          <MapPin size={14} />
          {business.district !== "Не указан" && (
            <>
              {business.district}
              {copy.businesscard_7}
            </>
          )}
          {business.address}
        </p>
        <div className="card-bottom">
          <span>
            {Number.isFinite(min) ? (
              <>
                {copy.businesscard_8}
                <b>{money(min)}</b>
              </>
            ) : (
              copy.businesscard_9
            )}
          </span>
          <span className={business.today ? "available" : "muted"}>
            <Clock3 size={13} />
            {business.bookable ? "Онлайн-запись" : "Запись не подключена"}
          </span>
        </div>
      </div>
    </article>
  );
}
function StarIcon() {
  return <span>✦</span>;
}
