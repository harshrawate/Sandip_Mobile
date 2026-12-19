import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { PageLoader } from "../components/Loader";
import { useAuth, type Role } from "./AuthContext";

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader delay={0} />;
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  if (!roles.includes(user.role)) {
    return (
      <div className="p-6 text-center">
        <h1 className="text-xl font-semibold">Not allowed</h1>
        <p className="mt-2 text-gray-600">You do not have access to this page.</p>
      </div>
    );
  }
  return <>{children}</>;
}
