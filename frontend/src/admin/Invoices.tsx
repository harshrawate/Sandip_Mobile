import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { InlineLoader, SkeletonRows } from "../components/Loader";
import { formatINR } from "../lib/format";
import { fromPaise, toPaise } from "../lib/invoiceMath";
import { showDate, type InvoiceSummary } from "./invoiceTypes";

type Filter = "" | "active" | "cancelled";
const CHIPS: { id: Filter; label: string }[] = [
  { id: "", label: "All" },
  { id: "active", label: "Active" },
  { id: "cancelled", label: "Cancelled" },
];

export function balanceDue(total: string, paid: string): string {
  const d = (toPaise(total) ?? 0n) - (toPaise(paid) ?? 0n);
  return fromPaise(d > 0n ? d : 0n);
}

export function StatusBadge({ status }: { status: "active" | "cancelled" }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${status === "cancelled" ? "bg-red-100 text-red-800" : "bg-green-100 text-green-800"}`}>
      {status === "cancelled" ? "Cancelled" : "Active"}
    </span>
  );
}

export function Invoices() {
  const [list, setList] = useState<InvoiceSummary[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<Filter>("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const badRange = !!from && !!to && from > to;

  useEffect(() => {
    if (badRange) { setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (status) p.set("status", status);
      if (q.trim()) p.set("q", q.trim());
      if (from) p.set("date_from", from);
      if (to) p.set("date_to", to);
      const qs = p.toString();
      api.get<InvoiceSummary[]>(`/api/admin/invoices${qs ? `?${qs}` : ""}`)
        .then((l) => { if (!cancelled) { setList(l); setError(""); setLoading(false); } })
        .catch(() => { if (!cancelled) { setList(null); setError("Could not load invoices."); setLoading(false); } });
    }, q ? 250 : 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [status, q, from, to, badRange]);

  return (
    <div className="p-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Invoices</h1>
        <Link to="/admin/invoices/new" className="inline-flex min-h-[48px] items-center rounded-lg bg-gray-900 px-5 text-base font-semibold text-white">New invoice</Link>
      </div>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Status filter">
        {CHIPS.map((c) => (
          <button key={c.label} aria-pressed={status === c.id} onClick={() => setStatus(c.id)}
            className={`min-h-[44px] rounded-full border px-4 ${status === c.id ? "bg-gray-900 text-white" : ""}`}>{c.label}</button>
        ))}
      </div>
      <div className="mb-3 grid gap-2 sm:grid-cols-3">
        <input aria-label="Search invoices" type="search" placeholder="Search number or customer" className="min-h-[44px] w-full rounded-lg border px-3 text-base" value={q} onChange={(e) => setQ(e.target.value)} />
        <input aria-label="From date" type="date" className="min-h-[44px] w-full rounded-lg border px-3 text-base" value={from} onChange={(e) => setFrom(e.target.value)} />
        <input aria-label="To date" type="date" className="min-h-[44px] w-full rounded-lg border px-3 text-base" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      {badRange && <p role="alert" className="text-red-600">The From date must be on or before the To date.</p>}
      {error && <p role="alert" className="text-red-600">{error}</p>}
      {list === null && !error && <SkeletonRows count={4} />}
      {list !== null && loading && !error && <InlineLoader label="Updating list" />}
      {list?.length === 0 && <p className="text-gray-600">No invoices found.</p>}
      <ul className="divide-y rounded-xl border bg-white">
        {list?.map((i) => (
          <li key={i.id}>
            <Link to={`/admin/invoices/${i.id}`} className="block min-h-[44px] p-3" aria-label={`Open ${i.number}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold">{i.number}</div>
                  <div className="truncate">{i.customer_name}</div>
                  <div className="text-sm text-gray-500">{showDate(i.date)}</div>
                </div>
                <div className="text-right">
                  <StatusBadge status={i.status} />
                  <div className="mt-1 text-lg font-semibold">{formatINR(i.total, 2)}</div>
                </div>
              </div>
              <div className="mt-1 flex justify-between text-sm text-gray-600">
                <span>Paid {formatINR(i.amount_paid, 2)}</span>
                <span>Balance due {formatINR(balanceDue(i.total, i.amount_paid), 2)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
