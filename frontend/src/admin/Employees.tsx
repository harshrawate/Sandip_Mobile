import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import { useAuth, type User } from "../auth/AuthContext";
import { ButtonSpinner, SkeletonRows } from "../components/Loader";

function friendly(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 409) return "That email is already used by another account.";
    if (e.status === 400 && /last/i.test(e.message)) return "You cannot deactivate the last active admin.";
    return e.message;
  }
  return "Something went wrong. Try again.";
}

const input = "min-h-[44px] w-full rounded-lg border px-3 text-base";

function EmployeeRow({ emp, onChange, onError }: { emp: User; onChange: (u: User) => void; onError: (m: string) => void }) {
  const { user } = useAuth();
  const isSelf = user?.id === emp.id;
  const [resetOk, setResetOk] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(emp.name);
  const [email, setEmail] = useState(emp.email);
  const [confirming, setConfirming] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [pw, setPw] = useState("");
  const [pwError, setPwError] = useState("");
  const [busy, setBusy] = useState<"" | "edit" | "toggle" | "reset">("");

  async function patch(body: Record<string, unknown>, what: "edit" | "toggle") {
    if (busy) return false;
    onError("");
    setBusy(what);
    try {
      onChange(await api.patch<User>(`/api/employees/${emp.id}`, body));
      return true;
    } catch (e) {
      onError(friendly(e));
      return false;
    } finally {
      setBusy("");
    }
  }

  async function saveEdit(ev: FormEvent) {
    ev.preventDefault();
    if (await patch({ name, email }, "edit")) setEditing(false);
  }

  async function toggleActive() {
    await patch({ is_active: !emp.is_active }, "toggle");
    setConfirming(false);
  }

  async function reset(ev: FormEvent) {
    ev.preventDefault();
    if (busy) return;
    if (pw.length < 8) return setPwError("Password must be at least 8 characters.");
    setPwError("");
    setResetOk(false);
    setBusy("reset");
    try {
      await api.post(`/api/employees/${emp.id}/reset-password`, { password: pw });
      setResetting(false);
      setResetOk(true);
      onError("");
    } catch (e) {
      setPwError(friendly(e));
    }
    setBusy("");
    setPw("");
  }

  return (
    <li className="p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-medium">{emp.name}</div>
          <div className="truncate text-sm text-gray-600">{emp.email}</div>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs ${emp.is_active ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-700"}`}>
          {emp.is_active ? "Active" : "Inactive"}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button className="min-h-[44px] rounded-lg border px-4" onClick={() => setEditing((v) => !v)} aria-label={`Edit ${emp.name}`}>Edit</button>
        <button className="min-h-[44px] rounded-lg border px-4" onClick={() => setResetting((v) => !v)} aria-label={`Reset password for ${emp.name}`}>Reset password</button>
        {isSelf && emp.is_active && <p className="self-center text-sm text-gray-600">You can't deactivate yourself.</p>}
        {!confirming && !(isSelf && emp.is_active) && (
          <button className="min-h-[44px] rounded-lg border px-4" onClick={() => setConfirming(true)} aria-label={`${emp.is_active ? "Deactivate" : "Activate"} ${emp.name}`}>
            {emp.is_active ? "Deactivate" : "Activate"}
          </button>
        )}
      </div>
      {resetOk && <p role="status" className="mt-2 text-green-700">Password updated.</p>}
      {confirming && (
        <div role="alertdialog" aria-label="Confirm" className="mt-2 rounded-lg border bg-yellow-50 p-3">
          <p className="mb-2">{emp.is_active ? `Deactivate ${emp.name}? They will not be able to log in.` : `Activate ${emp.name}?`}</p>
          <div className="flex gap-2">
            <button disabled={busy !== ""} aria-busy={busy === "toggle"} className="min-h-[44px] rounded-lg bg-gray-900 px-4 text-white disabled:opacity-60" onClick={toggleActive}>{busy === "toggle" && <ButtonSpinner />}Yes, confirm</button>
            <button className="min-h-[44px] rounded-lg border px-4" onClick={() => setConfirming(false)}>Cancel</button>
          </div>
        </div>
      )}
      {editing && (
        <form onSubmit={saveEdit} className="mt-2 flex flex-col gap-2">
          <input aria-label="Name" className={input} value={name} onChange={(e) => setName(e.target.value)} />
          <input aria-label="Email" type="email" className={input} value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" disabled={busy !== ""} aria-busy={busy === "edit"} className="min-h-[44px] rounded-lg bg-gray-900 px-4 text-white disabled:opacity-60">{busy === "edit" && <ButtonSpinner />}Save changes</button>
        </form>
      )}
      {resetting && (
        <form onSubmit={reset} className="mt-2 flex flex-col gap-2">
          <input aria-label="New password" type="password" autoComplete="new-password" className={input} value={pw} onChange={(e) => setPw(e.target.value)} />
          {pwError && <p role="alert" className="text-sm text-red-600">{pwError}</p>}
          <button type="submit" disabled={busy !== ""} aria-busy={busy === "reset"} className="min-h-[44px] rounded-lg bg-gray-900 px-4 text-white disabled:opacity-60">{busy === "reset" && <ButtonSpinner />}Set new password</button>
        </form>
      )}
    </li>
  );
}

export function Employees() {
  const [list, setList] = useState<User[] | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<User[]>("/api/employees").then(setList).catch(() => setError("Could not load employees."));
  }, []);

  async function create(ev: FormEvent) {
    ev.preventDefault();
    if (!name.trim() || !email.trim()) return setFormError("Name and email are required.");
    if (password.length < 8) return setFormError("Password must be at least 8 characters.");
    setFormError("");
    setSaving(true);
    try {
      const u = await api.post<User>("/api/employees", { name: name.trim(), email: email.trim(), password });
      setList((l) => [...(l ?? []), u]);
      setName("");
      setEmail("");
      setPassword("");
      setAdding(false);
    } catch (e) {
      setFormError(friendly(e));
    }
    setSaving(false);
  }

  return (
    <div className="p-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Employees</h1>
        {!adding && (
          <button onClick={() => setAdding(true)} className="min-h-[48px] rounded-lg bg-gray-900 px-5 text-base font-semibold text-white">
            Add employee
          </button>
        )}
      </div>
      {adding && (
        <form onSubmit={create} noValidate className="mb-4 flex flex-col gap-3 rounded-xl border bg-white p-3">
          <div>
            <label htmlFor="emp-name" className="mb-1 block text-sm font-medium">Name</label>
            <input id="emp-name" className={input} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="emp-email" className="mb-1 block text-sm font-medium">Email</label>
            <input id="emp-email" type="email" className={input} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label htmlFor="emp-pw" className="mb-1 block text-sm font-medium">Password (min 8 characters)</label>
            <input id="emp-pw" type="password" autoComplete="new-password" className={input} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {formError && <p role="alert" className="text-red-600">{formError}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={saving} aria-busy={saving} className="min-h-[48px] flex-1 rounded-lg bg-gray-900 text-base font-semibold text-white disabled:opacity-50">
              {saving && <ButtonSpinner />}
              {saving ? "Saving..." : "Create employee"}
            </button>
            <button type="button" className="min-h-[48px] rounded-lg border px-4" onClick={() => setAdding(false)}>Cancel</button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="text-red-600">{error}</p>}
      {list === null && !error && <SkeletonRows count={3} />}
      <ul className="divide-y rounded-xl border bg-white">
        {list?.map((u) => (
          <EmployeeRow key={u.id} emp={u} onError={setError} onChange={(n) => setList((l) => (l ?? []).map((x) => (x.id === n.id ? n : x)))} />
        ))}
      </ul>
    </div>
  );
}
