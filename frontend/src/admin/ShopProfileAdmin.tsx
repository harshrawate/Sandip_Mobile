import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import { ButtonSpinner, InlineLoader, Spinner } from "../components/Loader";
import { useShopProfile, type ShopProfileData } from "../shopProfile";

const input = "min-h-[44px] w-full rounded-lg border px-3 text-base";
const area = "w-full rounded-lg border p-3 text-base";
const label = "mb-1 block text-sm font-medium";

type TextKey = Exclude<keyof ShopProfileData, "owner_photo_url">;
const FIELDS: { key: TextKey; label: string; kind?: "area" | "tel" | "url"; hint?: string; max: number }[] = [
  { key: "shop_name", label: "Shop name", max: 120 },
  { key: "tagline", label: "Tagline", max: 160 },
  { key: "phone", label: "Phone", kind: "tel", hint: "10-digit mobile number. Used for Call buttons and invoices.", max: 30 },
  { key: "whatsapp", label: "WhatsApp number", kind: "tel", hint: "Leave empty to use the phone number.", max: 30 },
  { key: "address", label: "Address", kind: "area", max: 500 },
  { key: "hours", label: "Opening hours", max: 200 },
  { key: "map_url", label: "Map link", kind: "url", hint: "A Google Maps link, starting with https://", max: 500 },
  { key: "about_text", label: "About text", kind: "area", max: 3000 },
  { key: "owner_name", label: "Owner name", hint: "Leave empty to hide the owner card on the About page.", max: 120 },
  { key: "owner_role", label: "Owner role", max: 80 },
  { key: "owner_message", label: "Owner message", kind: "area", max: 1500 },
];

export function ShopProfileAdmin() {
  const { refresh } = useShopProfile();
  const [form, setForm] = useState<ShopProfileData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState<"upload" | "remove" | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api
      .get<ShopProfileData>("/api/admin/shop-profile")
      .then((p) => {
        if (!live) return;
        setForm(p);
        setPhoto(p.owner_photo_url);
      })
      .catch(() => live && setLoadError(true));
    return () => {
      live = false;
    };
  }, []);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!form) return;
    setError("");
    setSaved(false);
    setSaving(true);
    try {
      const body = Object.fromEntries(FIELDS.map((f) => [f.key, form[f.key]]));
      const p = await api.patch<ShopProfileData>("/api/admin/shop-profile", body);
      setForm(p);
      await refresh();
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save the shop profile.");
    }
    setSaving(false);
  }

  async function upload(file: File | undefined) {
    if (!file || photoBusy) return;
    setError("");
    setPhotoBusy("upload");
    setPreview(URL.createObjectURL?.(file) ?? null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const p = await api.post<ShopProfileData>("/api/admin/shop-profile/owner-photo", fd);
      setPhoto(p.owner_photo_url);
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not upload the photo.");
    }
    setPreview(null);
    setPhotoBusy(null);
  }

  async function removePhoto() {
    if (photoBusy) return;
    setError("");
    setPhotoBusy("remove");
    try {
      await api.del("/api/admin/shop-profile/owner-photo");
      setPhoto(null);
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not remove the photo.");
    }
    setPhotoBusy(null);
  }

  if (loadError) return <p role="alert" className="p-4 text-red-600">Could not load the shop profile.</p>;
  if (!form) return <div className="p-4"><InlineLoader label="Loading shop profile" /></div>;

  const shown = preview ?? photo;

  return (
    <form onSubmit={submit} noValidate className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">Shop profile</h1>
      <p className="text-sm text-gray-600">These details appear on the public website. Empty fields fall back to the built-in defaults.</p>

      <div>
        <span className={label}>Owner photo</span>
        <div className="flex items-center gap-3">
          <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-full bg-gray-100">
            {shown && <img src={shown} alt="Owner photo preview" className={`h-full w-full object-cover ${photoBusy ? "opacity-50" : ""}`} />}
            {photoBusy && (
              <span className="absolute inset-0 flex items-center justify-center">
                <Spinner size="md" label={photoBusy === "upload" ? "Uploading photo" : "Removing photo"} />
              </span>
            )}
          </div>
          <div className="flex flex-col items-start gap-1">
            <label htmlFor="sp-photo" className="sr-only">Upload owner photo</label>
            <input id="sp-photo" type="file" accept="image/*" disabled={photoBusy !== null}
              className="min-h-[44px] max-w-full text-base file:mr-3 file:min-h-[44px] file:rounded-lg file:border file:bg-white file:px-4"
              onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
            {photo && (
              <button type="button" disabled={photoBusy !== null} aria-busy={photoBusy === "remove"} onClick={removePhoto}
                className="min-h-[44px] rounded-lg border border-red-300 px-4 text-red-700 disabled:opacity-60">
                {photoBusy === "remove" && <ButtonSpinner />}Remove photo
              </button>
            )}
          </div>
        </div>
      </div>

      {FIELDS.map((f) => (
        <div key={f.key}>
          <label htmlFor={`sp-${f.key}`} className={label}>{f.label}</label>
          {f.kind === "area" ? (
            <textarea id={`sp-${f.key}`} rows={4} maxLength={f.max} className={area} value={form[f.key]}
              onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
          ) : (
            <input id={`sp-${f.key}`} maxLength={f.max} className={input} value={form[f.key]}
              type={f.kind === "tel" ? "tel" : f.kind === "url" ? "url" : "text"}
              inputMode={f.kind === "tel" ? "tel" : undefined}
              onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
          )}
          {f.hint && <p className="mt-1 text-xs text-gray-600">{f.hint}</p>}
        </div>
      ))}

      {error && <p role="alert" className="text-red-600">{error}</p>}
      {saved && <p role="status" className="text-green-700">Saved.</p>}

      <button type="submit" disabled={saving || photoBusy !== null} aria-busy={saving}
        className="min-h-[48px] rounded-lg bg-gray-900 px-4 text-base font-semibold text-white disabled:opacity-50">
        {saving && <ButtonSpinner />}
        {saving ? "Saving..." : "Save shop profile"}
      </button>
    </form>
  );
}
