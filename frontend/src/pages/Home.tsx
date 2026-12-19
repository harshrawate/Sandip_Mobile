import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { Category, Product } from "../api/catalog";
import { OfferCarousel } from "../components/OfferCarousel";
import { SkeletonCard } from "../components/Loader";
import { ProductCard } from "../components/ProductCard";
import { discountPercent } from "../lib/format";
import { useShopProfile } from "../shopProfile";

const ROW_MAX = 8;

const svg = {
  width: 32,
  height: 32,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function CatIcon({ slug }: { slug: string }) {
  switch (slug) {
    case "mobiles":
      return (
        <svg {...svg}>
          <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
          <path d="M11 18.5h2" />
        </svg>
      );
    case "accessories":
      return (
        <svg {...svg}>
          <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
          <rect x="3" y="14" width="4" height="6" rx="1.5" />
          <rect x="17" y="14" width="4" height="6" rx="1.5" />
        </svg>
      );
    case "home-appliances":
      return (
        <svg {...svg}>
          <rect x="5" y="2.5" width="14" height="19" rx="2" />
          <circle cx="12" cy="14" r="4" />
          <path d="M8 6h.01M11 6h.01" />
        </svg>
      );
    default:
      return (
        <svg {...svg}>
          <path d="M5 8h14l-1 12H6L5 8z" />
          <path d="M9 8a3 3 0 0 1 6 0" />
        </svg>
      );
  }
}

const SCROLL_ROW =
  "-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scroll-padding-inline:1rem] md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0 md:pb-0";
const CARD_CELL = "w-[168px] shrink-0 snap-start md:w-auto md:[&:nth-child(n+5)]:hidden [&>*]:h-full";

function Heading({ children, to, label }: { children: ReactNode; to?: string; label?: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-lg font-bold text-gray-900 md:text-xl">{children}</h2>
      {to && (
        <Link
          to={to}
          aria-label={label}
          className="tap -mr-2 px-2 text-sm font-semibold text-brand-700 hover:text-brand-800"
        >
          See all
        </Link>
      )}
    </div>
  );
}

function ProductRow({ title, label, to, items }: { title: string; label: string; to: string; items: Product[] | null }) {
  if (items !== null && items.length === 0) return null;
  return (
    <section aria-label={label}>
      <Heading to={to} label={`See all ${title.toLowerCase()}`}>
        {title}
      </Heading>
      {items === null ? (
        <div role="status" aria-label={`Loading ${title.toLowerCase()}`} aria-busy="true" className={SCROLL_ROW}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={CARD_CELL}>
              <SkeletonCard />
            </div>
          ))}
        </div>
      ) : (
        <div className={SCROLL_ROW}>
          {items.slice(0, ROW_MAX).map((p) => (
            <div key={p.id} className={CARD_CELL}>
              <ProductCard product={p} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Intro() {
  const shop = useShopProfile();
  const points = ["Try before you buy", "Genuine products", "Friendly in-store help"];
  return (
    <section aria-label="Welcome" className="max-w-4xl md:pt-4">
      <p className="text-sm font-semibold text-brand-700">Your local mobile &amp; appliance shop</p>
      <h1 className="mt-1 text-xl font-bold leading-tight text-gray-900 sm:text-2xl md:text-3xl [text-wrap:balance]">
        Mobiles, accessories &amp; home appliances, all under one roof
      </h1>
      <p className="mt-2 line-clamp-2 text-gray-600 md:text-lg">
        {shop.tagline || `Visit ${shop.name} to see, try and pick the right product with friendly help.`}
      </p>
      <ul className="mt-3 hidden flex-wrap gap-x-5 gap-y-1 text-sm text-gray-700 sm:flex">
        {points.map((t) => (
          <li key={t} className="flex items-center gap-1.5">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-brand-700">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            {t}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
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
    </section>
  );
}

function VisitStrip() {
  const shop = useShopProfile();
  const btn =
    "tap rounded-xl border border-gray-300 bg-white px-4 text-sm font-medium text-gray-800 hover:border-brand-700 hover:text-brand-700";
  return (
    <section
      aria-label="Visit the shop"
      className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-gray-50 p-4 md:flex-row md:items-center md:justify-between md:p-6"
    >
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-gray-900">Visit the shop</h2>
        <p className="mt-1 text-gray-700">{shop.address}</p>
        <p className="text-sm text-gray-600">{shop.hours}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={`tel:${shop.phone}`} className="btn-primary text-sm">
          Call
        </a>
        <a href={`https://wa.me/${shop.whatsapp}`} target="_blank" rel="noreferrer" className={btn}>
          WhatsApp
        </a>
        <a href={shop.mapUrl} target="_blank" rel="noreferrer" className={btn}>
          Map
        </a>
      </div>
    </section>
  );
}

export function Home() {
  const [cats, setCats] = useState<Category[] | null>(null);
  const [featured, setFeatured] = useState<Product[] | null>(null);
  const [newest, setNewest] = useState<Product[] | null>(null);
  const [deals, setDeals] = useState<Product[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let live = true;
    const list = (v: unknown) => (Array.isArray(v) ? (v as Product[]) : []);
    const fail = () => live && setError(true);
    api
      .get<Category[]>("/api/categories")
      .then((c) => live && setCats(Array.isArray(c) ? c : []))
      .catch(() => {
        fail();
        live && setCats([]);
      });
    api
      .get<Product[]>("/api/products?featured=true&sort=newest&limit=12")
      .then((p) => live && setFeatured(list(p)))
      .catch(() => {
        fail();
        live && setFeatured([]);
      });
    api
      .get<Product[]>("/api/products?sort=newest&limit=12")
      .then((p) => live && setNewest(list(p)))
      .catch(() => {
        fail();
        live && setNewest([]);
      });
    // No discount sort in the API: take the newest 100 and rank by discount here.
    api
      .get<Product[]>("/api/products?sort=newest&limit=100")
      .then(
        (p) =>
          live &&
          setDeals(
            list(p)
              .map((x) => ({ x, pct: discountPercent(x.price, x.mrp) }))
              .filter((d) => d.pct > 0)
              .sort((a, b) => b.pct - a.pct)
              .slice(0, ROW_MAX)
              .map((d) => d.x),
          ),
      )
      .catch(() => {
        fail();
        live && setDeals([]);
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="space-y-8 md:space-y-10">
      {error && (
        <p role="alert" className="card text-center text-red-700">
          Could not load the catalog. Please check your connection and try again.
        </p>
      )}

      <Intro />

      <section aria-label="Categories">
        <Heading>Shop by category</Heading>
        {cats === null ? (
          <div
            role="status"
            aria-label="Loading categories"
            aria-busy="true"
            className="-mx-4 flex gap-3 overflow-hidden px-4 md:mx-0 md:grid md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] md:px-0"
          >
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-[112px] w-[112px] shrink-0 rounded-2xl motion-safe:animate-shimmer md:w-auto" />
            ))}
          </div>
        ) : (
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scroll-padding-inline:1rem] md:mx-0 md:grid md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] md:overflow-visible md:px-0 md:pb-0">
            {cats.map((c) => (
              <Link
                key={c.id}
                to={`/c/${c.slug}`}
                className="flex h-[112px] w-[112px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white p-2 text-center text-sm font-semibold text-gray-800 hover:border-brand-700 md:w-auto"
              >
                <span className="text-brand-700">
                  <CatIcon slug={c.slug} />
                </span>
                <span className="line-clamp-2 leading-tight">{c.name}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="md:[&_.aspect-\[16\/7\]]:aspect-[16/5] lg:[&_.aspect-\[16\/7\]]:aspect-[16/4.5]">
        <OfferCarousel />
      </div>

      <ProductRow title="Featured" label="Featured products" to="/shop?featured=true" items={featured} />
      <ProductRow title="New arrivals" label="New arrivals" to="/shop" items={newest} />
      <ProductRow title="Best deals" label="Best deals" to="/shop" items={deals} />

      <VisitStrip />
    </div>
  );
}
