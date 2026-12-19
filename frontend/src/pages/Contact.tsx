import {
  SHOP_ADDRESS,
  SHOP_HOURS,
  SHOP_MAP_URL,
  SHOP_PHONE,
  SHOP_PHONE_DISPLAY,
  SHOP_WHATSAPP,
} from "../shopConfig";

const btn = "tap w-full rounded-xl px-4 font-medium";

export function Contact() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Contact Us</h1>
      <section className="card space-y-1">
        <h2 className="font-bold">Address</h2>
        <p>{SHOP_ADDRESS}</p>
        <h2 className="pt-2 font-bold">Opening hours</h2>
        <p>{SHOP_HOURS}</p>
      </section>
      <div className="grid gap-3 sm:grid-cols-3">
        <a href={`tel:${SHOP_PHONE}`} className={`${btn} bg-brand-600 text-white hover:bg-brand-700`}>
          Call {SHOP_PHONE_DISPLAY}
        </a>
        <a
          href={`https://wa.me/${SHOP_WHATSAPP}`}
          target="_blank"
          rel="noreferrer"
          className={`${btn} border border-brand-600 text-brand-700`}
        >
          WhatsApp us
        </a>
        <a href={SHOP_MAP_URL} target="_blank" rel="noreferrer" className={`${btn} border border-brand-600 text-brand-700`}>
          Get directions
        </a>
      </div>
    </div>
  );
}
