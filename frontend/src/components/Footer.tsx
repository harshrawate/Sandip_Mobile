import { Link } from "react-router-dom";
import {
  SHOP_ADDRESS,
  SHOP_HOURS,
  SHOP_MAP_URL,
  SHOP_NAME,
  SHOP_PHONE,
  SHOP_PHONE_DISPLAY,
  SHOP_WHATSAPP,
} from "../shopConfig";

const LINKS = [
  { to: "/", label: "Home" },
  { to: "/shop", label: "Shop" },
  { to: "/about", label: "About Us" },
  { to: "/contact", label: "Contact Us" },
];

export function Footer() {
  return (
    <footer className="mt-8 border-t border-gray-200 bg-gray-50 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-8 md:grid-cols-3">
        <div className="space-y-1">
          <p className="text-lg font-bold text-brand-700">{SHOP_NAME}</p>
          <p>{SHOP_ADDRESS}</p>
          <p className="text-sm text-gray-600">{SHOP_HOURS}</p>
        </div>
        <div className="flex flex-col items-start">
          <a href={`tel:${SHOP_PHONE}`} aria-label="Call us" className="tap text-brand-700 underline">
            Call {SHOP_PHONE_DISPLAY}
          </a>
          <a
            href={`https://wa.me/${SHOP_WHATSAPP}`}
            target="_blank"
            rel="noreferrer"
            aria-label="WhatsApp us"
            className="tap text-brand-700 underline"
          >
            WhatsApp us
          </a>
          <a href={SHOP_MAP_URL} target="_blank" rel="noreferrer" className="tap text-brand-700 underline">
            Get directions
          </a>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-col items-start">
            {LINKS.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="tap text-gray-700 hover:text-brand-700">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
