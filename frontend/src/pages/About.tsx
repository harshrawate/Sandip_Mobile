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
  const btn = "tap w-full rounded-xl px-4 font-medium sm:w-auto";
  return (
    <section aria-label="Owner" data-testid="owner-card" className="card flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left">
      {owner.photoUrl ? (
        <img src={owner.photoUrl} alt={owner.name} width={112} height={112} className="h-28 w-28 shrink-0 rounded-full object-cover" />
      ) : (
        <div
          data-testid="owner-initials"
          aria-hidden="true"
          className="flex h-28 w-28 shrink-0 items-center justify-center rounded-full bg-brand-100 text-3xl font-bold text-brand-700"
        >
          {initials(owner.name)}
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <h2 className="text-lg font-bold">{owner.name}</h2>
          <p className="text-sm text-gray-600">{owner.role}</p>
        </div>
        {owner.message && <p className="whitespace-pre-line break-words">{owner.message}</p>}
        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <a href={`tel:${phone}`} aria-label={`Call ${owner.name}`} className={`${btn} bg-brand-600 text-white hover:bg-brand-700`}>
            Call
          </a>
          <a
            href={`https://wa.me/${whatsapp}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`WhatsApp ${owner.name}`}
            className={`${btn} border border-brand-600 text-brand-700`}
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
    <div className="space-y-4">
      <h1 className="text-xl font-bold">About {shop.name}</h1>
      {shop.tagline && <p className="text-gray-600">{shop.tagline}</p>}
      <p className="whitespace-pre-line">{shop.aboutText}</p>
      {shop.owner && <OwnerCard owner={shop.owner} phone={shop.phone} whatsapp={shop.whatsapp} />}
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
