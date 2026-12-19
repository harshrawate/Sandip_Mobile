import { Route, Routes } from "react-router-dom";
import { RequireRole } from "./auth/RequireRole";
import { PublicLayout } from "./layouts/PublicLayout";
import { AdminHome } from "./pages/AdminHome";
import { AdminLogin } from "./pages/AdminLogin";
import { Category } from "./pages/Category";
import { Home } from "./pages/Home";
import { Product } from "./pages/Product";

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/c/:categorySlug" element={<Category />} />
        <Route path="/search" element={<Category />} />
        <Route path="/p/:slug" element={<Product />} />
      </Route>
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route
        path="/admin"
        element={
          <RequireRole roles={["admin", "employee"]}>
            <AdminHome />
          </RequireRole>
        }
      />
    </Routes>
  );
}
