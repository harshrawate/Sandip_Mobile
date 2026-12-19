import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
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
  const navigate = useNavigate();
  const [q, setQ] = useState("");

  function search(e: FormEvent) {
    e.preventDefault();
    const term = q.trim();
    setOpen(false);
    navigate(term ? `/shop?q=${encodeURIComponent(term)}` : "/shop");
  }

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
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-3 px-4 lg:flex-nowrap lg:gap-x-4 lg:py-2">
        <Link to="/" className="tap -ml-1 mr-auto truncate rounded-lg px-1 text-lg font-bold text-gray-900 lg:mr-0">
          {shop.name}
        </Link>
        <form
          onSubmit={search}
          role="search"
          className="order-last flex w-full pb-2 lg:order-none lg:max-w-sm lg:flex-1 lg:pb-0 lg:ml-2"
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            type="search"
            enterKeyHint="search"
            aria-label="Search products"
            placeholder="Search mobiles, accessories..."
            className="min-h-tap w-full min-w-0 rounded-xl border border-gray-300 bg-gray-50 px-4 text-base placeholder:text-gray-500 focus:border-brand-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-200"
          />
        </form>
        <nav
          id="main-menu"
          aria-label="Main"
          className={`${open ? "block" : "hidden"} absolute inset-x-0 top-full border-b border-gray-200 bg-white px-4 pb-2 shadow-md lg:static lg:ml-auto lg:block lg:border-0 lg:p-0 lg:shadow-none`}
        >
          <ul className="flex flex-col lg:flex-row lg:gap-1">
            {LINKS.map((l) => (
              <li key={l.to}>
                <Link
                  to={l.to}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(l.to) ? "page" : undefined}
                  className={`tap w-full justify-start rounded-lg px-3 font-medium lg:w-auto ${
                    isActive(l.to)
                      ? "bg-brand-50 text-brand-700 lg:bg-transparent lg:shadow-[inset_0_-2px_0_0_#15803d]"
                      : "text-gray-700 hover:text-brand-700"
                  }`}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <a
          href={`tel:${shop.phone}`}
          aria-label="Call us"
          className="tap gap-2 rounded-xl bg-brand-700 font-medium text-white hover:bg-brand-800 md:px-4"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
          </svg>
          <span className="hidden md:inline">Call</span>
        </a>
        <button
          ref={btnRef}
          type="button"
          aria-label="Menu"
          aria-expanded={open}
          aria-controls="main-menu"
          onClick={() => setOpen((o) => !o)}
          className="tap rounded-xl border border-gray-300 lg:hidden"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
          </svg>
        </button>
      </div>
    </header>
  );
}
