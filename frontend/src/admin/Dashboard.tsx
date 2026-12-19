import { useEffect, useState } from "react";
import { api } from "../api/client";
import { SkeletonRows } from "../components/Loader";
import { formatINR } from "../lib/format";

interface LatestBooking {
  id: number;
  name: string;
  phone: string;
  product_name: string | null;
  status: string;
  created_at: string;
}
interface DashboardData {
  new_bookings_today: number;
  bookings_waiting: number;
  total_dues: string;
  stock_in_this_month: string;
  invoices_this_month: string;
  latest_bookings: LatestBooking[];
}

function Card({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border bg-white p-4">
      <div className="text-sm text-gray-600">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}

export function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    api
      .get<DashboardData>("/api/admin/dashboard")
      .then(setData)
      .catch(() => setError(true));
  }, []);

  if (error) return <p className="p-4 text-red-600">Could not load dashboard.</p>;
  if (!data)
    return (
      <div className="p-4">
        <h1 className="mb-4 text-xl font-semibold">Dashboard</h1>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="rounded-xl border bg-white p-4">
              <div className="skeleton h-3 w-2/3 rounded motion-safe:animate-shimmer" />
              <div className="skeleton mt-3 h-7 w-1/2 rounded motion-safe:animate-shimmer" />
            </div>
          ))}
        </div>
        <h2 className="mb-2 mt-6 text-lg font-semibold">Latest bookings</h2>
        <SkeletonRows count={3} />
      </div>
    );

  return (
    <div className="p-4">
      <h1 className="mb-4 text-xl font-semibold">Dashboard</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Card label="New bookings today" value={data.new_bookings_today} />
        <Card label="Bookings waiting" value={data.bookings_waiting} />
        <Card label="Total dues" value={formatINR(data.total_dues)} />
        <Card label="Stock-in this month" value={formatINR(data.stock_in_this_month)} />
        <Card label="Invoices this month" value={formatINR(data.invoices_this_month)} />
      </div>

      <h2 className="mb-2 mt-6 text-lg font-semibold">Latest bookings</h2>
      {data.latest_bookings.length === 0 ? (
        <p className="text-gray-600">No bookings yet.</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-white">
          {data.latest_bookings.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <div className="font-medium">{b.name}</div>
                <div className="truncate text-sm text-gray-600">
                  {b.product_name ?? "No product"} · {b.status}
                </div>
              </div>
              <a href={`tel:${b.phone}`} className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border px-3 text-base">
                {b.phone}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
