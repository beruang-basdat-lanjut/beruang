import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { loadMarketDataOnce, resetMarketDataCache } from "./history";
import type { MarketSnapshot, PriceHistory } from "../types/market";

interface MarketContextValue {
  market: MarketSnapshot | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

const MarketContext = createContext<MarketContextValue | null>(null);

/** Full snapshot + history share one API load; the cache lives in data/history.ts. */
export function MarketProvider({ children }: { children: ReactNode }) {
  const [market, setMarket] = useState<MarketSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    loadMarketDataOnce()
      .then((data) => {
        if (!active) return;
        setMarket(data.market);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : "Data pasar tidak dapat dimuat.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <MarketContext.Provider
      value={{
        market,
        error,
        loading,
        reload: () => {
          resetMarketDataCache();
          setAttempt((value) => value + 1);
        },
      }}
    >
      {children}
    </MarketContext.Provider>
  );
}

export function useMarket(): MarketContextValue {
  const context = useContext(MarketContext);
  if (!context) throw new Error("useMarket must be used inside MarketProvider");
  return context;
}

interface PricesState {
  prices: PriceHistory | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/** Daily history from the same cached API load the snapshot uses. */
export function usePrices(): PricesState {
  const { market, error, loading, reload } = useMarket();

  const [prices, setPrices] = useState<PriceHistory | null>(null);
  useEffect(() => {
    if (!market) return;
    loadMarketDataOnce()
      .then((data) => setPrices(data.prices))
      .catch(() => setPrices(null));
  }, [market]);

  return {
    prices,
    error,
    loading: loading || (market !== null && prices === null),
    reload,
  };
}
