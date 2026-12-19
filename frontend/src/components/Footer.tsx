import { Link } from "react-router-dom";
import { useShopProfile } from "../shopProfile";

const LINKS = [
  { to: "/", label: "Home" },
  { to: "/shop", label: "Shop" },
  { to: "/about", label: "About Us" },
  { to: "/contact", label: "Contact Us" },
];

const link = "tap -ml-3 justify-start px-3 text-gray-700 hover:text-brand-700";
const head = "mb-1 text-sm font-semibold uppercase tracking-wide text-gray-500";

export function Footer() {
  const shop = useShopProfile();
  return (
    <footer className="mt-12 border-t border-gray-200 bg-gray-50 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-4 py-10 md:grid-cols-3">
        <div className="space-y-2">
          <p className="text-lg font-bold text-gray-900">{shop.name}</p>
          <p className="text-gray-700">{shop.address}</p>
          <p className="text-sm text-gray-600">{shop.hours}</p>
        </div>
        <div className="flex flex-col items-start">
          <p className={head}>Contact</p>
          <a href={`tel:${shop.phone}`} aria-label="Call us" className={link}>
            Call {shop.phoneDisplay}
          </a>
          <a
            href={`https://wa.me/${shop.whatsapp}`}
            target="_blank"
            rel="noreferrer"
            aria-label="WhatsApp us"
            className={link}
          >
            WhatsApp us
          </a>
          <a href={shop.mapUrl} target="_blank" rel="noreferrer" className={link}>
            Get directions
          </a>
        </div>
        <nav aria-label="Footer">
          <p className={head}>Quick links</p>
          <ul className="flex flex-col items-start">
            {LINKS.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className={link}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-gray-200">
        <p className="mx-auto max-w-[1200px] px-4 py-4 text-sm text-gray-500">
          &copy; {new Date().getFullYear()} {shop.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
