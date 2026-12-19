import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { Category, Product } from "../api/catalog";
import { ProductCard, ProductGridSkeleton } from "../components/ProductCard";
import { SHOP_ADDRESS, SHOP_HOURS, SHOP_MAP_URL, SHOP_PHONE, SHOP_PHONE_DISPLAY } from "../shopConfig";

export function Home() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [cats, setCats] = useState<Category[] | null>(null);
  const [featured, setFeatured] = useState<Product[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let live = true;
    api
      .get<Category[]>("/api/categories")
      .then((c) => live && setCats(c))
      .catch(() => live && setError(true));
    api
      .get<Product[]>("/api/products?featured=true&sort=newest")
      .then((p) => live && setFeatured(p))
      .catch(() => live && setError(true));
    return () => {
      live = false;
    };
  }, []);

  function search(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  return (
    <div className="space-y-6">
      <form onSubmit={search} role="search" className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          type="search"
          aria-label="Search products"
          placeholder="Search phones, accessories..."
          className="min-h-tap min-w-0 flex-1 rounded-xl border border-gray-300 px-3"
        />
        <button type="submit" className="btn-primary">
          Search
        </button>
      </form>

      {error && (
        <p role="alert" className="card text-center text-red-700">
          Could not load the catalog. Please check your connection and try again.
        </p>
      )}

      <section aria-label="Categories">
        <h2 className="mb-2 text-lg font-bold">Shop by category</h2>
        {cats === null && !error ? (
          <div className="grid grid-cols-3 gap-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-100" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            {(cats ?? []).map((c) => (
              <Link
                key={c.id}
                to={`/c/${c.slug}`}
                className="flex min-h-[96px] items-center justify-center rounded-xl bg-brand-50 p-2 text-center text-sm font-semibold text-brand-800 ring-1 ring-brand-200"
              >
                {c.name}
              </Link>
            ))}
          </div>
        )}
      </section>

      <section aria-label="Featured products">
        <h2 className="mb-2 text-lg font-bold">Featured</h2>
        {featured === null && !error ? (
          <ProductGridSkeleton count={4} />
        ) : featured && featured.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : (
          !error && <p className="text-gray-600">No featured products right now.</p>
        )}
      </section>

      <section aria-label="Shop info" className="card space-y-1 bg-brand-50">
        <h2 className="font-bold">Visit our shop</h2>
        <p>{SHOP_ADDRESS}</p>
        <p className="text-sm text-gray-600">{SHOP_HOURS}</p>
        <div className="flex flex-wrap gap-x-4">
          <a href={`tel:${SHOP_PHONE}`} className="tap text-brand-700 underline">
            {SHOP_PHONE_DISPLAY}
          </a>
          <a href={SHOP_MAP_URL} target="_blank" rel="noreferrer" className="tap text-brand-700 underline">
            Get directions
          </a>
        </div>
      </section>
    </div>
  );
}
