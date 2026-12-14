import { useCallback, useEffect, useState } from "react";

export interface ApiState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  /** Re-run the fetcher (kept data stays visible while reloading). */
  refetch: () => void;
}

/**
 * Fetch on mount and whenever `deps` change. Previous data is kept while refetching
 * (charts dim instead of flashing). Optional polling with `refreshMs`.
 */
export function useApi<T>(
  fetcher: () => Promise<T>,
  deps: unknown[],
  refreshMs?: number,
): ApiState<T> {
  const [state, setState] = useState<ApiState<T>>({
    data: null,
    error: null,
    loading: true,
    refetch: () => {},
  });
  const [attempt, setAttempt] = useState(0);
  const refetch = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      setState((s) => ({ ...s, loading: true }));
      fetcher()
        .then((data) => !cancelled && setState({ data, error: null, loading: false, refetch }))
        .catch(
          (e: unknown) =>
            !cancelled &&
            setState((s) => ({
              ...s,
              error: e instanceof Error ? e.message : String(e),
              loading: false,
              refetch,
            })),
        );
    };
    load();
    const timer = refreshMs ? window.setInterval(load, refreshMs) : undefined;
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt, refetch]);

  return state;
}
