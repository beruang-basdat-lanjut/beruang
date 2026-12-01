import { useEffect, useState } from "react";

export interface ApiState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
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
  const [state, setState] = useState<ApiState<T>>({ data: null, error: null, loading: true });

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      setState((s) => ({ ...s, loading: true }));
      fetcher()
        .then((data) => !cancelled && setState({ data, error: null, loading: false }))
        .catch(
          (e: unknown) =>
            !cancelled &&
            setState((s) => ({
              ...s,
              error: e instanceof Error ? e.message : String(e),
              loading: false,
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
  }, deps);

  return state;
}
