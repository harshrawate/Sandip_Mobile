import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { ButtonSpinner, InlineLoader, SkeletonRows } from "../components/Loader";
import { formatINR } from "../lib/format";
import { CustomerForm, type Customer, type CustomerValues } from "./CustomerForm";

const MONEY = /^\d+(\.\d{1,2})?$/;

/** Dues arrive as a Decimal string; display only, with paise. */
function money(v: string): string {
  return formatINR(v, 2);
}

function msg(e: unknown, fallback: string): string {
  return e instanceof ApiError ? e.message : fallback;
}

function PaymentSheet({ c, onDone, onCancel }: { c: Customer; onDone: (c: Customer) => void; onCancel: () => void }) {
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const a = amount.trim();
    if (!MONEY.test(a) || Number(a) <= 0) return setError("Enter an amount greater than 0, like 500 or 500.50.");
    if (Number(a) > Number(c.dues)) return setError(`Amount cannot be more than the dues (${money(c.dues)}).`);
    setError("");
    setBusy(true);
    try {
      onDone(await api.post<Customer>(`/api/admin/customers/${c.id}/payment`, { amount: a }));
    } catch (e) {
      setError(msg(e, "Could not save the payment."));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label={`Payment from ${c.name}`} className="mt-2 flex flex-col gap-2 rounded-lg border bg-gray-50 p-3">
      <label htmlFor={`pay-${c.id}`} className="text-sm font-medium">Amount received (INR)</label>
      <input id={`pay-${c.id}`} inputMode="decimal" className="min-h-[44px] w-full rounded-lg border px-3 text-base" value={amount} onChange={(e) => setAmount(e.target.value)} />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} aria-busy={busy} className="min-h-[44px] flex-1 rounded-lg bg-gray-900 px-4 text-white disabled:opacity-50">{busy && <ButtonSpinner />}Save payment</button>
        <button type="button" className="min-h-[44px] rounded-lg border px-4" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function CustomerCard({ c, isAdmin, onChange, onRemove, onError }: {
  c: Customer;
  isAdmin: boolean;
  onChange: (c: Customer) => void;
  onRemove: (id: number) => void;
  onError: (m: string) => void;
}) {
  const [mode, setMode] = useState<"" | "edit" | "pay" | "delete">("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState("");

  async function save(v: Partial<CustomerValues>) {
    if (Object.keys(v).length === 0) return setMode("");
    setSaving(true);
    setFormError("");
    try {
      onChange(await api.patch<Customer>(`/api/admin/customers/${c.id}`, v));
      setMode("");
    } catch (e) {
      setFormError(msg(e, "Could not save the customer."));
    }
    setSaving(false);
  }

  async function remove() {
    if (deleting) return;
    setDeleting(true);
    onError("");
    try {
      await api.del(`/api/admin/customers/${c.id}`);
      onRemove(c.id);
    } catch (e) {
      onError(msg(e, "Could not delete the customer."));
      setMode("");
      setDeleting(false);
    }
  }

  return (
    <li className="p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-medium">{c.name}</div>
          <a href={`tel:+91${c.phone}`} className="inline-flex min-h-[44px] items-center text-blue-700 underline" aria-label={`Call ${c.name}`}>{c.phone}</a>
          {c.address && <div className="text-sm text-gray-600">{c.address}</div>}
          {c.note && <div className="text-sm text-gray-500">{c.note}</div>}
        </div>
        <div className="text-right">
          <div className="text-xs text-gray-500">Dues</div>
          <div data-testid={`dues-${c.id}`} className={`text-lg font-semibold ${Number(c.dues) > 0 ? "text-red-700" : "text-green-700"}`}>{money(c.dues)}</div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {Number(c.dues) > 0 && (
          <button className="min-h-[44px] rounded-lg bg-gray-900 px-4 text-white" onClick={() => setMode(mode === "pay" ? "" : "pay")} aria-label={`Received payment from ${c.name}`}>Received payment</button>
        )}
        <button className="min-h-[44px] rounded-lg border px-4" onClick={() => setMode(mode === "edit" ? "" : "edit")} aria-label={`Edit ${c.name}`}>Edit</button>
        {isAdmin && mode !== "delete" && (
          <button className="min-h-[44px] rounded-lg border px-4 text-red-700" onClick={() => setMode("delete")} aria-label={`Delete ${c.name}`}>Delete</button>
        )}
      </div>
      {mode === "pay" && <PaymentSheet c={c} onCancel={() => setMode("")} onDone={(n) => { onChange(n); setMode(""); }} />}
      {mode === "edit" && <div className="mt-2"><CustomerForm initial={c} saving={saving} error={formError} onSubmit={save} onCancel={() => setMode("")} /></div>}
      {mode === "delete" && (
        <div role="alertdialog" aria-label="Confirm delete" className="mt-2 rounded-lg border bg-yellow-50 p-3">
          <p className="mb-2">Delete {c.name}?{Number(c.dues) > 0 && ` They still owe ${money(c.dues)}.`} This cannot be undone.</p>
          <div className="flex gap-2">
            <button disabled={deleting} aria-busy={deleting} className="min-h-[44px] rounded-lg bg-red-700 px-4 text-white disabled:opacity-50" onClick={remove}>{deleting && <ButtonSpinner />}Yes, delete</button>
            <button className="min-h-[44px] rounded-lg border px-4" onClick={() => setMode("")}>Cancel</button>
          </div>
        </div>
      )}
    </li>
  );
}

export function Customers() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [list, setList] = useState<Customer[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [highestFirst, setHighestFirst] = useState(false);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(() => {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      params.set("sort", highestFirst ? "dues_desc" : "name");
      api.get<Customer[]>(`/api/admin/customers?${params}`)
        .then((l) => { if (!cancelled) { setList(l); setError(""); setLoading(false); } })
        .catch(() => { if (!cancelled) { setError("Could not load customers."); setLoading(false); } });
    }, q ? 250 : 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q, highestFirst]);

  async function create(v: Partial<CustomerValues>) {
    setSaving(true);
    setFormError("");
    try {
      const c = await api.post<Customer>("/api/admin/customers", v);
      setList((l) => [c, ...(l ?? [])]);
      setAdding(false);
    } catch (e) {
      setFormError(msg(e, "Could not create the customer."));
    }
    setSaving(false);
  }

  return (
    <div className="p-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Customers</h1>
        {!adding && (
          <button onClick={() => setAdding(true)} className="min-h-[48px] rounded-lg bg-gray-900 px-5 text-base font-semibold text-white">Add customer</button>
        )}
      </div>
      {adding && <CustomerForm saving={saving} error={formError} onSubmit={create} onCancel={() => setAdding(false)} />}
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <input aria-label="Search customers" type="search" placeholder="Search name or phone" className="min-h-[44px] w-full rounded-lg border px-3 text-base" value={q} onChange={(e) => setQ(e.target.value)} />
        <button role="switch" aria-checked={highestFirst} onClick={() => setHighestFirst((v) => !v)} className={`min-h-[44px] shrink-0 rounded-lg border px-4 ${highestFirst ? "bg-gray-900 text-white" : ""}`}>
          Highest dues first
        </button>
      </div>
      {error && <p role="alert" className="text-red-600">{error}</p>}
      {list === null && !error && <SkeletonRows count={4} />}
      {list !== null && loading && !error && <InlineLoader label="Updating list" />}
      {list?.length === 0 && <p className="text-gray-600">No customers found.</p>}
      <ul className="divide-y rounded-xl border bg-white">
        {list?.map((c) => (
          <CustomerCard
            key={c.id}
            c={c}
            isAdmin={isAdmin}
            onError={setError}
            onChange={(n) => setList((l) => (l ?? []).map((x) => (x.id === n.id ? n : x)))}
            onRemove={(id) => setList((l) => (l ?? []).filter((x) => x.id !== id))}
          />
        ))}
      </ul>
    </div>
  );
}
