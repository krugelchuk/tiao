import { useApp } from "../../store";
import { copy } from "../../i18n/ru";
import { useState } from "react";
import { Search } from "lucide-react";
import { useAsync } from "../../lib/useAsync";
import { api } from "../../services/api";
import { dateLabel } from "../../lib/format";
import {
  Avatar,
  Badge,
  EmptyState,
  ErrorState,
  Modal,
  Skeleton,
} from "../../components/ui";
export function ClientsPage() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const resource = useAsync(api.bookings);
  const all =
    resource.data?.filter(
      (b) => b.businessId === useApp.getState().user?.businessId,
    ) || [];
  const clients = Array.from(new Set(all.map((b) => b.userId)))
    .map((id) => ({
      id,
      name: all.find((b) => b.userId === id)?.clientName || "",
      visits: all.filter((b) => b.userId === id),
    }))
    .filter((c) => c.name.toLowerCase().includes(query.toLowerCase()));
  return (
    <>
      <div className="eyebrow">{copy.clientspage_150}</div>
      <h1 className="page-title">{copy.clientspage_151}</h1>
      <div className="search-input">
        <Search size={20} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={copy.clientspage_152}
          placeholder={copy.clientspage_153}
        />
      </div>
      {resource.loading ? (
        <Skeleton />
      ) : resource.error ? (
        <ErrorState error={resource.error} retry={resource.reload} />
      ) : (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>{copy.clientspage_154}</th>
                <th>{copy.clientspage_155}</th>
                <th>{copy.clientspage_156}</th>
                <th>{copy.clientspage_157}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <Avatar name={c.name} />
                      <b>{c.name}</b>
                    </div>
                  </td>
                  <td>{c.visits.length}</td>
                  <td>
                    {c.visits.filter((b) => b.status === "completed").length}
                  </td>
                  <td>
                    {c.visits.filter((b) => b.status === "no_show").length}
                  </td>
                  <td>
                    <button
                      className="link-button"
                      onClick={() => setSelected(c.id)}
                    >
                      {copy.mybookings_89}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!clients.length && <EmptyState />}
        </div>
      )}
      {selected && (
        <Modal
          title={
            clients.find((c) => c.id === selected)?.name || copy.mybookings_89
          }
          onClose={() => setSelected("")}
        >
          {all
            .filter((b) => b.userId === selected)
            .map((b) => (
              <div className="transaction" key={b.id}>
                <div className="flex-1">
                  <b>{dateLabel(b.date)}</b>
                  <small>{b.time}</small>
                </div>
                <Badge status={b.status} />
              </div>
            ))}
        </Modal>
      )}
    </>
  );
}
