import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { Category, Product } from "../api/catalog";
import { ProductCard, ProductGridSkeleton } from "../components/ProductCard";
import { Hero } from "../components/Hero";

const CAT_ICONS: Record<string, string> = {
  mobiles: "📱",
  accessories: "🎧",
  "home-appliances": "🧺",
};
const catIcon = (slug: string) => CAT_ICONS[slug] ?? "🛍️";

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
      .get<Product[]>("/api/products?featured=true&sort=newest&limit=100")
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
    <>
      <Hero />
      <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-4 md:space-y-10 md:py-8">
        <form
          onSubmit={search}
          role="search"
          className="flex gap-2 md:max-w-xl"
        >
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
            Could not load the catalog. Please check your connection and try
            again.
          </p>
        )}

        <section aria-label="Categories">
          <h2 className="mb-2 text-lg font-bold md:mb-4 md:text-2xl">
            Shop by category
          </h2>
          {cats === null && !error ? (
            <div
              role="status"
              aria-label="Loading categories"
              aria-busy="true"
              className="grid grid-cols-3 gap-3"
            >
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="skeleton h-24 rounded-xl motion-safe:animate-shimmer md:h-36"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {(cats ?? []).map((c) => (
                <Link
                  key={c.id}
                  to={`/c/${c.slug}`}
                  className="flex min-h-[96px] flex-col items-center justify-center gap-1 rounded-xl md:min-h-[144px] md:gap-2 bg-brand-50 p-2 text-center text-sm font-semibold text-brand-800 ring-1 ring-brand-200 md:text-base"
                >
                  <span aria-hidden="true" className="text-3xl md:text-5xl">
                    {catIcon(c.slug)}
                  </span>
                  {c.name}
                </Link>
              ))}
            </div>
          )}
        </section>

        <section aria-label="Featured products">
          <h2 className="mb-2 text-lg font-bold md:mb-4 md:text-2xl">
            Featured
          </h2>
          {featured === null && !error ? (
            <ProductGridSkeleton count={4} />
          ) : featured && featured.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {featured.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          ) : (
            !error && (
              <p className="text-gray-600">No featured products right now.</p>
            )
          )}
        </section>
      </div>
    </>
  );
}
