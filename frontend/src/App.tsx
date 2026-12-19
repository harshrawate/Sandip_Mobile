import { Route, Routes } from "react-router-dom";
import { RequireRole } from "./auth/RequireRole";
import { PublicLayout } from "./layouts/PublicLayout";
import { AdminHome } from "./pages/AdminHome";
import { AdminLogin } from "./pages/AdminLogin";
import { Home } from "./pages/Home";

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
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
