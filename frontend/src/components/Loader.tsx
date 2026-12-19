import { useDelayedFlag } from "../lib/useDelayedFlag";

type Size = "sm" | "md" | "lg";
const SIZE: Record<Size, string> = {
  sm: "h-4 w-4 border-2",
  md: "h-6 w-6 border-[3px]",
  lg: "h-10 w-10 border-4",
};

const SK = "skeleton motion-safe:animate-shimmer";

function Ring({ size }: { size: Size }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full border-brand-200 border-t-brand-600 motion-safe:animate-spin motion-reduce:animate-none ${SIZE[size]}`}
    />
  );
}

/** Brand-green ring spinner. CSS only; stops spinning under prefers-reduced-motion. */
export function Spinner({ size = "md", label = "Loading" }: { size?: Size; label?: string }) {
  return (
    <span role="status" aria-label={label} className="inline-flex items-center justify-center">
      <Ring size={size} />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Whole-page wait. Keeps a tall empty box for the first 150 ms so the footer does not jump. */
export function PageLoader({ delay = 150 }: { delay?: number }) {
  const show = useDelayedFlag(true, delay);
  return (
    <div className="flex min-h-[60vh] items-center justify-center" aria-busy="true">
      {show && <Spinner size="lg" />}
    </div>
  );
}

/** Small spinner plus text for a section that is refreshing. */
export function InlineLoader({ label = "Loading", delay = 150 }: { label?: string; delay?: number }) {
  const show = useDelayedFlag(true, delay);
  if (!show) return null;
  return (
    <div role="status" className="flex items-center gap-2 py-2 text-sm text-gray-600">
      <Ring size="sm" />
      <span>{label}</span>
    </div>
  );
}

/** Tiny spinner inside a button. The parent button must set `disabled` and `aria-busy="true"` while busy. */
export function ButtonSpinner() {
  return (
    <span
      aria-hidden="true"
      className="mr-2 inline-block h-4 w-4 shrink-0 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin motion-reduce:animate-none"
    />
  );
}

/** Product-card shaped shimmer; same aspect ratio as ProductCard. */
export function SkeletonCard() {
  return (
    <div data-testid="skeleton-card" aria-hidden="true" className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className={`${SK} aspect-square w-full`} />
      <div className="space-y-2 p-3">
        <div className={`${SK} h-3 w-1/2 rounded`} />
        <div className={`${SK} h-4 w-full rounded`} />
        <div className={`${SK} h-4 w-1/3 rounded`} />
      </div>
    </div>
  );
}

/** Admin list row shimmer. */
export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <ul role="status" aria-label="Loading" aria-busy="true" className="divide-y rounded-xl border bg-white">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} data-testid="skeleton-row" className="flex items-center gap-3 p-3">
          <div className={`${SK} h-12 w-12 shrink-0 rounded-lg`} />
          <div className="min-w-0 flex-1 space-y-2">
            <div className={`${SK} h-4 w-2/3 rounded`} />
            <div className={`${SK} h-3 w-1/3 rounded`} />
          </div>
        </li>
      ))}
    </ul>
  );
}
