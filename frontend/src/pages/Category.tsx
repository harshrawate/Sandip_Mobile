import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { Category as Cat, Product } from "../api/catalog";
import { FilterSheet, type Filters } from "../components/FilterSheet";
import { LoadMore } from "../components/LoadMore";
import { InlineLoader } from "../components/Loader";
import { ProductCard, ProductGridSkeleton } from "../components/ProductCard";
import { usePagedList } from "../lib/usePagedList";

export function Category({ title: pageTitle }: { title?: string } = {}) {
  const { categorySlug } = useParams();
  const [sp, setSp] = useSearchParams();
  const q = sp.get("q") ?? "";
  const featured = sp.get("featured") === "true";
  const filters: Filters = {
    brand: sp.get("brand") ?? "",
    min_price: sp.get("min_price") ?? "",
    max_price: sp.get("max_price") ?? "",
    sort: sp.get("sort") ?? "newest",
  };

  const [title, setTitle] = useState("");
  const [brands, setBrands] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    if (!categorySlug) return;
    let live = true;
    api
      .get<Cat[]>("/api/categories")
      .then((cs) => live && setTitle(cs.find((c) => c.slug === categorySlug)?.name ?? ""))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [categorySlug]);

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (categorySlug) p.set("category", categorySlug);
    if (q) p.set("q", q);
    if (featured) p.set("featured", "true");
    if (filters.brand) p.set("brand", filters.brand);
    if (filters.min_price) p.set("min_price", filters.min_price);
    if (filters.max_price) p.set("max_price", filters.max_price);
    if (filters.sort !== "newest") p.set("sort", filters.sort);
    return p.toString();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categorySlug, q, featured, filters.brand, filters.min_price, filters.max_price, filters.sort]);

  // A new category or search starts clean; changing only filters keeps results visible.
  const {
    items: products, total, loading: refreshing, loadingMore, error, moreError, loadMore,
  } = usePagedList<Product>(`/api/products?${query}`, { resetKey: `${categorySlug ?? ""}|${q}|${featured}` });

  // Brands come from their own endpoint so the filter lists every brand, not just the loaded pages.
  useEffect(() => {
    let live = true;
    const p = new URLSearchParams();
    if (categorySlug) p.set("category", categorySlug);
    if (q) p.set("q", q);
    api
      .get<string[]>(`/api/products/brands?${p}`)
      .then((b) => live && setBrands(Array.isArray(b) ? b : []))
      .catch(() => live && setBrands([]));
    return () => {
      live = false;
    };
  }, [categorySlug, q]);

  function apply(f: Filters) {
    const next = new URLSearchParams(sp);
    (Object.keys(f) as (keyof Filters)[]).forEach((k) => {
      if (f[k] && !(k === "sort" && f[k] === "newest")) next.set(k, f[k]);
      else next.delete(k);
    });
    setSp(next);
    setShowFilters(false);
  }

  const heading = categorySlug ? title || "Products" : q ? `Results for "${q}"` : featured ? "Featured products" : pageTitle ? pageTitle : "All products";

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{heading}</h1>
        <button
          type="button"
          onClick={() => setShowFilters(true)}
          className="tap rounded-xl border border-gray-300 px-4 text-sm font-medium"
        >
          Filter &amp; sort
        </button>
      </div>
      {refreshing && products !== null && !error && <InlineLoader label="Updating results" />}
      {error ? (
        <p role="alert" className="card text-center text-red-700">
          Could not load products. Please check your connection and try again.
        </p>
      ) : products === null ? (
        <ProductGridSkeleton />
      ) : products.length === 0 ? (
        <p className="card text-center text-gray-600">No products found. Try changing the filters.</p>
      ) : (
        <div data-testid="product-grid" aria-busy={refreshing} className={`${refreshing ? "opacity-60 " : ""}grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4`}>
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
      {products !== null && !error && !refreshing && (
        <LoadMore shown={products.length} total={total} loading={loadingMore} error={moreError} onClick={loadMore} />
      )}
      {showFilters && (
        <FilterSheet value={filters} brands={brands} onApply={apply} onClose={() => setShowFilters(false)} />
      )}
    </section>
  );
}
