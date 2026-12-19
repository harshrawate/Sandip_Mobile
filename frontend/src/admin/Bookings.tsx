import { useState } from "react";
import { api } from "../api/client";
import { errorMessage } from "../lib/errors";
import { LoadMore } from "../components/LoadMore";
import { ButtonSpinner, InlineLoader, SkeletonRows } from "../components/Loader";
import { usePagedList } from "../lib/usePagedList";

type Status = "new" | "contacted" | "visited" | "closed";
export interface Booking {
  id: number;
  product_id: number | null;
  product_name?: string | null;
  name: string;
  phone: string;
  status: Status;
  note: string;
  created_at: string;
}

const STATUSES: Status[] = ["new", "contacted", "visited", "closed"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function BookingCard({ booking, productName }: { booking: Booking; productName?: string }) {
  const [status, setStatus] = useState<Status>(booking.status);
  const [note, setNote] = useState(booking.note);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      await api.patch(`/api/admin/bookings/${booking.id}`, { status, note });
      setMsg({ ok: true, text: "Saved." });
    } catch (e) {
      setMsg({ ok: false, text: errorMessage(e, "Could not save.") });
    }
    setSaving(false);
  }

  return (
    <li className="rounded-xl border bg-white p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-medium">{booking.name}</div>
          {productName && <div className="truncate text-sm text-gray-600">{productName}</div>}
          <div className="text-sm text-gray-500">{new Date(booking.created_at).toLocaleString("en-IN")}</div>
        </div>
        <a href={`tel:${booking.phone}`} className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border px-3 text-base">
          {booking.phone}
        </a>
      </div>
      <div className="mt-3 flex flex-col gap-3">
        <label className="text-sm font-medium">
          Status
          <select
            aria-label={`Status for ${booking.name}`}
            value={status}
            onChange={(e) => setStatus(e.target.value as Status)}
            className="mt-1 min-h-[44px] w-full rounded-lg border px-3 text-base font-normal"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>{cap(s)}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Note
          <textarea
            aria-label={`Note for ${booking.name}`}
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1 w-full rounded-lg border p-3 text-base font-normal"
          />
        </label>
        <div className="flex items-center gap-3">
          <button onClick={save} disabled={saving} aria-busy={saving} className="min-h-[44px] rounded-lg bg-gray-900 px-5 text-base font-semibold text-white disabled:opacity-50">
            {saving && <ButtonSpinner />}
            {saving ? "Saving..." : "Save"}
          </button>
          {msg && (
            <span role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-green-700" : "text-red-600"}>
              {msg.text}
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

export function Bookings() {
  const [filter, setFilter] = useState<Status | "all">("all");
  const { items: bookings, total, loading, loadingMore, error: failed, moreError, loadMore } =
    usePagedList<Booking>(`/api/admin/bookings${filter === "all" ? "" : `?status=${filter}`}`, {
      resetKey: filter,
    });
  const error = failed ? "Could not load bookings." : "";

  return (
    <div className="p-4">
      <h1 className="mb-3 text-xl font-semibold">Bookings</h1>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {(["all", ...STATUSES] as const).map((s) => (
          <button
            key={s}
            aria-pressed={filter === s}
            onClick={() => setFilter(s)}
            className={`min-h-[44px] rounded-full border px-4 text-base ${filter === s ? "bg-gray-900 text-white" : "bg-white"}`}
          >
            {cap(s)}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-red-600">{error}</p>}
      {bookings === null && !error && <SkeletonRows count={3} />}
      {bookings !== null && loading && !error && <InlineLoader label="Updating list" />}
      {bookings && bookings.length === 0 && <p className="text-gray-600">No bookings.</p>}
      <ul className="flex flex-col gap-3">
        {bookings?.map((b) => (
          <BookingCard key={b.id} booking={b} productName={b.product_name ?? undefined} />
        ))}
      </ul>
      {bookings !== null && !error && !loading && (
        <LoadMore shown={bookings.length} total={total} loading={loadingMore} error={moreError} onClick={loadMore} />
      )}
    </div>
  );
}
