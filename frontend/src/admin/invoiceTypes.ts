export interface InvoiceItem {
  id: number;
  description: string;
  quantity: number;
  unit_price: string;
  tax_rate: string;
  line_subtotal: string;
  line_tax: string;
  position: number;
}

export interface InvoiceSummary {
  id: number;
  number: string;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  date: string;
  subtotal: string;
  discount: string;
  tax_total: string;
  total: string;
  amount_paid: string;
  add_remainder_to_dues: boolean;
  dues_added: string;
  status: "active" | "cancelled";
  created_by: number | null;
  created_at: string;
  cancelled_at: string | null;
}

export interface InvoiceDetailData extends InvoiceSummary {
  customer_address: string;
  items: InvoiceItem[];
}

/** YYYY-MM-DD -> 19 Dec 2026 without going through a UTC Date. */
export function showDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
  return `${d} ${mon} ${y}`;
}
