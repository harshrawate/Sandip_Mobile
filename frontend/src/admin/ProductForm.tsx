import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import type { Category, ProductImage } from "../api/catalog";
import { ButtonSpinner, Spinner } from "../components/Loader";

export interface AdminProduct {
  id: number;
  category_id: number;
  name: string;
  slug: string;
  brand: string;
  price: string;
  mrp: string | null;
  description: string;
  specs: Record<string, unknown>;
  is_available: boolean;
  is_featured: boolean;
  is_hidden: boolean;
  created_at: string;
  images: ProductImage[];
}

interface Props {
  product?: AdminProduct;
  categories: Category[];
  onSaved: (p: AdminProduct) => void;
  /** Called whenever the product changes on the server without the form closing. */
  onChanged?: (p: AdminProduct) => void;
  onCancel: () => void;
}

const input = "min-h-[44px] w-full rounded-lg border px-3 text-base";
const MONEY = /^\d+(\.\d{1,2})?$/;
const label = "mb-1 block text-sm font-medium";

export function ProductForm({ product: initial, categories, onSaved, onChanged, onCancel }: Props) {
  const [product, setProduct] = useState<AdminProduct | undefined>(initial);
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [name, setName] = useState(product?.name ?? "");
  const [categoryId, setCategoryId] = useState(String(product?.category_id ?? categories[0]?.id ?? ""));
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [price, setPrice] = useState(product?.price ?? "");
  const [mrp, setMrp] = useState(product?.mrp ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [specs, setSpecs] = useState<{ k: string; v: string }[]>(
    Object.entries(product?.specs ?? {}).map(([k, v]) => ({ k, v: String(v) })),
  );
  const [files, setFiles] = useState<File[]>([]);
  const [images, setImages] = useState<ProductImage[]>(product?.images ?? []);
  const [available, setAvailable] = useState(product?.is_available ?? true);
  const [featured, setFeatured] = useState(product?.is_featured ?? false);
  const [hidden, setHidden] = useState(product?.is_hidden ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<File | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);

  function validate() {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = "Name is required.";
    if (!categoryId) e.category = "Choose a category.";
    if (!MONEY.test(price.trim())) e.price = "Enter a valid price (up to 2 decimals).";
    if (mrp.trim() !== "" && !MONEY.test(mrp.trim())) e.mrp = "Enter a valid MRP (up to 2 decimals).";
    else if (mrp.trim() !== "" && !e.price && Number(mrp) < Number(price)) e.mrp = "MRP must not be less than the price.";
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setServerError("");
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const body: Record<string, unknown> = {
      category_id: Number(categoryId),
      name: name.trim(),
      brand: brand.trim(),
      price: price.trim(),
      mrp: mrp.trim() === "" ? null : mrp.trim(),
      description,
      specs: Object.fromEntries(specs.filter((s) => s.k.trim()).map((s) => [s.k.trim(), s.v])),
      is_available: available,
      is_featured: featured,
    };
    if (product) body.is_hidden = hidden;
    let saved: AdminProduct;
    try {
      saved = product
        ? await api.patch<AdminProduct>(`/api/admin/products/${product.id}`, body)
        : await api.post<AdminProduct>("/api/admin/products", body);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Could not save the product.");
      setSaving(false);
      return;
    }
    // Remember the saved product so a retry updates it instead of creating another.
    setProduct(saved);
    onChanged?.(saved);
    // Photos are uploaded only after the product exists; drop each file once uploaded.
    for (const f of [...files]) {
      const fd = new FormData();
      fd.append("file", f);
      setUploading(f);
      try {
        saved = await api.post<AdminProduct>(`/api/admin/products/${saved.id}/images`, fd);
        setProduct(saved);
        setImages(saved.images);
        setFiles((cur) => cur.filter((x) => x !== f));
        onChanged?.(saved);
      } catch (err) {
        setServerError(
          `Product saved, but photo "${f.name}" failed: ${err instanceof ApiError ? err.message : "upload error"}`,
        );
        setUploading(null);
        setSaving(false);
        return;
      }
    }
    setUploading(null);
    setSaving(false);
    onSaved(saved);
  }

  async function removeImage(id: number) {
    if (!product || removing !== null) return;
    setRemoving(id);
    try {
      await api.del(`/api/admin/products/${product.id}/images/${id}`);
      setImages((imgs) => imgs.filter((i) => i.id !== id));
      const next = { ...product, images: product.images.filter((i) => i.id !== id) };
      setProduct(next);
      onChanged?.(next);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Could not remove photo.");
    }
    setRemoving(null);
  }

  const previews = useMemo(() => files.map((f) => URL.createObjectURL?.(f) ?? ""), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL?.(u)), [previews]);

  const err = (k: string) =>
    errors[k] ? (
      <p role="alert" className="mt-1 text-sm text-red-600">
        {errors[k]}
      </p>
    ) : null;

  return (
    <form onSubmit={submit} noValidate className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">{product ? "Edit product" : "Add product"}</h1>

      <div>
        <label htmlFor="pf-name" className={label}>Name</label>
        <input id="pf-name" className={input} value={name} onChange={(e) => setName(e.target.value)} />
        {err("name")}
      </div>
      <div>
        <label htmlFor="pf-cat" className={label}>Category</label>
        <select id="pf-cat" className={input} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        {err("category")}
      </div>
      <div>
        <label htmlFor="pf-brand" className={label}>Brand</label>
        <input id="pf-brand" className={input} value={brand} onChange={(e) => setBrand(e.target.value)} />
      </div>
      <div>
        <label htmlFor="pf-price" className={label}>Price (Rs)</label>
        <input id="pf-price" inputMode="decimal" className={input} value={price} onChange={(e) => setPrice(e.target.value)} />
        {err("price")}
      </div>
      <div>
        <label htmlFor="pf-mrp" className={label}>MRP (optional)</label>
        <input id="pf-mrp" inputMode="decimal" className={input} value={mrp} onChange={(e) => setMrp(e.target.value)} />
        {err("mrp")}
      </div>
      <div>
        <label htmlFor="pf-desc" className={label}>Description</label>
        <textarea id="pf-desc" rows={4} className="w-full rounded-lg border p-3 text-base" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className={label}>Specifications</legend>
        {specs.map((s, i) => (
          <div key={i} className="flex flex-col gap-2 sm:flex-row">
            <input aria-label={`Spec name ${i + 1}`} placeholder="e.g. RAM" className={input} value={s.k}
              onChange={(e) => setSpecs(specs.map((x, j) => (j === i ? { ...x, k: e.target.value } : x)))} />
            <input aria-label={`Spec value ${i + 1}`} placeholder="e.g. 8 GB" className={input} value={s.v}
              onChange={(e) => setSpecs(specs.map((x, j) => (j === i ? { ...x, v: e.target.value } : x)))} />
            <button type="button" className="min-h-[44px] rounded-lg border px-3" onClick={() => setSpecs(specs.filter((_, j) => j !== i))}>
              Remove row
            </button>
          </div>
        ))}
        <button type="button" className="min-h-[44px] self-start rounded-lg border px-4" onClick={() => setSpecs([...specs, { k: "", v: "" }])}>
          Add spec row
        </button>
      </fieldset>

      <div>
        <label htmlFor="pf-photos" className={label}>Photos</label>
        {images.length > 0 && (
          <ul className="mb-2 flex flex-wrap gap-2">
            {images.map((im) => (
              <li key={im.id} className="flex flex-col items-center gap-1">
                <img src={im.url} alt="" width={80} height={80} className="h-20 w-20 rounded-lg object-cover" />
                {isAdmin && (
                  <button type="button" disabled={removing !== null} aria-busy={removing === im.id} className="min-h-[44px] px-2 text-sm text-red-600 disabled:opacity-60" onClick={() => removeImage(im.id)}>
                    {removing === im.id && <ButtonSpinner />}
                    Remove photo
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <input id="pf-photos" type="file" accept="image/*" multiple className="min-h-[44px] w-full text-base file:mr-3 file:min-h-[44px] file:rounded-lg file:border file:bg-white file:px-4"
          onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
        {files.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-2">
            {files.map((f, i) => (
              <li key={i} className="relative">
                <img src={previews[i]} width={80} height={80} alt={`Preview ${f.name}`} className={`h-20 w-20 rounded-lg object-cover ${uploading === f ? "opacity-50" : ""}`} />
                {uploading === f && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <Spinner size="md" label={`Uploading ${f.name}`} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label className="flex min-h-[44px] items-center gap-3 text-base">
          <input type="checkbox" className="h-5 w-5" checked={available} onChange={(e) => setAvailable(e.target.checked)} />
          Available
        </label>
        <label className="flex min-h-[44px] items-center gap-3 text-base">
          <input type="checkbox" className="h-5 w-5" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
          Featured
        </label>
        {product && (
          <label className="flex min-h-[44px] items-center gap-3 text-base">
            <input type="checkbox" className="h-5 w-5" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            Hidden
          </label>
        )}
      </div>

      {serverError && (
        <p role="alert" className="text-red-600">{serverError}</p>
      )}

      <div className="flex gap-3">
        <button type="submit" disabled={saving} aria-busy={saving} className="min-h-[48px] flex-1 rounded-lg bg-gray-900 px-4 text-base font-semibold text-white disabled:opacity-50">
          {saving && <ButtonSpinner />}
          {saving ? "Saving..." : "Save product"}
        </button>
        <button type="button" onClick={onCancel} className="min-h-[48px] rounded-lg border px-4 text-base">
          Cancel
        </button>
      </div>
    </form>
  );
}
