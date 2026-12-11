import { useState, useMemo, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Search,
  Map,
  List,
  SlidersHorizontal,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import { api } from "../../services/api";
import { useAsync } from "../../lib/useAsync";
import { BusinessCard } from "../../components/BusinessCard";
import { BranchMap } from "../../components/BranchMap";
import { ErrorState, Skeleton, EmptyState } from "../../components/ui";
export function SearchPage() {
  const [params, setParams] = useSearchParams(),
    [source, setSource] = useState("all"),
    [budget, setBudget] = useState(""),
    [selected, setSelected] = useState("");
  const resource = useAsync(() =>
    Promise.all([api.businesses(), api.services()]),
  );
  const query = params.get("q") || "",
    category = params.get("category") || "",
<<<<<<< HEAD
    district = params.get("district") || "",
=======
>>>>>>> origin/main
    map = params.get("view") === "map";
  const change = (key: string, value: string) =>
    setParams((p) => {
      if (value) p.set(key, value);
      else p.delete(key);
      return p;
    });
  const results = useMemo(
    () =>
      resource.data?.[0].filter((b) => {
        const services = resource.data![1].filter((s) => s.businessId === b.id);
        return (
          (!query ||
            `${b.name} ${b.address} ${b.category} ${services.map((s) => s.name).join(" ")}`
              .toLowerCase()
              .includes(query.toLowerCase())) &&
          (!category ||
            category === "Все категории" ||
            category === "Все услуги" ||
            b.category === category) &&
<<<<<<< HEAD
          (!district || b.district === district) &&
=======
>>>>>>> origin/main
          (source === "all" ||
            (source === "real" && b.source === "osm") ||
            (source === "connected" && b.bookable) ||
            (source === "demo" && b.source === "demo")) &&
          (!budget || services.some((s) => s.price <= Number(budget)))
        );
      }) || [],
<<<<<<< HEAD
    [resource.data, query, category, district, source, budget],
=======
    [resource.data, query, category, source, budget],
>>>>>>> origin/main
  );
  const onSelect = useCallback((id: string) => setSelected(id), []);
  return (
    <div className="container page discover-page">
      <div className="section-heading">
        <div>
          <div className="eyebrow">АСТАНА • МЕСТА, КОТОРЫЕ РЯДОМ</div>
          <h1 className="page-title">Найдите своё место</h1>
          <p className="muted">
            Сравните салоны и выберите время у подключённых мастеров.
          </p>
        </div>
        <Link className="btn btn-secondary" to="/assistant">
          <Sparkles size={18} />
          Помочь с выбором
        </Link>
      </div>
      <div className="discovery-search">
        <Search size={21} />
        <input
          aria-label="Поиск салона, услуги или адреса"
          value={query}
          onChange={(e) => change("q", e.target.value)}
          placeholder="Салон, услуга или адрес"
        />
        <span>Астана</span>
      </div>
      <div className="discovery-filters">
        <SlidersHorizontal size={18} />
        <select
          aria-label="Категория"
          value={category}
          onChange={(e) => change("category", e.target.value)}
        >
          <option value="">Все категории</option>
          {[
            "Барбершопы",
            "Салоны красоты",
            "Ногтевой сервис",
            "Массаж и SPA",
            "Брови и ресницы",
          ].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
<<<<<<< HEAD
          aria-label="Район"
          value={district}
          onChange={(e) => change("district", e.target.value)}
        >
          <option value="">Все районы</option>
          {[
            "Есильский",
            "Нура",
            "Алматинский",
            "Сарыаркинский",
            "Байконурский",
          ].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select
=======
>>>>>>> origin/main
          aria-label="Источник каталога"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          <option value="all">Все места</option>
          <option value="real">Реальные места · OSM</option>
          <option value="connected">С онлайн-записью</option>
          <option value="demo">Примеры салонов</option>
        </select>
        <select
          aria-label="Бюджет"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
        >
          <option value="">Любой бюджет</option>
          <option value="5000">До 5 000 ₸</option>
          <option value="10000">До 10 000 ₸</option>
          <option value="20000">До 20 000 ₸</option>
        </select>
        <div className="view-toggle">
          <button
            aria-label="Список"
            aria-pressed={!map}
            className={!map ? "active" : ""}
            onClick={() => change("view", "")}
          >
            <List size={18} />
          </button>
          <button
            aria-label="Карта"
            aria-pressed={map}
            className={map ? "active" : ""}
            onClick={() => change("view", "map")}
          >
            <Map size={18} />
          </button>
        </div>
      </div>
      <div className="catalog-caption">
        <span>
          <b>{results.length}</b> мест в подборке
        </span>
        <span>OSM — открытый каталог. Примерные карточки отмечены отдельно.</span>
      </div>
      {resource.loading ? (
        <Skeleton />
      ) : resource.error ? (
        <ErrorState error={resource.error} retry={resource.reload} />
      ) : !results.length ? (
        <EmptyState
          title="Нет подходящих мест"
          text="Измените запрос или фильтры."
        />
      ) : map ? (
        <div className="map-discovery">
          <div className="map-place-list">
            {results.map((b) => (
              <button
                key={b.id}
                className={`map-place ${selected === b.id ? "selected" : ""}`}
                onClick={() => setSelected(b.id)}
              >
                <span
                  className={`source-dot ${b.source === "osm" ? "green" : ""}`}
                />
                <div>
                  <small>{b.category}</small>
                  <b>{b.name}</b>
                  <p>{b.address}</p>
                  <span>
                    {b.source === "demo"
                      ? "Пример салона"
                      : b.bookable
                        ? "Онлайн-запись"
                        : "Каталог OSM"}
                  </span>
                  {selected === b.id && (
                    <Link to={`/business/${b.id}`} className="text-link">
                      Открыть карточку <ArrowUpRight size={14} />
                    </Link>
                  )}
                </div>
              </button>
            ))}
          </div>
          <BranchMap
            businesses={results}
            selected={selected}
            onSelect={onSelect}
          />
        </div>
      ) : (
        <div className="grid-cards search-grid">
          {results.map((b) => (
            <BusinessCard
              key={b.id}
              business={b}
              services={resource.data?.[1] || []}
            />
          ))}
        </div>
      )}
      <p className="helper mt-6">
        Источник открытых точек:{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap contributors, ODbL
        </a>
        . Каталог может быть неполным; цены и часы работы уточняйте у салона.
        Карта требует интернета.
      </p>
    </div>
  );
}
