import { lazy, Suspense, type ReactNode } from "react";
import { Route, Routes } from "react-router-dom";
import { RequireRole } from "./auth/RequireRole";
import { PageLoader } from "./components/Loader";
import { PublicLayout } from "./layouts/PublicLayout";
import { About } from "./pages/About";
import { Category } from "./pages/Category";
import { Contact } from "./pages/Contact";
import { Home } from "./pages/Home";
import { Product } from "./pages/Product";
import { Shop } from "./pages/Shop";

// Admin screens load on demand so the public bundle stays small.
const AdminLayout = lazy(() => import("./admin/AdminLayout").then((m) => ({ default: m.AdminLayout })));
const Bookings = lazy(() => import("./admin/Bookings").then((m) => ({ default: m.Bookings })));
const Customers = lazy(() => import("./admin/Customers").then((m) => ({ default: m.Customers })));
const Dashboard = lazy(() => import("./admin/Dashboard").then((m) => ({ default: m.Dashboard })));
const Employees = lazy(() => import("./admin/Employees").then((m) => ({ default: m.Employees })));
const InvoiceDetail = lazy(() => import("./admin/InvoiceDetail").then((m) => ({ default: m.InvoiceDetail })));
const InvoiceForm = lazy(() => import("./admin/InvoiceForm").then((m) => ({ default: m.InvoiceForm })));
const Invoices = lazy(() => import("./admin/Invoices").then((m) => ({ default: m.Invoices })));
const Login = lazy(() => import("./admin/Login").then((m) => ({ default: m.Login })));
const Offers = lazy(() => import("./admin/Offers").then((m) => ({ default: m.Offers })));
const ShopProfileAdmin = lazy(() => import("./admin/ShopProfileAdmin").then((m) => ({ default: m.ShopProfileAdmin })));
const Products = lazy(() => import("./admin/Products").then((m) => ({ default: m.Products })));
const Stock = lazy(() => import("./admin/Stock").then((m) => ({ default: m.Stock })));

const Wait = ({ children }: { children: ReactNode }) => <Suspense fallback={<PageLoader />}>{children}</Suspense>;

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
      <Route
        path="/admin/login"
        element={
          <Wait>
            <Login />
          </Wait>
        }
      />
      <Route
        path="/admin"
        element={
          <RequireRole roles={["admin", "employee"]}>
            <Wait>
              <AdminLayout />
            </Wait>
          </RequireRole>
        }
      >
        <Route index element={<Wait><Dashboard /></Wait>} />
        <Route path="products" element={<Wait><Products /></Wait>} />
        <Route path="bookings" element={<Wait><Bookings /></Wait>} />
        <Route path="customers" element={<Wait><Customers /></Wait>} />
        <Route path="offers" element={<Wait><Offers /></Wait>} />
        <Route
          path="shop-profile"
          element={
            <RequireRole roles={["admin"]}>
              <Wait>
                <ShopProfileAdmin />
              </Wait>
            </RequireRole>
          }
        />
        <Route path="stock" element={<Wait><Stock /></Wait>} />
        <Route path="invoices" element={<Wait><Invoices /></Wait>} />
        <Route path="invoices/new" element={<Wait><InvoiceForm /></Wait>} />
        <Route path="invoices/:id" element={<Wait><InvoiceDetail /></Wait>} />
        <Route
          path="employees"
          element={
            <RequireRole roles={["admin"]}>
              <Wait>
                <Employees />
              </Wait>
            </RequireRole>
          }
        />
      </Route>
    </Routes>
  );
}
