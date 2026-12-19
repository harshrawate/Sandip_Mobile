import { useState } from "react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { LoadMore } from "../components/LoadMore";
import { ButtonSpinner, InlineLoader, SkeletonRows } from "../components/Loader";
import { usePagedList } from "../lib/usePagedList";
import { OfferForm, type AdminOffer } from "./OfferForm";

type Busy = { id: number; what: "toggle" | "up" | "down" | "delete" } | null;

function window_(o: AdminOffer) {
  if (!o.starts_on && !o.ends_on) return "Always";
  return `${o.starts_on ?? "Any time"} to ${o.ends_on ?? "no end"}`;
}

export function Offers() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [editing, setEditing] = useState<AdminOffer | "new" | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const { items, total, loading, loadingMore, error: loadError, moreError, loadMore, update, reload } =
    usePagedList<AdminOffer>("/api/admin/offers");

  async function run(id: number, what: NonNullable<Busy>["what"], fn: () => Promise<void>, fail: string) {
    if (busy) return;
    setError("");
    setBusy({ id, what });
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : fail);
    }
    setBusy(null);
  }

  const toggle = (o: AdminOffer) =>
    run(o.id, "toggle", async () => {
      const saved = await api.patch<AdminOffer>(`/api/admin/offers/${o.id}`, { is_active: !o.is_active });
      update((l) => l.map((x) => (x.id === o.id ? saved : x)));
    }, "Could not update the offer.");

  const move = (o: AdminOffer, dir: "up" | "down") =>
    run(o.id, dir, async () => {
      await api.post(`/api/admin/offers/${o.id}/move`, { direction: dir });
      reload();
    }, "Could not move the offer.");

  function remove(o: AdminOffer) {
    if (!window.confirm(`Delete offer "${o.title}"? This cannot be undone.`)) return;
    return run(o.id, "delete", async () => {
      await api.del(`/api/admin/offers/${o.id}`);
      update((l) => l.filter((x) => x.id !== o.id), -1);
    }, "Could not delete the offer.");
  }

  function saved() {
    setEditing(null);
    reload();
  }

  if (editing) {
    return <OfferForm offer={editing === "new" ? undefined : editing} onSaved={saved} onCancel={() => setEditing(null)} />;
  }

  const shown = items ?? [];
  const btn = "min-h-[44px] rounded-lg border px-4 disabled:opacity-60";
  const spin = (id: number, what: string) => busy?.id === id && busy.what === what && <ButtonSpinner />;

  return (
    <div className="p-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Offers</h1>
        <button onClick={() => setEditing("new")} className="min-h-[48px] rounded-lg bg-gray-900 px-5 text-base font-semibold text-white">
          Add offer
        </button>
      </div>
      <p className="mb-3 text-sm text-gray-600">Offers show in this order as a moving banner at the top of the shop page.</p>
      {(error || loadError) && <p role="alert" className="mb-3 text-red-600">{error || "Could not load offers."}</p>}
      {items === null && !loadError && <SkeletonRows count={3} />}
      {items !== null && loading && !loadError && <InlineLoader label="Updating list" />}
      {items && shown.length === 0 && <p className="text-gray-600">No offers yet.</p>}
      <ul className="divide-y rounded-xl border bg-white">
        {shown.map((o, i) => (
          <li key={o.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <img src={o.image_url} alt="" width={96} height={42} className="aspect-[16/7] w-24 shrink-0 rounded-lg bg-gray-100 object-cover" />
              <div className="min-w-0">
                <div className="truncate font-medium">{o.title}</div>
                <div className="text-sm text-gray-600">{window_(o)}</div>
                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs ${o.is_active ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-700"}`}>
                  {o.is_active ? "Active" : "Off"}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className={btn} disabled={busy !== null || i === 0} aria-busy={busy?.id === o.id && busy.what === "up"} aria-label={`Move ${o.title} up`} onClick={() => move(o, "up")}>
                {spin(o.id, "up")}Up
              </button>
              <button className={btn} disabled={busy !== null || (i === shown.length - 1 && shown.length >= total)} aria-busy={busy?.id === o.id && busy.what === "down"} aria-label={`Move ${o.title} down`} onClick={() => move(o, "down")}>
                {spin(o.id, "down")}Down
              </button>
              <button className={btn} disabled={busy !== null} aria-busy={busy?.id === o.id && busy.what === "toggle"} aria-label={`${o.is_active ? "Turn off" : "Turn on"} ${o.title}`} onClick={() => toggle(o)}>
                {spin(o.id, "toggle")}{o.is_active ? "Turn off" : "Turn on"}
              </button>
              <button className={btn} disabled={busy !== null} aria-label={`Edit ${o.title}`} onClick={() => setEditing(o)}>Edit</button>
              {isAdmin && (
                <button className={`${btn} border-red-300 text-red-700`} disabled={busy !== null} aria-busy={busy?.id === o.id && busy.what === "delete"} aria-label={`Delete ${o.title}`} onClick={() => remove(o)}>
                  {spin(o.id, "delete")}Delete
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {items !== null && !loadError && !loading && (
        <LoadMore shown={shown.length} total={total} loading={loadingMore} error={moreError} onClick={loadMore} />
      )}
    </div>
  );
}
