import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";

export const PAGE_SIZE = 20;

interface Options {
  /** Wait this long before fetching a changed path (search typing). Default 0. */
  debounceMs?: number;
  /** Skip fetching entirely (e.g. invalid filter). */
  disabled?: boolean;
  /** When this changes, drop the shown items (show a skeleton) instead of keeping them while refreshing. */
  resetKey?: string;
}

/**
 * Loads a paginated list. `path` is the endpoint with its filters and NO limit/offset.
 * A changed path restarts at page 1; responses for an old path are ignored.
 * A failed load-more keeps the items on screen and exposes `moreError` plus a retry via `loadMore`.
 */
export function usePagedList<T>(path: string, { debounceMs = 0, disabled = false, resetKey }: Options = {}) {
  const [items, setItems] = useState<T[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(!disabled);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const gen = useRef(0);
  const lengthRef = useRef(0);
  const busyMore = useRef(false);
  const lastReset = useRef(resetKey);

  const url = (offset: number) => `${path}${path.includes("?") ? "&" : "?"}limit=${PAGE_SIZE}&offset=${offset}`;

  useEffect(() => {
    if (disabled) {
      setLoading(false);
      return;
    }
    const mine = ++gen.current;
    let cancelled = false;
    busyMore.current = false;
    if (lastReset.current !== resetKey) {
      lastReset.current = resetKey;
      setItems(null);
    }
    setLoading(true);
    setLoadingMore(false);
    setMoreError(false);
    setError(false);
    const t = setTimeout(() => {
      api
        .getPage<T>(url(0))
        .then(({ items: first, total: n }) => {
          if (cancelled || mine !== gen.current) return;
          lengthRef.current = first.length;
          setItems(first);
          setTotal(n);
          setLoading(false);
        })
        .catch(() => {
          if (cancelled || mine !== gen.current) return;
          setError(true);
          setItems(null);
          setLoading(false);
        });
    }, debounceMs);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, disabled, reloadKey]);

  const loadMore = useCallback(() => {
    if (busyMore.current) return;
    busyMore.current = true;
    const mine = gen.current;
    setLoadingMore(true);
    setMoreError(false);
    api
      .getPage<T & { id?: number }>(url(lengthRef.current))
      .then(({ items: next, total: n }) => {
        if (mine !== gen.current) return;
        setItems((cur) => {
          const have = new Set((cur ?? []).map((x) => (x as { id?: number }).id));
          const add = next.filter((x) => !have.has(x.id));
          const merged = [...(cur ?? []), ...(add as T[])];
          lengthRef.current = merged.length;
          return merged;
        });
        setTotal(n);
      })
      .catch(() => {
        if (mine === gen.current) setMoreError(true);
      })
      .finally(() => {
        if (mine === gen.current) {
          busyMore.current = false;
          setLoadingMore(false);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  /** Change the loaded items locally (after create/edit/delete); `totalDelta` keeps the count in step. */
  const update = useCallback((fn: (cur: T[]) => T[], totalDelta = 0) => {
    setItems((cur) => {
      const next = fn(cur ?? []);
      lengthRef.current = next.length;
      return next;
    });
    if (totalDelta) setTotal((n) => Math.max(0, n + totalDelta));
  }, []);

  const reload = useCallback(() => setReloadKey((n) => n + 1), []);

  return { items, total, loading, loadingMore, error, moreError, loadMore, update, reload };
}
