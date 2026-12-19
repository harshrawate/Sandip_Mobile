import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import type { Category } from "../api/catalog";
import { LoadMore } from "../components/LoadMore";
import { ButtonSpinner, InlineLoader, SkeletonRows } from "../components/Loader";
import { formatINR } from "../lib/format";
import { usePagedList } from "../lib/usePagedList";
import { ProductForm, type AdminProduct } from "./ProductForm";

export function Products() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<AdminProduct | "new" | null>(null);
  const [error, setError] = useState("");
  const [working, setWorking] = useState<{ id: number; what: "hide" | "delete" } | null>(null);

  const term = search.trim();
  const { items: products, total, loading, loadingMore, error: loadError, moreError, loadMore, update } =
    usePagedList<AdminProduct>(`/api/admin/products${term ? `?q=${encodeURIComponent(term)}` : ""}`, {
      debounceMs: term ? 250 : 0,
    });

  useEffect(() => {
    api.get<Category[]>("/api/categories").then(setCategories).catch(() => setError("Could not load categories."));
  }, []);

  function put(p: AdminProduct) {
    const exists = !!products?.some((x) => x.id === p.id);
    if (exists) return update((l) => l.map((x) => (x.id === p.id ? p : x)));
    // A new product only joins the list when it matches the active search (same rule as the server).
    const t = term.toLowerCase();
    if (t && !p.name.toLowerCase().includes(t) && !p.brand.toLowerCase().includes(t)) return;
    update((l) => [p, ...l], 1);
  }

  function upsert(p: AdminProduct) {
    put(p);
    setEditing(null);
  }

  function upsertKeepOpen(p: AdminProduct) {
    put(p);
  }

  async function toggleHidden(p: AdminProduct) {
    if (working) return;
    setError("");
    setWorking({ id: p.id, what: "hide" });
    try {
      upsert(await api.patch<AdminProduct>(`/api/admin/products/${p.id}`, { is_hidden: !p.is_hidden }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not update product.");
    }
    setWorking(null);
  }

  async function remove(p: AdminProduct) {
    if (!window.confirm(`Delete "${p.name}"? This cannot be undone.`)) return;
    if (working) return;
    setError("");
    setWorking({ id: p.id, what: "delete" });
    try {
      await api.del(`/api/admin/products/${p.id}`);
      update((l) => l.filter((x) => x.id !== p.id), -1);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not delete product.");
    }
    setWorking(null);
  }

  if (editing) {
    return (
      <ProductForm
        product={editing === "new" ? undefined : editing}
        categories={categories}
        onSaved={upsert}
        onChanged={upsertKeepOpen}
        onCancel={() => setEditing(null)}
      />
    );
  }

  const shown = products ?? [];

  return (
    <div className="p-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Products</h1>
        <button onClick={() => setEditing("new")} className="min-h-[48px] rounded-lg bg-gray-900 px-5 text-base font-semibold text-white">
          Add product
        </button>
      </div>
      <input
        type="search"
        aria-label="Search products"
        placeholder="Search by name or brand"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mb-4 min-h-[44px] w-full rounded-lg border px-3 text-base"
      />
      {(error || loadError) && <p role="alert" className="mb-3 text-red-600">{error || "Could not load products."}</p>}
      {products === null && !loadError && !error && <SkeletonRows count={5} />}
      {products !== null && loading && !loadError && <InlineLoader label="Updating list" />}
      {products && shown.length === 0 && <p className="text-gray-600">No products found.</p>}
      <ul className="divide-y rounded-xl border bg-white">
        {shown.map((p) => (
          <li key={p.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {p.images[0] ? (
                <img src={p.images[0].url} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-lg object-cover" />
              ) : (
                <div className="h-14 w-14 shrink-0 rounded-lg bg-gray-100" />
              )}
              <div className="min-w-0">
                <div className="truncate font-medium">{p.name}</div>
                <div className="text-sm text-gray-600">{formatINR(p.price)}</div>
                <div className="mt-1 flex gap-1 text-xs">
                  <span className={`rounded-full px-2 py-0.5 ${p.is_available ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-700"}`}>
                    {p.is_available ? "Available" : "Unavailable"}
                  </span>
                  {p.is_hidden && <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-yellow-800">Hidden</span>}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="min-h-[44px] rounded-lg border px-4" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
                Edit
              </button>
              <button className="min-h-[44px] rounded-lg border px-4 disabled:opacity-60" disabled={working !== null} aria-busy={working?.id === p.id && working.what === "hide"} onClick={() => toggleHidden(p)} aria-label={`${p.is_hidden ? "Unhide" : "Hide"} ${p.name}`}>
                {working?.id === p.id && working.what === "hide" && <ButtonSpinner />}
                {p.is_hidden ? "Unhide" : "Hide"}
              </button>
              {isAdmin && (
                <button className="min-h-[44px] rounded-lg border border-red-300 px-4 text-red-700 disabled:opacity-60" disabled={working !== null} aria-busy={working?.id === p.id && working.what === "delete"} onClick={() => remove(p)} aria-label={`Delete ${p.name}`}>
                  {working?.id === p.id && working.what === "delete" && <ButtonSpinner />}
                  Delete
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {products !== null && !loadError && !loading && (
        <LoadMore shown={shown.length} total={total} loading={loadingMore} error={moreError} onClick={loadMore} />
      )}
    </div>
  );
}
