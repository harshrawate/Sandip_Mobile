import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { PageLoader } from "../components/Loader";
import { useAuth, type Role } from "./AuthContext";

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, loading, restoreFailed, retry } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader delay={0} />;
  if (!user && restoreFailed) {
    return (
      <div className="p-6 text-center">
        <p role="alert">Could not reach the server. Your login is kept.</p>
        <button className="mt-3 min-h-[44px] rounded-lg bg-gray-900 px-5 text-white" onClick={retry}>Retry</button>
      </div>
    );
  }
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
