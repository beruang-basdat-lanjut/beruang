import { useEffect, useRef, useState } from "react";

import { postBacktest } from "../api/client";
import PageHeader from "../components/PageHeader";
import SimulatorForm from "../components/simulator/SimulatorForm";
import SimulatorResults from "../components/simulator/SimulatorResults";
import { useMarket } from "../data/MarketProvider";
import { formatDate } from "../lib/format";
import {
  parseSimulatorQuery,
  serializeSimulatorQuery,
  stateToParams,
  type SimulatorState,
} from "../lib/presets";
import { toBacktestRequest, toSimulationResult, type SimulationResult } from "../lib/backtest";
import { useRouter } from "../lib/router";
import { usePageTitle } from "../lib/usePageTitle";

export default function Simulator() {
  usePageTitle("Simulator portofolio");
  const { market, loading: marketLoading, error: marketError, reload: reloadMarket } = useMarket();
  const { query, navigate } = useRouter();
  const [state, setState] = useState<SimulatorState | null>(null);
  const [committed, setCommitted] = useState<string | null>(null);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [running, setRunning] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const [unknownSymbols, setUnknownSymbols] = useState<string[]>([]);
  const initialized = useRef(false);
  const initialRun = useRef(false);
  const initialParsed = useRef<SimulatorState | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const pendingScroll = useRef(false);

  useEffect(() => {
    if (!market || initialized.current) return;
    initialized.current = true;
    const parsed = parseSimulatorQuery(query, market);
    initialParsed.current = parsed.state;
    setState(parsed.state);
    setUnknownSymbols(parsed.unknownSymbols);
  }, [market, query]);

  const runState = async (next: SimulatorState) => {
    setRunning(true);
    setSimError(null);
    try {
      const resp = await postBacktest(toBacktestRequest(stateToParams(next)));
      const output = toSimulationResult(resp, stateToParams(next));
      pendingScroll.current = true;
      setResult(output);
      setCommitted(JSON.stringify(next));
      setUnknownSymbols([]);
      navigate(`/simulator?${serializeSimulatorQuery(next)}`, { replace: true, scroll: false });
    } catch (reason: unknown) {
      setSimError(reason instanceof Error ? reason.message : "Simulasi tidak dapat dihitung.");
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (!market || !initialParsed.current || initialRun.current) return;
    initialRun.current = true;
    void runState(initialParsed.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market]);

  useEffect(() => {
    if (!result || !pendingScroll.current) return;
    pendingScroll.current = false;
    const node = resultsRef.current;
    if (!node) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const top = node.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
  }, [result]);

  const run = (next: SimulatorState) => {
    void runState(next);
  };

  if (marketLoading) {
    return (
      <div className="page" aria-busy="true">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-lede" />
        <div className="skeleton skeleton-form" />
      </div>
    );
  }

  if (marketError || !market) {
    return (
      <div className="state-panel">
        <h1>Data pasar belum bisa dimuat</h1>
        <p>{marketError ?? "Data pasar tidak tersedia."}</p>
        <button type="button" className="btn btn-primary" onClick={reloadMarket}>
          Coba lagi
        </button>
      </div>
    );
  }

  return (
    <div className="page simulator-page">
      <PageHeader
        title="Simulator portofolio"
        description="Bandingkan hingga tiga portofolio dengan IHSG. Semua aset dihitung dalam rupiah memakai harga penyesuaian harian."
        meta={
          <>
            <span className="eod-pill">
              <span className="live-dot" aria-hidden="true" />
              Data sampai {formatDate(market.as_of)}
            </span>
            <span className="meta-note">
              Metrik risiko memakai return bulanan; setoran DCA tidak dihitung sebagai hasil
            </span>
          </>
        }
      />

      {unknownSymbols.length ? (
        <div className="inline-warning">
          Simbol tidak dikenal diabaikan: {unknownSymbols.join(", ")}. Daftar aset mengikuti
          instrumen aktif.
        </div>
      ) : null}

      {state ? (
        <SimulatorForm
          state={state}
          committed={committed}
          market={market}
          onChange={setState}
          onRun={run}
          error={simError}
        />
      ) : null}

      <div ref={resultsRef} className="sim-results-anchor">
        {running ? (
          <div className="results-loading" aria-busy="true">
            <div className="skeleton skeleton-results-head" />
            <div className="skeleton skeleton-results-card" />
            <div className="skeleton skeleton-chart" />
          </div>
        ) : result ? (
          <SimulatorResults result={result} market={market} shareUrl={window.location.href} />
        ) : simError && state ? (
          <div className="state-panel state-panel-inline">
            <h2>Simulasi tidak dapat dihitung</h2>
            <p>{simError}</p>
            <button type="button" className="btn btn-secondary" onClick={() => run(state)}>
              Coba lagi
            </button>
          </div>
        ) : (
          <div className="state-panel state-panel-inline">
            <h2>Belum ada hasil</h2>
            <p>
              Lengkapi parameter di atas lalu jalankan simulasi. Hasil akan muncul di bagian ini.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
