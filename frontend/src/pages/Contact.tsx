import { useShopProfile } from "../shopProfile";

const btn = "tap w-full rounded-xl px-4 font-medium";

export function Contact() {
  const shop = useShopProfile();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Contact Us</h1>
      <section className="card space-y-1">
        <h2 className="font-bold">Address</h2>
        <p>{shop.address}</p>
        <h2 className="pt-2 font-bold">Opening hours</h2>
        <p>{shop.hours}</p>
      </section>
      <div className="grid gap-3 sm:grid-cols-3">
        <a href={`tel:${shop.phone}`} className={`${btn} bg-brand-700 text-white hover:bg-brand-800`}>
          Call {shop.phoneDisplay}
        </a>
        <a
          href={`https://wa.me/${shop.whatsapp}`}
          target="_blank"
          rel="noreferrer"
          className={`${btn} border border-brand-600 text-brand-700`}
        >
          WhatsApp us
        </a>
        <a href={shop.mapUrl} target="_blank" rel="noreferrer" className={`${btn} border border-brand-600 text-brand-700`}>
          Get directions
        </a>
      </div>
    </div>
  );
}
