import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { errorMessage } from "../lib/errors";
import { useAuth } from "../auth/AuthContext";
import { ButtonSpinner, InlineLoader } from "../components/Loader";
import { useShopProfile } from "../shopProfile";
import { formatINR } from "../lib/format";
import { balanceDue, StatusBadge } from "./Invoices";
import { showDate, type InvoiceDetailData } from "./invoiceTypes";

const m = (v: string) => formatINR(v, 2);

export function InvoiceDetail() {
  const { name: shopName } = useShopProfile();
  const { id } = useParams();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [inv, setInv] = useState<InvoiceDetailData | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setInv(null);
    setError("");
    setNotice("");
    setShareFailed(false);
    setConfirming(false);
    api.get<InvoiceDetailData>(`/api/admin/invoices/${id}`)
      .then((d) => { if (!cancelled) setInv(d); })
      .catch((e) => { if (!cancelled) setError(e instanceof ApiError && e.status === 404 ? "Invoice not found." : "Could not load the invoice."); });
    return () => { cancelled = true; };
  }, [id]);

  if (error && !inv) return <div className="p-4"><p role="alert" className="text-red-600">{error}</p><Link to="/admin/invoices" className="underline">Back to invoices</Link></div>;
  if (!inv) return <div className="p-4"><InlineLoader label="Loading invoice" /></div>;

  const pdfPath = `/api/admin/invoices/${inv.id}/pdf`;
  const balance = balanceDue(inv.total, inv.amount_paid);
  const cancelled = inv.status === "cancelled";
  // The backend always stores customer phones as 10 digits (normalize_phone), so prefix the India code.
  const phone = `91${inv.customer_phone}`;
  const text = `Invoice ${inv.number} from ${shopName}: total ${m(inv.total)}, paid ${m(inv.amount_paid)}, balance due ${m(balance)}. Thank you!`;
  const waHref = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function download() {
    if (pdfBusy) return;
    setPdfBusy(true);
    setError("");
    try {
      const url = URL.createObjectURL(await api.getBlob(pdfPath));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${inv!.number}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch {
      setError("Could not download the PDF.");
    }
    setPdfBusy(false);
  }

  async function share() {
    if (shareBusy) return;
    setShareBusy(true);
    setShareFailed(false);
    setError("");
    try {
      const file = new File([await api.getBlob(pdfPath)], `${inv!.number}.pdf`, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: inv!.number, text });
      else await navigator.share({ title: inv!.number, text });
    } catch (e) {
      // No window.open here: after an await, popup blockers would swallow it. Show a real link instead.
      if (!(e instanceof DOMException && e.name === "AbortError")) setShareFailed(true);
    }
    setShareBusy(false);
  }

  async function cancel() {
    if (cancelling) return;
    setCancelling(true);
    setError("");
    try {
      setInv(await api.post<InvoiceDetailData>(`/api/admin/invoices/${inv!.id}/cancel`));
      setConfirming(false);
      setNotice("Invoice cancelled.");
    } catch (e) {
      setError(errorMessage(e, "Could not cancel the invoice."));
    }
    setCancelling(false);
  }

  const btn = "inline-flex min-h-[48px] items-center justify-center rounded-lg border px-5 font-medium disabled:opacity-50";
  return (
    <div className="mx-auto max-w-3xl p-4">
      <Link to="/admin/invoices" className="inline-flex min-h-[44px] items-center text-blue-700 underline">All invoices</Link>
      <div className="relative rounded-xl border bg-white p-4">
        {cancelled && <div className="mb-2 rounded-lg bg-red-100 p-2 text-center text-lg font-bold tracking-widest text-red-800">CANCELLED</div>}
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold">{inv.number}</h1>
            <div className="text-sm text-gray-600">{showDate(inv.date)}</div>
          </div>
          <StatusBadge status={inv.status} />
        </div>
        <div className="mt-3">
          <div className="font-medium">{inv.customer_name}</div>
          <div className="text-sm text-gray-600">{inv.customer_phone}</div>
          {inv.customer_address && <div className="text-sm text-gray-600">{inv.customer_address}</div>}
        </div>
        <ul className="mt-3 divide-y">
          {inv.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-2 py-2">
              <div className="min-w-0">
                <div className="break-words">{i.description}</div>
                <div className="text-sm text-gray-600">{i.quantity} x {m(i.unit_price)}{Number(i.tax_rate) > 0 && ` + ${Number(i.tax_rate)}% GST`}</div>
              </div>
              <div className="shrink-0">{m(i.line_subtotal)}</div>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 border-t pt-3">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{m(inv.subtotal)}</dd></div>
          {Number(inv.tax_total) > 0 && <div className="flex justify-between"><dt>GST</dt><dd>{m(inv.tax_total)}</dd></div>}
          {Number(inv.discount) > 0 && <div className="flex justify-between"><dt>Discount (after tax)</dt><dd>-{m(inv.discount)}</dd></div>}
          <div className="flex justify-between text-lg font-semibold"><dt>Total</dt><dd>{m(inv.total)}</dd></div>
          <div className="flex justify-between"><dt>Paid</dt><dd>{m(inv.amount_paid)}</dd></div>
          <div className="flex justify-between font-medium"><dt>Balance due</dt><dd>{m(balance)}</dd></div>
          {Number(inv.dues_added) > 0 && <div className="text-sm text-gray-600">{m(inv.dues_added)} was added to the customer&apos;s dues.</div>}
        </dl>
      </div>

      {error && <p role="alert" className="mt-3 text-red-600">{error}</p>}
      {shareFailed && (
        <p role="status" className="mt-3">
          Could not open the share sheet.{" "}
          <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center text-blue-700 underline">Share on WhatsApp</a>
        </p>
      )}
      {notice && <p role="status" className="mt-3 text-green-700">{notice}</p>}

      <div className="mt-4 flex flex-wrap gap-2">
        <button className={`${btn} bg-gray-900 text-white`} onClick={download} disabled={pdfBusy} aria-busy={pdfBusy}>{pdfBusy && <ButtonSpinner />}Download PDF</button>
        {canShare ? (
          <button className={btn} onClick={share} disabled={shareBusy} aria-busy={shareBusy}>{shareBusy && <ButtonSpinner />}Share</button>
        ) : (
          <a className={btn} href={waHref} target="_blank" rel="noopener noreferrer">Share</a>
        )}
        {isAdmin && !cancelled && !confirming && (
          <button className={`${btn} border-red-300 text-red-700`} onClick={() => setConfirming(true)}>Cancel invoice</button>
        )}
      </div>

      {confirming && (
        <div role="alertdialog" aria-label="Confirm cancel" className="mt-3 rounded-lg border bg-yellow-50 p-3">
          <p className="mb-2">
            Cancel {inv.number}? This cannot be undone.
            {Number(inv.dues_added) > 0 ? ` It will reduce the customer's dues by ${m(inv.dues_added)}, the amount this invoice added (dues never go below 0).` : " It did not add anything to the customer's dues."}
          </p>
          <div className="flex gap-2">
            <button disabled={cancelling} aria-busy={cancelling} className="min-h-[44px] rounded-lg bg-red-700 px-4 text-white disabled:opacity-50" onClick={cancel}>{cancelling && <ButtonSpinner />}Yes, cancel invoice</button>
            <button className="min-h-[44px] rounded-lg border px-4" disabled={cancelling} onClick={() => setConfirming(false)}>Keep invoice</button>
          </div>
        </div>
      )}
    </div>
  );
}
