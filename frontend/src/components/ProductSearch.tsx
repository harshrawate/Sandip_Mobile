import { useEffect, useState } from "react";
import { api } from "../api/client";
import { InlineLoader } from "./Loader";

export interface ProductHit {
  id: number;
  name: string;
  price: string;
}

const LIMIT = 10;

/** Search-as-you-type product picker for admin forms. Shows at most 10 matches; clears after a pick. */
export function ProductSearch({ label, placeholder = "Search products", onPick, className = "" }: {
  label: string;
  placeholder?: string;
  onPick: (p: ProductHit) => void;
  className?: string;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<ProductHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const term = q.trim();
    setFailed(false);
    if (!term) {
      setHits([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(() => {
      api.get<ProductHit[]>(`/api/admin/products?q=${encodeURIComponent(term)}&limit=${LIMIT}`)
        .then((l) => { if (!cancelled) { setHits(Array.isArray(l) ? l : []); setLoading(false); } })
        .catch(() => { if (!cancelled) { setHits([]); setFailed(true); setLoading(false); } });
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);

  return (
    <div className="flex flex-col gap-1">
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        className={`min-h-[44px] w-full rounded-lg border px-3 text-base ${className}`}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {loading && <InlineLoader label="Searching products" />}
      {failed && <p role="alert" className="text-sm text-red-600">Could not search products.</p>}
      {!loading && !failed && q.trim() && hits.length === 0 && (
        <p className="text-sm text-gray-600">No products found.</p>
      )}
      {hits.length > 0 && (
        <ul aria-label={`${label} results`} className="divide-y rounded-lg border bg-white">
          {hits.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="min-h-[44px] w-full px-3 text-left"
                onClick={() => { onPick(p); setQ(""); setHits([]); }}
              >
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
