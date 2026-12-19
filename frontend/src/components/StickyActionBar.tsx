import { useShopProfile } from "../shopProfile";

interface Props {
  onBook: () => void;
  productName?: string;
}

export function StickyActionBar({ onBook, productName }: Props) {
  const shop = useShopProfile();
  const text = productName ? `Hi, I am interested in ${productName}` : "Hi, I have a question";
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-2px_8px_rgba(0,0,0,0.06)]">
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-2 min-[360px]:grid-cols-2">
        <button type="button" onClick={onBook} className="btn-primary">
          Book shop visit
        </button>
        <div className="grid grid-cols-2 gap-2">
          <a
            href={`tel:${shop.phone}`}
            aria-label="Call us"
            className="tap rounded-xl border border-brand-600 text-sm font-medium text-brand-700"
          >
            Call
          </a>
          <a
            href={`https://wa.me/${shop.whatsapp}?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noreferrer"
            aria-label="WhatsApp us"
            className="tap rounded-xl border border-brand-600 text-sm font-medium text-brand-700"
          >
            WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
