import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, api } from "../api/client";
import type { Product as P } from "../api/catalog";
import { BookVisitSheet } from "../components/BookVisitSheet";
import { StickyActionBar } from "../components/StickyActionBar";
import { discountPercent, formatINR } from "../lib/format";

export function Product() {
  const { slug } = useParams();
  const [p, setP] = useState<P | null>(null);
  const [err, setErr] = useState<"none" | "notfound" | "error">("none");
  const [booking, setBooking] = useState(false);

  useEffect(() => {
    let live = true;
    setP(null);
    setErr("none");
    api
      .get<P>(`/api/products/${encodeURIComponent(slug ?? "")}`)
      .then((d) => live && setP(d))
      .catch((e) => live && setErr(e instanceof ApiError && e.status === 404 ? "notfound" : "error"));
    return () => {
      live = false;
    };
  }, [slug]);

  if (err === "notfound")
    return (
      <div className="card text-center">
        <p className="mb-2">This product was not found.</p>
        <Link to="/" className="text-brand-700 underline">
          Back to home
        </Link>
      </div>
    );
  if (err === "error")
    return (
      <p role="alert" className="card text-center text-red-700">
        Could not load this product. Please check your connection and try again.
      </p>
    );
  if (!p)
    return (
      <div role="status" aria-label="Loading product" aria-busy="true" className="space-y-3">
        <div className="skeleton aspect-square rounded-xl motion-safe:animate-shimmer" />
        <div className="skeleton h-3 w-1/4 rounded motion-safe:animate-shimmer" />
        <div className="skeleton h-6 w-3/4 rounded motion-safe:animate-shimmer" />
        <div className="skeleton h-7 w-1/3 rounded motion-safe:animate-shimmer" />
        <div className="skeleton h-20 w-full rounded motion-safe:animate-shimmer" />
      </div>
    );

  const pct = discountPercent(p.price, p.mrp);
  const specs = Object.entries(p.specs ?? {});

  return (
    <div>
      {p.images.length > 0 ? (
        <div className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4" aria-label="Product photos">
          {p.images.map((img, i) => (
            <img
              key={img.id}
              src={img.url}
              alt={`${p.name} photo ${i + 1}`}
              width={600}
              height={600}
              loading="lazy"
              className="aspect-square w-[85%] shrink-0 snap-center rounded-xl bg-gray-50 object-contain sm:w-96"
            />
          ))}
        </div>
      ) : (
        <div className="flex aspect-square items-center justify-center rounded-xl bg-gray-50 text-gray-400">
          No photo
        </div>
      )}

      <div className="mt-4 space-y-2">
        <p className="text-sm text-gray-500">{p.brand}</p>
        <h1 className="text-xl font-bold">{p.name}</h1>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-2xl font-bold text-brand-700">{formatINR(p.price)}</span>
          {pct > 0 && p.mrp && (
            <>
              <span className="text-gray-400 line-through">{formatINR(p.mrp)}</span>
              <span className="rounded-full bg-brand-100 px-2 py-0.5 text-sm font-medium text-brand-800">
                {pct}% off
              </span>
            </>
          )}
        </div>
        {!p.is_available && <p className="text-red-600">Currently out of stock. Call us to check.</p>}
      </div>

      {specs.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 font-bold">Specifications</h2>
          <dl className="divide-y divide-gray-100 rounded-xl border border-gray-200">
            {specs.map(([k, v]) => (
              <div key={k} className="grid grid-cols-2 gap-2 px-3 py-2 text-sm">
                <dt className="text-gray-500">{k}</dt>
                <dd>{String(v)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {p.description && (
        <section className="mt-5">
          <h2 className="mb-2 font-bold">About this product</h2>
          <p className="whitespace-pre-line text-gray-700">{p.description}</p>
        </section>
      )}

      <StickyActionBar onBook={() => setBooking(true)} productName={p.name} />
      {booking && <BookVisitSheet productId={p.id} onClose={() => setBooking(false)} />}
    </div>
  );
}
