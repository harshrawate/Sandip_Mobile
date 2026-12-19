import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";

export interface Offer {
  id: number;
  title: string;
  image_url: string;
  link_url: string | null;
}

const INTERVAL_MS = 4000;
const SWIPE_PX = 40;
const BOX = "aspect-[16/7] w-full overflow-hidden rounded-xl";

function prefersReducedMotion() {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

// Keyboard focus pauses autoplay; a tap or click that leaves focus behind does not.
function focusVisible(el: HTMLElement) {
  try {
    return el.matches(":focus-visible");
  } catch {
    return true;
  }
}

function Slide({ offer, active, first }: { offer: Offer; active: boolean; first: boolean }) {
  const img = (
    <>
      <img
        src={offer.image_url}
        alt={offer.title}
        loading={first ? "eager" : "lazy"}
        draggable={false}
        className="h-full w-full select-none object-cover"
      />
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-3 pb-2 pt-6 text-sm font-semibold text-white sm:text-base"
      >
        {offer.title}
      </span>
    </>
  );
  const cls = "relative block h-full w-full";
  const link = offer.link_url;
  const internal = !!link && /^\/(?!\/)/.test(link);
  const external = !!link && /^https?:\/\//i.test(link);
  if (!link || (!internal && !external)) return <div className={cls}>{img}</div>;
  const tab = active ? undefined : -1;
  if (internal) {
    return <Link to={link} tabIndex={tab} className={cls}>{img}</Link>;
  }
  return <a href={link} target="_blank" rel="noreferrer noopener" tabIndex={tab} className={cls}>{img}</a>;
}

/** Auto-advancing offers banner for the top of the shop page. Renders nothing when there is nothing to show. */
export function OfferCarousel() {
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [touching, setTouching] = useState(false);
  const [hidden, setHidden] = useState(typeof document !== "undefined" && document.hidden);
  const [reduced] = useState(prefersReducedMotion);
  const startX = useRef<number | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    let live = true;
    api
      .get<Offer[]>("/api/offers")
      .then((o) => live && setOffers(Array.isArray(o) ? o : []))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  const count = offers?.length ?? 0;
  const paused = hover || focus || touching || hidden;
  const go = useCallback((i: number) => setIndex(count ? (i + count) % count : 0), [count]);

  useEffect(() => {
    if (count < 2 || paused || reduced) return;
    const t = setTimeout(() => go(index + 1), INTERVAL_MS);
    return () => clearTimeout(t);
  }, [count, paused, reduced, index, go]);

  if (failed || (offers && offers.length === 0)) return null;
  if (!offers) {
    return (
      <div data-testid="offer-skeleton" aria-hidden="true" className={`${BOX} skeleton mb-4 motion-safe:animate-shimmer`} />
    );
  }

  const swipe = (dx: number) => {
    if (Math.abs(dx) >= SWIPE_PX) {
      dragged.current = true; // the click that follows a drag must not open the link
      go(index + (dx < 0 ? 1 : -1));
    }
  };
  const onTouchStart = (e: TouchEvent) => {
    dragged.current = false;
    startX.current = e.touches[0]?.clientX ?? null;
    setTouching(true);
  };
  const onTouchEnd = (e: TouchEvent) => {
    const x = e.changedTouches[0]?.clientX;
    if (startX.current !== null && x !== undefined) swipe(x - startX.current);
    startX.current = null;
    setTouching(false);
  };

  const arrow =
    "absolute top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-xl shadow md:flex";

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Offers"
      className="relative mb-4"
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHover(false)}
      onFocus={(e) => setFocus(focusVisible(e.target as HTMLElement))}
      onBlur={() => setFocus(false)}
    >
      <div
        className={`${BOX} touch-pan-y bg-gray-100`}
        onClickCapture={(e) => {
          if (dragged.current) {
            e.preventDefault();
            e.stopPropagation();
            dragged.current = false;
          }
        }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={() => {
          startX.current = null;
          setTouching(false);
        }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") {
            dragged.current = false;
            startX.current = e.clientX;
          }
        }}
        onPointerUp={(e) => {
          if (e.pointerType === "mouse" && startX.current !== null) swipe(e.clientX - startX.current);
          if (e.pointerType === "mouse") startX.current = null;
        }}
      >
        <div
          data-testid="offer-track"
          className="flex h-full motion-safe:transition-transform motion-safe:duration-500"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {offers.map((o, i) => (
            <div
              key={o.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={i !== index}
              className="h-full w-full shrink-0"
            >
              <Slide offer={o} active={i === index} first={i === 0} />
            </div>
          ))}
        </div>
      </div>
      {count > 1 && (
        <>
          <button type="button" aria-label="Previous offer" onClick={() => go(index - 1)} className={`${arrow} left-2`}>
            <span aria-hidden="true">&#8249;</span>
          </button>
          <button type="button" aria-label="Next offer" onClick={() => go(index + 1)} className={`${arrow} right-2`}>
            <span aria-hidden="true">&#8250;</span>
          </button>
          <div className="mt-1 flex justify-center">
            {offers.map((o, i) => (
              <button
                key={o.id}
                type="button"
                aria-label={`Go to offer ${i + 1}`}
                aria-current={i === index ? "true" : undefined}
                onClick={() => go(i)}
                className="flex h-11 w-11 items-center justify-center"
              >
                <span className={`block h-2.5 rounded-full transition-all ${i === index ? "w-6 bg-brand-600" : "w-2.5 bg-gray-300"}`} />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
