import { Route, Routes } from "react-router-dom";
import { AdminLayout } from "./admin/AdminLayout";
import { ComingSoon } from "./admin/ComingSoon";
import { Bookings } from "./admin/Bookings";
import { Customers } from "./admin/Customers";
import { Dashboard } from "./admin/Dashboard";
import { Employees } from "./admin/Employees";
import { Login } from "./admin/Login";
import { Products } from "./admin/Products";
import { Stock } from "./admin/Stock";
import { RequireRole } from "./auth/RequireRole";
import { PublicLayout } from "./layouts/PublicLayout";
import { About } from "./pages/About";
import { Category } from "./pages/Category";
import { Contact } from "./pages/Contact";
import { Home } from "./pages/Home";
import { Product } from "./pages/Product";
import { Shop } from "./pages/Shop";

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/c/:categorySlug" element={<Category />} />
        <Route path="/search" element={<Category />} />
        <Route path="/p/:slug" element={<Product />} />
      </Route>
      <Route path="/admin/login" element={<Login />} />
      <Route
        path="/admin"
        element={
          <RequireRole roles={["admin", "employee"]}>
            <AdminLayout />
          </RequireRole>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="products" element={<Products />} />
        <Route path="bookings" element={<Bookings />} />
        <Route path="customers" element={<Customers />} />
        <Route path="stock" element={<Stock />} />
        <Route path="invoices" element={<ComingSoon title="Invoices" />} />
        <Route
          path="employees"
          element={
            <RequireRole roles={["admin"]}>
              <Employees />
            </RequireRole>
          }
        />
      </Route>
    </Routes>
  );
}
