import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { ButtonSpinner, InlineLoader } from "../components/Loader";
import { formatINR, normalizePhone } from "../lib/format";
import { computeTotals, fromPaise, toPaise } from "../lib/invoiceMath";
import type { Customer } from "./CustomerForm";

interface ProductLite { id: number; name: string; price: string }
interface Row { key: number; description: string; quantity: string; unit_price: string; gst: string; custom: string; fromProduct?: boolean }

const GST = ["0", "5", "12", "18", "28"];
const RATE = /^\d+(\.\d{1,2})?$/;
const input = "min-h-[44px] w-full rounded-lg border px-3 text-base";
const money = (p: bigint) => formatINR(fromPaise(p), 2);

/** Today's date in India as YYYY-MM-DD (no UTC Date parsing involved). */
function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

const MAX_QTY = 100000;
const MAX_PAISE = 999999999999n; // 9,999,999,999.99, the largest amount the backend stores
const qtyOk = (v: string) => /^\d+$/.test(v) && v.length <= 6 && Number(v) > 0 && Number(v) <= MAX_QTY;
const isBlank = (r: Row) => !r.description.trim() && !r.unit_price.trim();
const rateOf = (r: Row) => (r.gst === "custom" ? r.custom.trim() : r.gst);
const newRow = (key: number): Row => ({ key, description: "", quantity: "1", unit_price: "", gst: "0", custom: "" });

function rateHundredths(s: string): bigint | null {
  if (!RATE.test(s) || Number(s) > 100) return null;
  return toPaise(s); // same shape: value * 100
}

function CustomerPicker({ value, onChange }: { value: Customer | null; onChange: (c: Customer | null) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!q.trim()) { setResults([]); setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(() => {
      api.get<Customer[]>(`/api/admin/customers?q=${encodeURIComponent(q.trim())}&limit=8`)
        .then((l) => { if (!cancelled) { setResults(l.slice(0, 8)); setLoading(false); } })
        .catch(() => { if (!cancelled) { setResults([]); setLoading(false); } });
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);

  async function create() {
    const p = normalizePhone(phone);
    if (!name.trim()) return setErr("Name is required.");
    if (!p) return setErr("Enter a valid 10-digit mobile number.");
    setErr("");
    setSaving(true);
    try {
      onChange(await api.post<Customer>("/api/admin/customers", { name: name.trim(), phone: p }));
      setAdding(false);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not create the customer.");
    }
    setSaving(false);
  }

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border bg-gray-50 p-3">
        <div><div className="font-medium">{value.name}</div><div className="text-sm text-gray-600">{value.phone}</div></div>
        <button type="button" className="min-h-[44px] rounded-lg border px-4" onClick={() => onChange(null)}>Change</button>
      </div>
    );
  }
  return (
    <div>
      <input aria-label="Search customers" type="search" placeholder="Search name or phone" className={input} value={q} onChange={(e) => setQ(e.target.value)} />
      {loading && <InlineLoader label="Searching" />}
      {results.length > 0 && (
        <ul className="mt-1 divide-y rounded-lg border bg-white">
          {results.map((c) => (
            <li key={c.id}>
              <button type="button" className="min-h-[44px] w-full px-3 text-left" onClick={() => onChange(c)}>{c.name} - {c.phone}</button>
            </li>
          ))}
        </ul>
      )}
      {!adding && <button type="button" className="mt-2 min-h-[44px] rounded-lg border px-4" onClick={() => setAdding(true)}>Add new customer</button>}
      {adding && (
        <div className="mt-2 flex flex-col gap-2 rounded-lg border bg-gray-50 p-3">
          <input aria-label="New customer name" placeholder="Name" className={input} value={name} onChange={(e) => setName(e.target.value)} />
          <input aria-label="New customer phone" type="tel" inputMode="tel" placeholder="Mobile number" className={input} value={phone} onChange={(e) => setPhone(e.target.value)} />
          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={saving} aria-busy={saving} onClick={create} className="min-h-[44px] flex-1 rounded-lg bg-gray-900 px-4 text-white disabled:opacity-50">{saving && <ButtonSpinner />}Save customer</button>
            <button type="button" className="min-h-[44px] rounded-lg border px-4" onClick={() => setAdding(false)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function InvoiceForm() {
  const navigate = useNavigate();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [date, setDate] = useState(todayIST);
  const [rows, setRows] = useState<Row[]>([newRow(1)]);
  const [discount, setDiscount] = useState("");
  const [paid, setPaid] = useState("");
  const [addDues, setAddDues] = useState(false);
  const [products, setProducts] = useState<ProductLite[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const nextKey = useRef(2);

  useEffect(() => {
    let cancelled = false;
    api.get<ProductLite[]>("/api/admin/products?limit=100")
      .then((l) => { if (!cancelled && Array.isArray(l)) setProducts(l); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const used = rows.filter((r) => !isBlank(r));
  const valid = used.filter((r) => toPaise(r.unit_price) !== null && qtyOk(r.quantity) && rateHundredths(rateOf(r)) !== null);
  const t = computeTotals(
    valid.map((r) => ({ quantity: Number(r.quantity), unitPaise: toPaise(r.unit_price)!, rateHundredths: rateHundredths(rateOf(r))! })),
    0n,
  );
  const disc = toPaise(discount.trim() || "0") ?? 0n;
  const rawTotal = t.subtotal + t.tax - disc;
  const overDiscount = rawTotal < 0n;
  const total = overDiscount ? 0n : rawTotal;
  const paidP = toPaise(paid.trim() || "0") ?? 0n;
  const balance = total > paidP ? total - paidP : 0n;

  const setRow = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function validate(): string {
    if (!customer) return "Choose a customer.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Choose a date.";
    if (used.length === 0) return "Add at least one item.";
    if (used.length > 100) return "An invoice can have at most 100 items.";
    for (const [i, r] of rows.filter((x) => !isBlank(x)).entries()) {
      const n = i + 1;
      if (!r.description.trim()) return `Item ${n}: enter a description.`;
      if (!qtyOk(r.quantity)) return `Item ${n}: quantity must be a whole number from 1 to ${MAX_QTY}.`;
      const price = toPaise(r.unit_price);
      if (price === null) return `Item ${n}: price must be an amount like 500 or 500.50.`;
      if (price > MAX_PAISE) return `Item ${n}: price is too large.`;
      if (rateHundredths(rateOf(r)) === null) return `Item ${n}: GST % must be between 0 and 100 with at most 2 decimals.`;
    }
    if (t.subtotal + t.tax > MAX_PAISE) return "The invoice amount is too large.";
    if (discount.trim() && toPaise(discount) === null) return "Discount must be an amount like 50 or 50.50.";
    if (paid.trim() && toPaise(paid) === null) return "Amount paid must be an amount like 500 or 500.50.";
    if (disc > t.subtotal + t.tax) return "Discount cannot be more than the subtotal plus GST.";
    if (paidP > total) return "Amount paid cannot be more than the total.";
    return "";
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (submitting.current) return;
    const problem = validate();
    setError(problem);
    if (problem) return;
    submitting.current = true;
    setBusy(true);
    try {
      const inv = await api.post<{ id: number }>("/api/admin/invoices", {
        customer_id: customer!.id,
        date,
        items: used.map((r) => ({ description: r.description.trim(), quantity: Number(r.quantity), unit_price: r.unit_price.trim(), tax_rate: rateOf(r) })),
        discount: discount.trim() || "0",
        amount_paid: paid.trim() || "0",
        add_remainder_to_dues: addDues,
      });
      navigate(`/admin/invoices/${inv.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not create the invoice.");
      submitting.current = false;
      setBusy(false);
    }
  }

  const line = (label: string, id: string, value: bigint, sign = "") => (
    <div className="flex justify-between"><span>{label}</span><span data-testid={id}>{sign}{money(value)}</span></div>
  );

  return (
    <form onSubmit={submit} noValidate aria-label="New invoice" className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">New invoice</h1>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Customer</h2>
        <CustomerPicker value={customer} onChange={setCustomer} />
      </section>

      <div>
        <label htmlFor="inv-date" className="mb-1 block text-sm font-medium">Date</label>
        <input id="inv-date" type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} />
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Items</h2>
        {rows.map((r, idx) => {
          const n = idx + 1;
          return (
            <div key={r.key} className="flex flex-col gap-2 rounded-xl border bg-white p-3">
              {products.length > 0 && (
                <select aria-label={`Pick product ${n}`} className={input} value="" onChange={(e) => {
                  const p = products.find((x) => String(x.id) === e.target.value);
                  if (p) setRow(r.key, { description: p.name, unit_price: p.price.replace(/\.00$/, ""), fromProduct: true });
                }}>
                  <option value="">Pick a product (optional)</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              )}
              <input aria-label={`Description ${n}`} placeholder="Description" maxLength={200} className={input} value={r.description} onChange={(e) => setRow(r.key, { description: e.target.value })} />
              <div className="grid grid-cols-3 gap-2">
                <input aria-label={`Quantity ${n}`} inputMode="numeric" placeholder="Qty" className={input} value={r.quantity} onChange={(e) => setRow(r.key, { quantity: e.target.value })} />
                <input aria-label={`Price (excl. GST) ${n}`} inputMode="decimal" placeholder="Price (excl. GST)" className={input} value={r.unit_price} onChange={(e) => setRow(r.key, { unit_price: e.target.value, fromProduct: false })} />
                <select aria-label={`GST % ${n}`} className={input} value={r.gst} onChange={(e) => setRow(r.key, { gst: e.target.value })}>
                  {GST.map((g) => <option key={g} value={g}>{g === "0" ? "No GST" : `${g}%`}</option>)}
                  <option value="custom">Custom</option>
                </select>
              </div>
              {r.gst === "custom" && (
                <input aria-label={`Custom GST % ${n}`} inputMode="decimal" placeholder="GST % (0-100)" className={input} value={r.custom} onChange={(e) => setRow(r.key, { custom: e.target.value })} />
              )}
              {r.fromProduct && Number(rateOf(r)) > 0 && (
                <p className="text-sm text-amber-700">Catalog price may already include GST. Check the price before adding GST on top.</p>
              )}
              {rows.length > 1 && (
                <button type="button" className="min-h-[44px] self-end rounded-lg border px-4 text-red-700" aria-label={`Remove item ${n}`} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>Remove</button>
              )}
            </div>
          );
        })}
        <button type="button" disabled={rows.length >= 100} className="min-h-[44px] rounded-lg border px-4" onClick={() => setRows((rs) => [...rs, newRow(nextKey.current++)])}>Add item</button>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="inv-discount" className="mb-1 block text-sm font-medium">Discount</label>
          <input id="inv-discount" inputMode="decimal" placeholder="0" className={input} value={discount} onChange={(e) => setDiscount(e.target.value)} />
        </div>
        <div>
          <label htmlFor="inv-paid" className="mb-1 block text-sm font-medium">Amount paid</label>
          <input id="inv-paid" inputMode="decimal" placeholder="0" className={input} value={paid} onChange={(e) => setPaid(e.target.value)} />
        </div>
      </div>

      <section aria-label="Totals" className="flex flex-col gap-1 rounded-xl border bg-gray-50 p-3">
        {line("Subtotal", "t-subtotal", t.subtotal)}
        {line("GST", "t-gst", t.tax)}
        {line("Discount (after tax)", "t-discount", disc, "-")}
        <div className="flex justify-between text-lg font-semibold"><span>Total</span><span data-testid="t-total">{money(total)}</span></div>
        {line("Paid", "t-paid", paidP)}
        <div className="flex justify-between font-medium"><span>Balance due</span><span data-testid="t-balance">{money(balance)}</span></div>
      </section>

      {overDiscount && <p role="status" className="text-sm text-red-600">Discount is more than the subtotal plus GST.</p>}

      <label className="flex min-h-[44px] items-center gap-3">
        <input type="checkbox" className="h-5 w-5" checked={addDues} onChange={(e) => setAddDues(e.target.checked)} />
        <span>Add unpaid balance to customer&apos;s dues</span>
      </label>
      {balance > 0n && (
        <p className="text-sm text-gray-600">
          {addDues ? `${money(balance)} will be added to the customer's dues.` : `${money(balance)} will be added to the customer's dues only if you tick the box above.`}
        </p>
      )}

      {error && <p role="alert" className="text-red-600">{error}</p>}
      <button type="submit" disabled={busy} aria-busy={busy} className="min-h-[48px] rounded-lg bg-gray-900 text-base font-semibold text-white disabled:opacity-50">
        {busy && <ButtonSpinner />}
        {busy ? "Creating..." : "Create invoice"}
      </button>
    </form>
  );
}
