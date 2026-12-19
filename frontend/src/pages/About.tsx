import { Link } from "react-router-dom";
import { useShopProfile, type Owner } from "../shopProfile";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

function OwnerCard({ owner, phone, whatsapp }: { owner: Owner; phone: string; whatsapp: string }) {
  const btn = "tap min-h-[52px] w-full rounded-xl px-6 text-lg font-semibold sm:w-auto";
  return (
    <section
      aria-label="Owner"
      data-testid="owner-card"
      className="overflow-hidden rounded-2xl border border-brand-200 bg-brand-50 p-5 shadow-sm md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-center md:gap-8 md:p-8"
    >
      <div className="mx-auto w-[68%] max-w-[320px] md:w-full md:max-w-[420px]">
        {owner.photoUrl ? (
          <img
            src={owner.photoUrl}
            alt={owner.name}
            className="aspect-[4/5] w-full rounded-2xl object-cover shadow-md"
          />
        ) : (
          <div
            data-testid="owner-initials"
            aria-hidden="true"
            className="flex aspect-[4/5] w-full items-center justify-center rounded-2xl bg-brand-100 text-7xl font-bold text-brand-700 md:text-8xl"
          >
            {initials(owner.name)}
          </div>
        )}
      </div>
      <div className="mt-5 min-w-0 space-y-3 md:mt-0">
        <h2 className="break-words text-2xl font-bold md:text-3xl">{owner.name}</h2>
        <span className="inline-block rounded-full bg-brand-600 px-3 py-1 text-sm font-semibold text-white">{owner.role}</span>
        {owner.message && <p className="whitespace-pre-line break-words text-base md:text-lg">{owner.message}</p>}
        <div className="flex flex-col gap-3 pt-2 sm:flex-row">
          <a href={`tel:${phone}`} aria-label={`Call ${owner.name}`} className={`${btn} bg-brand-600 text-white hover:bg-brand-700`}>
            Call
          </a>
          <a
            href={`https://wa.me/${whatsapp}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`WhatsApp ${owner.name}`}
            className={`${btn} border border-brand-600 bg-white text-brand-700`}
          >
            WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}

export function About() {
  const shop = useShopProfile();
  return (
    <div className="space-y-6">
      <section aria-label="About us" className="space-y-2">
        <h1 className="text-xl font-bold">About {shop.name}</h1>
        {shop.tagline && <p className="text-gray-600">{shop.tagline}</p>}
        <p className="max-w-prose whitespace-pre-line">{shop.aboutText}</p>
      </section>
      {shop.owner && (
        <div className="space-y-3">
          <h2 className="text-xl font-bold">Meet the Owner</h2>
          <OwnerCard owner={shop.owner} phone={shop.phone} whatsapp={shop.whatsapp} />
        </div>
      )}
      <section className="card">
        <h2 className="mb-1 font-bold">What we sell</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Mobiles</li>
          <li>Accessories</li>
          <li>Home appliances</li>
        </ul>
      </section>
      <section className="card">
        <h2 className="mb-1 font-bold">Why visit us</h2>
        <p>See the products in person, try them in your hand, and get help from our team before you buy.</p>
      </section>
      <div className="flex flex-wrap gap-2">
        <Link to="/shop" className="btn-primary">Browse the shop</Link>
        <Link to="/contact" className="tap rounded-xl border border-brand-600 px-4 font-medium text-brand-700">Contact us</Link>
      </div>
    </div>
  );
}
