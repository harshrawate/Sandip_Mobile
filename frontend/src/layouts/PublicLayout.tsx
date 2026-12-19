import { Outlet, useLocation } from "react-router-dom";
import { Footer } from "../components/Footer";
import { Navbar } from "../components/Navbar";

export function PublicLayout() {
  const { pathname } = useLocation();
  // Product pages have a fixed bottom action bar: keep the footer clear of it.
  const hasBar = pathname.startsWith("/p/");
  return (
    <div className={`flex min-h-screen flex-col ${hasBar ? "pb-24" : ""}`}>
      <Navbar />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-4">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
