import { useState, type FormEvent } from "react";
import { ButtonSpinner } from "../components/Loader";
import { normalizePhone } from "../lib/format";

export interface Customer {
  id: number;
  name: string;
  phone: string;
  address: string;
  dues: string;
  note: string;
  created_at: string;
}

export interface CustomerValues {
  name: string;
  phone: string;
  address: string;
  dues: string;
  note: string;
}

const input = "min-h-[44px] w-full rounded-lg border px-3 text-base";
const MONEY = /^\d+(\.\d{1,2})?$/;

export function CustomerForm({
  initial,
  saving,
  error,
  onSubmit,
  onCancel,
}: {
  initial?: Customer;
  saving?: boolean;
  error?: string;
  onSubmit: (v: Partial<CustomerValues>) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [dues, setDues] = useState(initial?.dues ?? "0");
  const [note, setNote] = useState(initial?.note ?? "");
  const [problem, setProblem] = useState("");

  function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!name.trim()) return setProblem("Name is required.");
    const p = normalizePhone(phone);
    if (!p) return setProblem("Enter a valid 10-digit mobile number.");
    const d = dues.trim() === "" ? "0" : dues.trim();
    if (!MONEY.test(d)) return setProblem("Dues must be an amount like 1500 or 1500.50.");
    setProblem("");
    const all: CustomerValues = { name: name.trim(), phone: p, address: address.trim(), dues: d, note: note.trim() };
    if (!initial) return onSubmit(all);
    // Edit: send only changed fields so a stale card cannot overwrite dues changed elsewhere.
    const changed: Partial<CustomerValues> = {};
    for (const k of Object.keys(all) as (keyof CustomerValues)[]) {
      if (all[k] !== initial[k]) changed[k] = all[k];
    }
    onSubmit(changed);
  }

  return (
    <form onSubmit={submit} noValidate className="mb-4 flex flex-col gap-3 rounded-xl border bg-white p-3">
      <div>
        <label htmlFor="cf-name" className="mb-1 block text-sm font-medium">Name</label>
        <input id="cf-name" className={input} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label htmlFor="cf-phone" className="mb-1 block text-sm font-medium">Phone</label>
        <input id="cf-phone" type="tel" inputMode="tel" className={input} value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <div>
        <label htmlFor="cf-address" className="mb-1 block text-sm font-medium">Address</label>
        <input id="cf-address" className={input} value={address} onChange={(e) => setAddress(e.target.value)} />
      </div>
      <div>
        <label htmlFor="cf-dues" className="mb-1 block text-sm font-medium">Dues amount (INR)</label>
        <input id="cf-dues" inputMode="decimal" className={input} value={dues} onChange={(e) => setDues(e.target.value)} />
      </div>
      <div>
        <label htmlFor="cf-note" className="mb-1 block text-sm font-medium">Note</label>
        <input id="cf-note" className={input} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {(problem || error) && <p role="alert" className="text-red-600">{problem || error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} aria-busy={saving} className="min-h-[48px] flex-1 rounded-lg bg-gray-900 text-base font-semibold text-white disabled:opacity-50">
          {saving && <ButtonSpinner />}
          {saving ? "Saving..." : initial ? "Save customer" : "Create customer"}
        </button>
        <button type="button" className="min-h-[48px] rounded-lg border px-4" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
