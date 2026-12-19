import { Link } from "react-router-dom";
import type { Product } from "../api/catalog";
import { SkeletonCard } from "./Loader";
import { discountPercent, formatINR } from "../lib/format";

export function ProductCard({ product }: { product: Product }) {
  const img = product.images[0];
  const pct = discountPercent(product.price, product.mrp);
  return (
    <Link
      to={`/p/${product.slug}`}
      className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
    >
      {img ? (
        <img
          src={img.url}
          alt={product.name}
          width={400}
          height={400}
          loading="lazy"
          className="aspect-square w-full bg-gray-50 object-contain"
        />
      ) : (
        <div className="flex aspect-square w-full items-center justify-center bg-gray-50 text-sm text-gray-400">
          No photo
        </div>
      )}
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="text-xs text-gray-500">{product.brand}</p>
        <p className="line-clamp-2 text-sm font-medium">{product.name}</p>
        <div className="mt-auto flex flex-wrap items-baseline gap-x-2">
          <span className="font-bold text-brand-700">{formatINR(product.price)}</span>
          {pct > 0 && product.mrp && (
            <>
              <span className="text-xs text-gray-400 line-through">{formatINR(product.mrp)}</span>
              <span className="text-xs font-medium text-brand-600">{pct}% off</span>
            </>
          )}
        </div>
        {!product.is_available && <span className="text-xs text-red-600">Out of stock</span>}
      </div>
    </Link>
  );
}

export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading products"
      aria-busy="true"
      className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4"
    >
      {Array.from({ length: count }, (_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}
