import { useEffect, useState } from "react";

/** True only after `active` has stayed true for `delayMs`, so fast responses never flash a loader. */
export function useDelayedFlag(active: boolean, delayMs = 150): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!active || delayMs <= 0) {
      setLate(false);
      return;
    }
    const t = setTimeout(() => setLate(true), delayMs);
    return () => {
      clearTimeout(t);
      setLate(false);
    };
  }, [active, delayMs]);
  return active && (delayMs <= 0 || late);
}
