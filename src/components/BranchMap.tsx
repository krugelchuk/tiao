import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Business } from "../types";
export function BranchMap({
  businesses,
  selected,
  onSelect,
}: {
  businesses: Business[];
  selected?: string;
  onSelect?: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    markers = useRef(new Map<string, L.Marker>());
  const [tileError, setTileError] = useState(false);
  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, {
      scrollWheelZoom: false,
    }).setView([51.145, 71.425], 12);
    map.current = instance;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    })
      .on("tileerror", () => setTileError(true))
      .addTo(instance);
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      instance.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    markers.current.forEach((m) => m.remove());
    markers.current.clear();
    const points: L.LatLngTuple[] = [];
    businesses.forEach((b) => {
      if (b.lat == null || b.lng == null) return;
      const point: L.LatLngTuple = [b.lat, b.lng];
      points.push(point);
      const icon = L.divIcon({
        className: "tiao-map-icon",
        html: `<span class="${b.source === "demo" ? "demo-pin" : b.bookable ? "connected-pin" : "catalog-pin"}">${b.bookable ? "✂" : "●"}</span>`,
        iconSize: [34, 42],
        iconAnchor: [17, 38],
      });
      const content = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = b.name;
      content.append(title);
      const address = document.createElement("p");
      address.textContent = b.address;
      content.append(address);
      const label = document.createElement("small");
      label.textContent =
        b.source === "demo"
          ? "Пример · условные координаты"
          : b.bookable
            ? "Доступна запись в TIAO"
            : "Каталог OSM • запись не подключена";
      content.append(label);
      const link = document.createElement("a");
      link.href = `/business/${encodeURIComponent(b.id)}`;
      link.textContent = "Открыть карточку →";
      link.className = "map-popup-link";
      content.append(link);
      const marker = L.marker(point, { icon, title: b.name })
        .bindPopup(content)
        .on("click", () => onSelect?.(b.id))
        .addTo(instance);
      markers.current.set(b.id, marker);
    });
    if (points.length)
      instance.fitBounds(L.latLngBounds(points), {
        padding: [40, 40],
        maxZoom: 14,
      });
  }, [businesses, onSelect]);
  useEffect(() => {
    const marker = selected ? markers.current.get(selected) : null;
    if (marker) {
      map.current?.panTo(marker.getLatLng());
      marker.openPopup();
    }
  }, [selected]);
  return (
    <div className="map-frame">
      <div
        className="branch-map"
        ref={container}
        role="region"
        aria-label="Карта салонов Астаны"
      />
      {tileError && (
        <p className="map-network-note">
          Подложка карты недоступна. Адреса остаются в списке.
        </p>
      )}
      <div className="map-legend">
        <span>
          <i className="red" />
          Запись в TIAO
        </span>
        <span>
          <i className="green" />
          Каталог OSM
        </span>
        <span>
          <i className="gray" />
          Примеры
        </span>
      </div>
    </div>
  );
}
