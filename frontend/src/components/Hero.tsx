import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useShopProfile } from "../shopProfile";

export function Hero() {
  const shop = useShopProfile();
  const nav = useNavigate();
  const [q, setQ] = useState("");

  function search(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  return (
    <section aria-label="Welcome" className="border-b border-gray-100 bg-gradient-to-b from-brand-50/60 to-white">
      <div className="mx-auto max-w-[1200px] px-4 py-8 md:py-14">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl md:text-4xl">
            Welcome to {shop.name}
          </h1>
          <p className="mt-2 text-base text-gray-600 md:mt-3 md:text-lg">
            Mobiles, accessories &amp; home appliances — see them in person
          </p>
          <form onSubmit={search} role="search" className="mt-5 flex gap-2 md:mt-6">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              type="search"
              aria-label="Search products"
              placeholder="Search products"
              className="min-h-tap min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-4 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
            />
            <button type="submit" className="btn-primary">
              Search
            </button>
          </form>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/shop" className="btn-primary">
              Browse shop
            </Link>
            <Link
              to="/contact"
              className="tap rounded-xl border border-gray-300 bg-white px-5 font-medium text-gray-800 hover:border-brand-700 hover:text-brand-700"
            >
              Book shop visit
            </Link>
          </div>
          <p className="mt-5 text-sm text-gray-600">
            <span className="font-medium text-gray-800">{shop.hours}</span>
            <span className="mx-2 text-gray-300" aria-hidden="true">|</span>
            {shop.address}
          </p>
        </div>
      </div>
    </section>
  );
}
