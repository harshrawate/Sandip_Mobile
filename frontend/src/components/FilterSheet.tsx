import { useState } from "react";
import { BottomSheet } from "./BottomSheet";

export interface Filters {
  brand: string;
  min_price: string;
  max_price: string;
  sort: string;
}

interface Props {
  value: Filters;
  brands: string[];
  onApply: (f: Filters) => void;
  onClose: () => void;
}

const field = "min-h-tap w-full rounded-xl border border-gray-300 bg-white px-3";

export function FilterSheet({ value, brands, onApply, onClose }: Props) {
  const [f, setF] = useState<Filters>(value);
  const set = (k: keyof Filters) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <BottomSheet title="Filters" onClose={onClose}>
      <div className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Sort by</span>
          <select value={f.sort} onChange={set("sort")} className={field}>
            <option value="newest">Newest</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Brand</span>
          <select value={f.brand} onChange={set("brand")} className={field}>
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Min price</span>
            <input value={f.min_price} onChange={set("min_price")} inputMode="numeric" placeholder="0" className={field} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Max price</span>
            <input value={f.max_price} onChange={set("max_price")} inputMode="numeric" placeholder="Any" className={field} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            className="tap rounded-xl border border-gray-300 font-medium"
            onClick={() => onApply({ brand: "", min_price: "", max_price: "", sort: "newest" })}
          >
            Clear
          </button>
          <button type="button" className="btn-primary" onClick={() => onApply(f)}>
            Apply
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
