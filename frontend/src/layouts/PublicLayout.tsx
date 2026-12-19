import { Link, Outlet } from "react-router-dom";
import { SHOP_NAME } from "../shopConfig";

export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center px-4 py-2">
          <Link to="/" className="tap text-lg font-bold text-brand-700">
            {SHOP_NAME}
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-4">
        <Outlet />
      </main>
    </div>
  );
}
