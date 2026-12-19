import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import { ButtonSpinner } from "../components/Loader";

export interface AdminOffer {
  id: number;
  title: string;
  image_url: string;
  link_url: string | null;
  starts_on: string | null;
  ends_on: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

const input = "min-h-[44px] w-full rounded-lg border px-3 text-base";
const label = "mb-1 block text-sm font-medium";
const LINK = /^(\/(?!\/)\S*|https?:\/\/\S+)$/;

export function OfferForm({ offer, onSaved, onCancel }: {
  offer?: AdminOffer;
  onSaved: (o: AdminOffer) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(offer?.title ?? "");
  const [link, setLink] = useState(offer?.link_url ?? "");
  const [starts, setStarts] = useState(offer?.starts_on ?? "");
  const [ends, setEnds] = useState(offer?.ends_on ?? "");
  const [active, setActive] = useState(offer?.is_active ?? true);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);

  const preview = useMemo(() => (file ? URL.createObjectURL?.(file) ?? "" : ""), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL?.(preview); }, [preview]);

  function validate() {
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = "Title is required.";
    else if (title.trim().length > 80) e.title = "Title must be 80 characters or fewer.";
    if (!offer && !file) e.image = "Choose an image.";
    if (link.trim() && !LINK.test(link.trim())) e.link = "Use a path like /shop or a full http(s):// address.";
    if (starts && ends && ends < starts) e.ends = "End date must not be before the start date.";
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setServerError("");
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      let saved: AdminOffer;
      if (offer) {
        saved = await api.patch<AdminOffer>(`/api/admin/offers/${offer.id}`, {
          title: title.trim(),
          link_url: link.trim() || null,
          starts_on: starts || null,
          ends_on: ends || null,
          is_active: active,
        });
        if (file) {
          const fd = new FormData();
          fd.append("file", file);
          try {
            saved = await api.post<AdminOffer>(`/api/admin/offers/${offer.id}/image`, fd);
          } catch (err) {
            throw new ApiError(
              err instanceof ApiError ? err.status : 0,
              `Your other changes were saved, but the new image failed: ${err instanceof ApiError ? err.message : "upload error"}`,
            );
          }
        }
      } else {
        const fd = new FormData();
        fd.append("title", title.trim());
        fd.append("link_url", link.trim());
        fd.append("starts_on", starts);
        fd.append("ends_on", ends);
        fd.append("is_active", String(active));
        fd.append("file", file!);
        saved = await api.post<AdminOffer>("/api/admin/offers", fd);
      }
      onSaved(saved);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Could not save the offer.");
      setSaving(false);
    }
  }

  const err = (k: string) =>
    errors[k] ? <p role="alert" className="mt-1 text-sm text-red-600">{errors[k]}</p> : null;
  const shown = preview || offer?.image_url;

  return (
    <form onSubmit={submit} noValidate className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">{offer ? "Edit offer" : "Add offer"}</h1>

      <div>
        <label htmlFor="of-image" className={label}>Banner image</label>
        {shown && <img src={shown} alt="Offer preview" className="mb-2 aspect-[16/7] w-full rounded-lg bg-gray-100 object-cover" />}
        <input id="of-image" type="file" accept="image/*" className="min-h-[44px] w-full text-base file:mr-3 file:min-h-[44px] file:rounded-lg file:border file:bg-white file:px-4"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <p className="mt-1 text-xs text-gray-600">Wide pictures work best (about 16:7). Max 5 MB.</p>
        {err("image")}
      </div>
      <div>
        <label htmlFor="of-title" className={label}>Title</label>
        <input id="of-title" maxLength={80} className={input} value={title} onChange={(e) => setTitle(e.target.value)} />
        {err("title")}
      </div>
      <div>
        <label htmlFor="of-link" className={label}>Link (optional)</label>
        <input id="of-link" inputMode="url" autoCapitalize="none" className={input} value={link} onChange={(e) => setLink(e.target.value)} />
        <p className="mt-1 text-xs text-gray-600">Where the banner goes when tapped, e.g. /p/product-name, /c/mobiles or https://example.com.</p>
        {err("link")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="of-start" className={label}>Starts on (optional)</label>
          <input id="of-start" type="date" className={input} value={starts} onChange={(e) => setStarts(e.target.value)} />
        </div>
        <div>
          <label htmlFor="of-end" className={label}>Ends on (optional)</label>
          <input id="of-end" type="date" className={input} value={ends} onChange={(e) => setEnds(e.target.value)} />
          {err("ends")}
        </div>
      </div>
      <label className="flex min-h-[44px] items-center gap-3 text-base">
        <input type="checkbox" className="h-5 w-5" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Show on the shop page
      </label>

      {serverError && <p role="alert" className="text-red-600">{serverError}</p>}

      <div className="flex gap-3">
        <button type="submit" disabled={saving} aria-busy={saving} className="min-h-[48px] flex-1 rounded-lg bg-gray-900 px-4 text-base font-semibold text-white disabled:opacity-50">
          {saving && <ButtonSpinner />}
          {saving ? "Saving..." : "Save offer"}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className="min-h-[48px] rounded-lg border px-4 text-base">
          Cancel
        </button>
      </div>
    </form>
  );
}
