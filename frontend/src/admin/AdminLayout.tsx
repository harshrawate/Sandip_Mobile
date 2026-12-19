import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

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
  { to: "/admin/employees", label: "Employees", adminOnly: true },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const items = ITEMS.filter((i) => !i.adminOnly || user?.role === "admin");

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden md:flex md:w-56 md:flex-col md:border-r md:bg-white">
        <div className="p-4 text-lg font-semibold">Admin</div>
        <nav aria-label="Side menu" className="flex flex-1 flex-col gap-1 p-2">
          {items.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              end={i.end}
              className={({ isActive }) =>
                `rounded-lg px-3 py-3 text-base ${isActive ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-gray-100"}`
              }
            >
              {i.label}
            </NavLink>
          ))}
        </nav>
        <button onClick={logout} className="m-2 rounded-lg border px-3 py-3 text-left text-base">
          Log out
        </button>
      </aside>

      <main className="min-w-0 flex-1 pb-20 md:pb-0">
        <Outlet />
      </main>

      <nav
        aria-label="Tab bar"
        className="fixed inset-x-0 bottom-0 z-10 flex overflow-x-auto border-t bg-white md:hidden"
      >
        {items.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            end={i.end}
            className={({ isActive }) =>
              `flex-1 whitespace-nowrap px-3 py-3 text-center text-xs ${isActive ? "font-semibold text-gray-900" : "text-gray-500"}`
            }
          >
            {i.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
