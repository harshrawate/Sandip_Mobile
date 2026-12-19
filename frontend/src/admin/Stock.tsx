import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { ProductSearch } from "../components/ProductSearch";
import { LoadMore } from "../components/LoadMore";
import { ButtonSpinner, InlineLoader, SkeletonRows } from "../components/Loader";
import { PAGE_SIZE } from "../lib/usePagedList";
import { formatINR } from "../lib/format";

export interface StockEntry {
  id: number;
  entry_date: string;
  item_name: string;
  product_id: number | null;
  quantity: number;
  unit_cost: string;
  supplier: string;
  note: string;
}

interface Report {
  from: string;
  to: string;
  total_items: number;
  total_value: string;
  entries: StockEntry[];
}

type Period = "day" | "week" | "month";
const PERIODS: { id: Period; label: string }[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
];

const MONEY = /^\d+(\.\d{1,2})?$/;
const input = "min-h-[44px] w-full rounded-lg border px-3 text-base";

/** Today's calendar date in India, as YYYY-MM-DD. */
export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function msg(e: unknown, fallback: string): string {
  return e instanceof ApiError ? e.message : fallback;
}

/** Exact line total in paise using integers, so no float drift. */
function lineTotal(qty: number, cost: string): string {
  const [w, f = ""] = cost.split(".");
  const paise = BigInt(w + f.padEnd(2, "0").slice(0, 2)) * BigInt(qty);
  const s = paise.toString().padStart(3, "0");
  return `${s.slice(0, -2)}.${s.slice(-2)}`;
}

interface Values {
  entry_date: string;
  item_name: string;
  product_id: number | null;
  quantity: number;
  unit_cost: string;
  supplier: string;
  note: string;
}

function StockForm({ initial, saving, error, onSubmit, onCancel }: {
  initial?: StockEntry;
  saving: boolean;
  error: string;
  onSubmit: (v: Partial<Values>) => void;
  onCancel: () => void;
}) {
  const [date, setDate] = useState(initial?.entry_date ?? todayIST());
  const [item, setItem] = useState(initial?.item_name ?? "");
  const [productId, setProductId] = useState(initial?.product_id ? String(initial.product_id) : "");
  const [productName, setProductName] = useState(initial?.product_id ? `Product #${initial.product_id}` : "");
  const [qty, setQty] = useState(initial ? String(initial.quantity) : "");
  const [cost, setCost] = useState(initial?.unit_cost ?? "");
  const [supplier, setSupplier] = useState(initial?.supplier ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [problem, setProblem] = useState("");
  const id = initial ? `e${initial.id}` : "new";

  function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!date) return setProblem("Pick a date.");
    if (!item.trim()) return setProblem("Item name is required.");
    const q = qty.trim();
    if (!/^\d+$/.test(q) || Number(q) < 1 || Number(q) > 1_000_000) {
      return setProblem("Quantity must be a whole number from 1 to 1,000,000.");
    }
    const c = cost.trim();
    if (!MONEY.test(c)) return setProblem("Unit cost must be an amount like 250 or 250.50.");
    setProblem("");
    const all: Values = {
      entry_date: date, item_name: item.trim(), product_id: productId ? Number(productId) : null,
      quantity: Number(q), unit_cost: c, supplier: supplier.trim(), note: note.trim(),
    };
    if (!initial) return onSubmit(all);
    const changed: Partial<Values> = {};
    for (const k of Object.keys(all) as (keyof Values)[]) {
      const before = k === "unit_cost" ? Number(initial.unit_cost) : initial[k];
      const after = k === "unit_cost" ? Number(all.unit_cost) : all[k];
      if (before !== after) (changed as Record<string, unknown>)[k] = all[k];
    }
    onSubmit(changed);
  }

  const shown = problem || error;
  return (
    <form onSubmit={submit} noValidate aria-label={initial ? "Edit stock entry" : "New stock entry"} className="mb-4 flex flex-col gap-3 rounded-xl border bg-white p-3">
      <div><label htmlFor={`${id}-date`} className="mb-1 block text-sm font-medium">Date received</label>
        <input id={`${id}-date`} type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} /></div>
      <div><label htmlFor={`${id}-item`} className="mb-1 block text-sm font-medium">Item name</label>
        <input id={`${id}-item`} className={input} maxLength={200} value={item} onChange={(e) => setItem(e.target.value)} /></div>
      <div><div className="mb-1 block text-sm font-medium">Linked product (optional)</div>
        {productId ? (
          <div className="flex items-center gap-2">
            <span data-testid="linked-product" className="min-w-0 flex-1 truncate rounded-lg border bg-gray-50 px-3 py-2">{productName}</span>
            <button type="button" className="min-h-[44px] rounded-lg border px-4" onClick={() => { setProductId(""); setProductName(""); }}>Clear</button>
          </div>
        ) : (
          <ProductSearch label="Linked product (optional)" placeholder="Search a product to link" onPick={(p) => { setProductId(String(p.id)); setProductName(p.name); }} />
        )}</div>
      <div><label htmlFor={`${id}-qty`} className="mb-1 block text-sm font-medium">Quantity</label>
        <input id={`${id}-qty`} inputMode="numeric" className={input} value={qty} onChange={(e) => setQty(e.target.value)} /></div>
      <div><label htmlFor={`${id}-cost`} className="mb-1 block text-sm font-medium">Unit cost (INR)</label>
        <input id={`${id}-cost`} inputMode="decimal" className={input} value={cost} onChange={(e) => setCost(e.target.value)} /></div>
      <div><label htmlFor={`${id}-supplier`} className="mb-1 block text-sm font-medium">Supplier</label>
        <input id={`${id}-supplier`} className={input} maxLength={200} value={supplier} onChange={(e) => setSupplier(e.target.value)} /></div>
      <div><label htmlFor={`${id}-note`} className="mb-1 block text-sm font-medium">Note</label>
        <textarea id={`${id}-note`} className={`${input} py-2`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      {shown && <p role="alert" className="text-sm text-red-600">{shown}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} aria-busy={saving} className="min-h-[48px] flex-1 rounded-lg bg-gray-900 px-4 text-base font-semibold text-white disabled:opacity-50">{saving && <ButtonSpinner />}{initial ? "Save entry" : "Add entry"}</button>
        <button type="button" onClick={onCancel} className="min-h-[48px] rounded-lg border px-4 text-base">Cancel</button>
      </div>
    </form>
  );
}

export function Stock() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [period, setPeriod] = useState<Period>("day");
  const [date, setDate] = useState(todayIST());
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [fetching, setFetching] = useState(true);
  const [entryTotal, setEntryTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const gen = useRef(0);
  // After an edit the refetch covers every row already on screen, so the list does not jump back to page 1.
  const keep = useRef(0);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const reportUrl = `/api/admin/stock/report?period=${period}&date=${date}`;

  useEffect(() => {
    let cancelled = false;
    gen.current++; // invalidates any in-flight load-more
    // Keep the previous report visible while refetching; drop any stale error.
    setFetching(true);
    setError("");
    setMoreError(false);
    setLoadingMore(false);
    const want = Math.max(PAGE_SIZE, keep.current);
    keep.current = 0;
    (async () => {
      let first = await api.getWithTotal<Report>(`${reportUrl}&limit=${Math.min(100, want)}&offset=0`);
      let entries = first.data.entries;
      while (want > 100 && entries.length < Math.min(want, first.total)) {
        const more = await api.getWithTotal<Report>(`${reportUrl}&limit=${Math.min(100, want - entries.length)}&offset=${entries.length}`);
        if (more.data.entries.length === 0) break;
        entries = [...entries, ...more.data.entries];
        first = { data: first.data, total: more.total };
      }
      return { data: { ...first.data, entries }, total: first.total };
    })()
      .then(({ data, total }) => { if (!cancelled) { setReport(data); setEntryTotal(total); setError(""); setFetching(false); } })
      .catch(() => { if (!cancelled) { setError("Could not load the stock report."); setFetching(false); } });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, date, reload]);

  function loadMore() {
    if (!report || loadingMore) return;
    const mine = gen.current;
    setLoadingMore(true);
    setMoreError(false);
    api.getWithTotal<Report>(`${reportUrl}&limit=${PAGE_SIZE}&offset=${report.entries.length}`)
      .then(({ data, total }) => {
        if (mine !== gen.current) return;
        setReport((r) => {
          if (!r) return r;
          const have = new Set(r.entries.map((e) => e.id));
          return { ...r, entries: [...r.entries, ...data.entries.filter((e) => !have.has(e.id))] };
        });
        setEntryTotal(total);
        setLoadingMore(false);
      })
      .catch(() => { if (mine === gen.current) { setMoreError(true); setLoadingMore(false); } });
  }

  async function create(v: Partial<Values>) {
    setBusy(true);
    setFormError("");
    try {
      await api.post("/api/admin/stock", v);
      setAdding(false);
      keep.current = report?.entries.length ?? 0;
      setReload((n) => n + 1);
    } catch (e) {
      setFormError(msg(e, "Could not save the entry."));
    }
    setBusy(false);
  }

  async function update(id: number, v: Partial<Values>) {
    if (Object.keys(v).length === 0) return setEditing(null);
    setBusy(true);
    setFormError("");
    try {
      await api.patch(`/api/admin/stock/${id}`, v);
      setEditing(null);
      keep.current = report?.entries.length ?? 0;
      setReload((n) => n + 1);
    } catch (e) {
      setFormError(msg(e, "Could not save the entry."));
    }
    setBusy(false);
  }

  async function remove(id: number) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api.del(`/api/admin/stock/${id}`);
      setDeleting(null);
      keep.current = report?.entries.length ?? 0;
      setReload((n) => n + 1);
    } catch (e) {
      setError(msg(e, "Could not delete the entry."));
      setDeleting(null);
    }
    setBusy(false);
  }

  return (
    <div className="p-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Stock</h1>
        {!adding && (
          <button onClick={() => { setAdding(true); setEditing(null); setFormError(""); }} className="min-h-[48px] rounded-lg bg-gray-900 px-5 text-base font-semibold text-white">Add stock entry</button>
        )}
      </div>
      {adding && <StockForm saving={busy} error={formError} onSubmit={create} onCancel={() => setAdding(false)} />}

      <div role="tablist" aria-label="Report period" className="mb-3 flex gap-2">
        {PERIODS.map((p) => (
          <button key={p.id} role="tab" aria-selected={period === p.id} onClick={() => setPeriod(p.id)}
            className={`min-h-[44px] flex-1 rounded-lg border px-3 text-base ${period === p.id ? "bg-gray-900 text-white" : ""}`}>{p.label}</button>
        ))}
      </div>
      <div className="mb-3">
        <label htmlFor="stock-date" className="mb-1 block text-sm font-medium">Date</label>
        <input id="stock-date" type="date" className={input} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>

      {error && <p role="alert" className="mb-2 text-red-600">{error}</p>}
      {!report && !error && (
        <div role="status" aria-label="Loading stock report" aria-busy="true">
          <div className="mb-4 grid grid-cols-2 gap-3" aria-hidden="true">
            {[0, 1].map((i) => (
              <div key={i} className="rounded-xl border bg-white p-3">
                <div className="skeleton h-3 w-1/2 rounded motion-safe:animate-shimmer" />
                <div className="skeleton mt-2 h-6 w-2/3 rounded motion-safe:animate-shimmer" />
              </div>
            ))}
          </div>
          <SkeletonRows count={3} />
        </div>
      )}
      {report && fetching && !error && <InlineLoader label="Updating report" />}
      {report && (
        <>
          <p className="mb-2 text-sm text-gray-600">{report.from === report.to ? report.from : `${report.from} to ${report.to}`}</p>
          <div className="mb-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl border bg-white p-3">
              <div className="text-xs text-gray-500">Total items</div>
              <div data-testid="total-items" className="text-xl font-semibold">{report.total_items}</div>
            </div>
            <div className="rounded-xl border bg-white p-3">
              <div className="text-xs text-gray-500">Total value</div>
              <div data-testid="total-value" className="text-xl font-semibold">{formatINR(report.total_value, 2)}</div>
            </div>
          </div>
          {report.entries.length === 0 && <p className="text-gray-600">No stock entries in this period.</p>}
          <ul className="divide-y rounded-xl border bg-white">
            {report.entries.map((e) => (
              <li key={e.id} className="p-3">
                {editing === e.id ? (
                  <StockForm initial={e} saving={busy} error={formError} onSubmit={(v) => update(e.id, v)} onCancel={() => setEditing(null)} />
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium">{e.item_name}</div>
                        <div className="text-sm text-gray-600">{e.entry_date}{e.supplier && ` · ${e.supplier}`}</div>
                        <div className="text-sm text-gray-600">{e.quantity} x {formatINR(e.unit_cost, 2)}</div>
                        {e.note && <div className="text-sm text-gray-500">{e.note}</div>}
                      </div>
                      <div className="text-right font-semibold">{formatINR(lineTotal(e.quantity, e.unit_cost), 2)}</div>
                    </div>
                    {isAdmin && (
                      <div className="mt-2 flex gap-2">
                        <button className="min-h-[44px] rounded-lg border px-4" aria-label={`Edit ${e.item_name}`} onClick={() => { setEditing(e.id); setAdding(false); setFormError(""); }}>Edit</button>
                        {deleting !== e.id && <button className="min-h-[44px] rounded-lg border px-4 text-red-700" aria-label={`Delete ${e.item_name}`} onClick={() => setDeleting(e.id)}>Delete</button>}
                      </div>
                    )}
                    {isAdmin && deleting === e.id && (
                      <div role="alertdialog" aria-label="Confirm delete" className="mt-2 rounded-lg border bg-yellow-50 p-3">
                        <p className="mb-2">Delete {e.item_name}? This cannot be undone.</p>
                        <div className="flex gap-2">
                          <button disabled={busy} aria-busy={busy} onClick={() => remove(e.id)} className="min-h-[44px] rounded-lg bg-red-700 px-4 text-white disabled:opacity-50">{busy && <ButtonSpinner />}{busy ? "Deleting..." : "Yes, delete"}</button>
                          <button className="min-h-[44px] rounded-lg border px-4" onClick={() => setDeleting(null)}>Cancel</button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
          {!fetching && !error && (
            <LoadMore shown={report.entries.length} total={entryTotal} loading={loadingMore} error={moreError} onClick={loadMore} />
          )}
        </>
      )}
    </div>
  );
}
