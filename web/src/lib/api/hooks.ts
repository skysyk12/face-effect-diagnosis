"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Minimal data-fetching layer: useQuery with a module-level cache and
 * manual invalidation, plus useMutation. No external dependency — the
 * app has five read endpoints and a single user.
 */

const cache = new Map<string, unknown>();
const listeners = new Map<string, Set<() => void>>();

function notify(key: string): void {
  cache.delete(key);
  listeners.get(key)?.forEach((fn) => fn());
}

/** Invalidate one cache key (or everything when omitted). */
export function invalidate(key?: string): void {
  if (key === undefined) {
    const keys = [...listeners.keys()];
    keys.forEach(notify);
    cache.clear();
    return;
  }
  notify(key);
}

export interface QueryState<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  refresh: () => void;
}

/**
 * Fetch with caching. Pass `null` as key to skip (dependent queries).
 * Fresh fetches land in the cache; invalidate(key) triggers a refetch in
 * every mounted hook using that key.
 */
export function useQuery<T>(key: string | null, fetcher: () => Promise<T>): QueryState<T> {
  const [data, setData] = useState<T | undefined>(() =>
    key !== null ? (cache.get(key) as T | undefined) : undefined,
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(key !== null && !data);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const run = useCallback(
    (force: boolean) => {
      if (key === null) return;
      if (!force && cache.has(key)) {
        setData(cache.get(key) as T);
        setLoading(false);
        return;
      }
      setLoading(true);
      fetcherRef
        .current()
        .then((result) => {
          cache.set(key, result);
          setData(result);
          setError(null);
        })
        .catch((e: unknown) => {
          setError(e instanceof Error ? e.message : String(e));
        })
        .finally(() => setLoading(false));
    },
    [key],
  );

  useEffect(() => {
    if (key === null) return;
    run(false);
    const set = listeners.get(key) ?? new Set();
    const onChange = () => run(true);
    set.add(onChange);
    listeners.set(key, set);
    return () => {
      set.delete(onChange);
    };
  }, [key, run]);

  const refresh = useCallback(() => run(true), [run]);
  return { data, error, loading, refresh };
}

export interface MutationState<TArgs, TResult> {
  mutate: (args: TArgs) => Promise<TResult | undefined>;
  loading: boolean;
  error: string | null;
}

export function useMutation<TArgs, TResult>(
  fn: (args: TArgs) => Promise<TResult>,
): MutationState<TArgs, TResult> {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutate = useCallback(
    async (args: TArgs): Promise<TResult | undefined> => {
      setLoading(true);
      setError(null);
      try {
        return await fn(args);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        return undefined;
      } finally {
        setLoading(false);
      }
    },
    [fn],
  );

  return { mutate, loading, error };
}
