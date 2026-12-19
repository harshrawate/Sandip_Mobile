import { useState, type FormEvent } from "react";
import { ApiError, api } from "../api/client";
import { normalizePhone } from "../lib/format";
import { useShopProfile } from "../shopProfile";
import { BottomSheet } from "./BottomSheet";
import { ButtonSpinner } from "./Loader";

interface Props {
  productId?: number;
  onClose: () => void;
}

function friendlyError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 429) return "Too many tries, please call us.";
    if (e.status === 404) return "Sorry, this product is no longer available. Please call us.";
    return "Something went wrong. Please try again or call us.";
  }
  return "Could not connect. Check your internet and try again, or call us.";
}

export function BookVisitSheet({ productId, onClose }: Props) {
  const shop = useShopProfile();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (normalizePhone(phone) === null) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const body: Record<string, unknown> = { name: name.trim(), phone, website };
      if (productId !== undefined) body.product_id = productId;
      await api.post("/api/bookings", body);
      setDone(true);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <BottomSheet title="Visit booked" onClose={onClose}>
        <p className="mb-3 text-gray-700">Thank you! We will call you shortly to confirm. Visit us at:</p>
        <div className="card mb-4 space-y-1">
          <p className="font-medium">{shop.address}</p>
          <p className="text-sm text-gray-600">{shop.hours}</p>
          <a href={shop.mapUrl} target="_blank" rel="noreferrer" className="tap text-brand-700 underline">
            Open in maps
          </a>
        </div>
        <button type="button" className="btn-primary w-full" onClick={onClose}>
          Done
        </button>
      </BottomSheet>
    );
  }

  return (
    <BottomSheet title="Book shop visit" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Your name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            autoComplete="name"
            className="min-h-tap w-full rounded-xl border border-gray-300 px-3"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Mobile number</span>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            className="min-h-tap w-full rounded-xl border border-gray-300 px-3"
          />
        </label>
        <input
          name="website"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          aria-hidden="true"
          tabIndex={-1}
          autoComplete="off"
          style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
        />
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} aria-busy={busy} className="btn-primary w-full disabled:opacity-60">
          {busy && <ButtonSpinner />}
          {busy ? "Sending..." : "Confirm visit"}
        </button>
      </form>
    </BottomSheet>
  );
}
