import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { BottomSheet } from "../components/BottomSheet";
import { SHOP_NAME } from "../shopConfig";

interface Item {
  to: string;
  label: string;
  adminOnly?: boolean;
  end?: boolean;
}

const ITEMS: Item[] = [
  { to: "/admin", label: "Dashboard", end: true },
  { to: "/admin/products", label: "Products" },
  { to: "/admin/bookings", label: "Bookings" },
  { to: "/admin/customers", label: "Customers" },
  { to: "/admin/stock", label: "Stock" },
  { to: "/admin/invoices", label: "Invoices" },
  { to: "/admin/offers", label: "Offers" },
  { to: "/admin/shop-profile", label: "Shop profile", adminOnly: true },
  { to: "/admin/employees", label: "Employees", adminOnly: true },
];

const PRIMARY = ["/admin", "/admin/bookings", "/admin/customers", "/admin/invoices"];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const items = ITEMS.filter((i) => !i.adminOnly || user?.role === "admin");
  const primary = PRIMARY.map((to) => items.find((i) => i.to === to)!);
  const more = items.filter((i) => !PRIMARY.includes(i.to));
  const [moreOpen, setMoreOpen] = useState(false);
  const { pathname } = useLocation();
  const moreActive = more.some((i) => pathname === i.to || pathname.startsWith(`${i.to}/`));

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="hidden md:flex md:w-56 md:flex-col md:border-r md:bg-white">
        <div className="p-4 text-lg font-semibold">Admin</div>
        <nav aria-label="Side menu" className="flex flex-1 flex-col gap-1 p-2">
          {items.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              end={i.end}
              className={({ isActive }) =>
                `flex min-h-[44px] items-center rounded-lg px-3 text-base ${isActive ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-gray-100"}`
              }
            >
              {i.label}
            </NavLink>
          ))}
        </nav>
        <button onClick={logout} className="m-2 min-h-[44px] rounded-lg border px-3 text-left text-base">
          Log out
        </button>
      </aside>

      <header className="flex items-center justify-between border-b bg-white px-4 md:hidden">
        <span className="font-semibold">{SHOP_NAME}</span>
        <button onClick={logout} className="min-h-[44px] px-2 text-base">
          Log out
        </button>
      </header>

      <main className="min-w-0 flex-1 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
        <Outlet />
      </main>

      <nav
        aria-label="Tab bar"
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {primary.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            end={i.end}
            className={({ isActive }) =>
              `flex min-h-[48px] items-center justify-center px-1 text-center text-xs ${isActive ? "font-semibold text-gray-900" : "text-gray-500"}`
            }
          >
            {i.label}
          </NavLink>
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-current={moreActive ? "page" : undefined}
          onClick={() => setMoreOpen(true)}
          className={`flex min-h-[48px] items-center justify-center px-1 text-xs ${moreActive ? "font-semibold text-gray-900" : "text-gray-500"}`}
        >
          More
        </button>
      </nav>
      {moreOpen && (
        <BottomSheet title="More" onClose={() => setMoreOpen(false)}>
          <ul className="flex flex-col">
            {more.map((i) => (
              <li key={i.to}>
                <NavLink
                  to={i.to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-[48px] items-center rounded-lg px-3 text-base ${isActive ? "bg-gray-900 text-white" : "text-gray-800"}`
                  }
                >
                  {i.label}
                </NavLink>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => { setMoreOpen(false); logout(); }}
                className="flex min-h-[48px] w-full items-center rounded-lg px-3 text-left text-base text-red-700"
              >
                Log out
              </button>
            </li>
          </ul>
        </BottomSheet>
      )}
    </div>
  );
}
