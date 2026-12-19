import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useShopProfile } from "../shopProfile";

const LINKS = [
  { to: "/", label: "Home" },
  { to: "/shop", label: "Shop" },
  { to: "/about", label: "About Us" },
  { to: "/contact", label: "Contact Us" },
];

// Shop is also highlighted for category pages (/c/*), but not for /p/* or /search.
function shopActive(pathname: string) {
  return pathname === "/shop" || pathname.startsWith("/shop/") || pathname.startsWith("/c/");
}

export function Navbar() {
  const shop = useShopProfile();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const btnRef = useRef<HTMLButtonElement>(null);

  const isActive = (to: string) =>
    to === "/" ? pathname === "/" : to === "/shop" ? shopActive(pathname) : pathname === to || pathname.startsWith(`${to}/`);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      btnRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-30 border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between px-4">
        <Link to="/" className="tap text-lg font-bold text-brand-700">
          {shop.name}
        </Link>
        <button
          ref={btnRef}
          type="button"
          aria-label="Menu"
          aria-expanded={open}
          aria-controls="main-menu"
          onClick={() => setOpen((o) => !o)}
          className="tap rounded-xl border border-gray-300 md:hidden"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
          </svg>
        </button>
        <nav
          id="main-menu"
          aria-label="Main"
          className={`${open ? "block" : "hidden"} absolute inset-x-0 top-full border-b border-gray-200 bg-white px-4 pb-2 md:static md:block md:border-0 md:p-0`}
        >
          <ul className="flex flex-col md:flex-row md:gap-1">
            {LINKS.map((l) => (
              <li key={l.to}>
                <Link
                  to={l.to}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(l.to) ? "page" : undefined}
                  className={`tap w-full justify-start rounded-lg px-3 font-medium md:w-auto ${
                    isActive(l.to)
                      ? "bg-brand-50 text-brand-700 md:rounded-none md:border-b-2 md:border-brand-600 md:bg-transparent"
                      : "text-gray-700 hover:text-brand-700"
                  }`}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
