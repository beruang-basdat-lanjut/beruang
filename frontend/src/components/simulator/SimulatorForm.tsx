import { useEffect, useMemo, useState, type FormEvent } from "react";

import type { PortfolioInput } from "../../lib/backtest";
import {
  comparablePortfolio,
  PORTFOLIO_COLORS,
  PORTFOLIO_IDS,
  PRESETS,
  presetPortfolios,
  type SimulatorState,
} from "../../lib/presets";
import { formatDate, formatRupiah } from "../../lib/format";
import type { MarketSnapshot } from "../../types/market";
import AllocationEditor from "../AllocationEditor";
import DateField from "../DateField";
import MoneyInput from "../MoneyInput";
import Segmented from "../Segmented";
import { ChevronRightIcon, CloseIcon, InfoIcon, PlusIcon } from "../icons";

const rebalanceOptions = [
  { value: "none" as const, label: "Tidak ada" },
  { value: "monthly" as const, label: "Bulanan" },
  { value: "quarterly" as const, label: "Kuartalan" },
  { value: "yearly" as const, label: "Tahunan" },
];

function totalOf(portfolio: PortfolioInput): number {
  return portfolio.allocations.reduce((sum, allocation) => sum + allocation.weight, 0);
}

export default function SimulatorForm({
  state,
  committed,
  market,
  onChange,
  onRun,
  error,
}: {
  state: SimulatorState;
  committed: string | null;
  market: MarketSnapshot;
  onChange: (state: SimulatorState) => void;
  onRun: (state: SimulatorState) => void;
  error: string | null;
}) {
  const [activeId, setActiveId] = useState<string>(state.portfolios[0]?.id ?? "A");
  const assets = useMemo(
    () => market.instruments.filter((instrument) => instrument.kind === "asset"),
    [market.instruments],
  );
  const activePortfolio =
    state.portfolios.find((portfolio) => portfolio.id === activeId) ?? state.portfolios[0];

  useEffect(() => {
    if (!state.portfolios.some((portfolio) => portfolio.id === activeId)) {
      setActiveId(state.portfolios[0]?.id ?? "A");
    }
  }, [activeId, state.portfolios]);

  const dirty = committed !== null && JSON.stringify(state) !== committed;
  const invalidReasons: string[] = [];
  if (!(state.initialCapital > 0)) invalidReasons.push("Modal awal harus lebih dari nol.");
  if (!state.start || !state.end) invalidReasons.push("Lengkapi tanggal mulai dan akhir.");
  else if (state.start > state.end)
    invalidReasons.push("Tanggal mulai harus sebelum tanggal akhir.");
  if (state.riskFree < 0 || state.riskFree > 0.3)
    invalidReasons.push("Risk-free rate harus antara 0% dan 30%.");
  for (const portfolio of state.portfolios) {
    if (portfolio.allocations.length === 0) {
      invalidReasons.push(`${portfolio.label} belum memiliki aset.`);
    } else if (Math.abs(totalOf(portfolio) - 100) > 0.01) {
      invalidReasons.push(`Total bobot ${portfolio.label} harus 100%.`);
    }
  }
  const valid = invalidReasons.length === 0;

  const earliestAvailable = useMemo(() => {
    let latest = "";
    let symbol = "";
    for (const portfolio of state.portfolios) {
      for (const allocation of portfolio.allocations) {
        const instrument = assets.find((asset) => asset.symbol === allocation.symbol);
        if (instrument && instrument.first_date > latest) {
          latest = instrument.first_date;
          symbol = instrument.symbol;
        }
      }
    }
    return symbol && state.start < latest ? { date: latest, symbol } : null;
  }, [assets, state.portfolios, state.start]);

  const updateActive = (allocations: PortfolioInput["allocations"]) => {
    onChange({
      ...state,
      portfolios: state.portfolios.map((portfolio) =>
        portfolio.id === activeId ? { ...portfolio, allocations } : portfolio,
      ),
    });
  };

  const addPortfolio = () => {
    if (state.portfolios.length >= 3) return;
    const nextId = PORTFOLIO_IDS[state.portfolios.length];
    if (!nextId || nextId === "A") return;
    const next = comparablePortfolio(nextId);
    onChange({ ...state, portfolios: [...state.portfolios, next] });
    setActiveId(nextId);
  };

  const removePortfolio = () => {
    if (activeId === "A" || state.portfolios.length <= 1) return;
    const remaining = state.portfolios.filter((portfolio) => portfolio.id !== activeId);
    onChange({ ...state, portfolios: remaining });
    setActiveId(remaining[0]?.id ?? "A");
  };

  const applyPreset = (presetId: string) => {
    onChange({ ...state, portfolios: presetPortfolios(presetId) });
    setActiveId("A");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    onRun(state);
  };

  return (
    <form className="sim-form" onSubmit={submit}>
      <div className="preset-bar" role="group" aria-label="Contoh portofolio">
        <span className="preset-label">Mulai dari contoh</span>
        <div className="preset-chips">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="preset-chip"
              onClick={() => applyPreset(preset.id)}
              title={preset.description}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="sim-form-grid">
        <section className="panel sim-params" aria-labelledby="sim-params-title">
          <div className="panel-head">
            <h2 id="sim-params-title">Modal dan periode</h2>
            <span className="panel-note">Rupiah, kalender bursa IDX</span>
          </div>

          <label className="field">
            <span className="field-label">Modal awal</span>
            <MoneyInput
              value={state.initialCapital}
              onChange={(value) => onChange({ ...state, initialCapital: value })}
              ariaLabel="Modal awal dalam rupiah"
            />
            <span className="field-help">{formatRupiah(state.initialCapital)}</span>
          </label>

          <div className="field-row">
            <DateField
              label="Mulai"
              min="2015-01-02"
              max={market.as_of}
              value={state.start}
              onChange={(value) => onChange({ ...state, start: value })}
            />
            <DateField
              label="Akhir"
              min="2015-01-02"
              max={market.as_of}
              value={state.end}
              onChange={(value) => onChange({ ...state, end: value })}
            />
          </div>

          {earliestAvailable ? (
            <p className="field-alert">
              <InfoIcon width={15} height={15} />
              Periode akan dipotong ke {formatDate(earliestAvailable.date)} karena{" "}
              {earliestAvailable.symbol.replace(".JK", "")} baru tersedia sejak tanggal itu.
            </p>
          ) : null}

          <div className="field">
            <span className="field-label">Rebalancing</span>
            <Segmented
              value={state.rebalance}
              options={rebalanceOptions}
              onChange={(value) => onChange({ ...state, rebalance: value })}
              label="Frekuensi rebalancing"
            />
            <span className="field-help">Diterapkan pada akhir periode berjalan.</span>
          </div>

          <div className="field-row">
            <label className="field">
              <span className="field-label">Kontribusi bulanan</span>
              <MoneyInput
                value={state.contribution}
                onChange={(value) => onChange({ ...state, contribution: value })}
                ariaLabel="Kontribusi bulanan dalam rupiah"
              />
              <span className="field-help">Isi 0 untuk mematikan DCA.</span>
            </label>
            <label className="field">
              <span className="field-label">Risk-free rate</span>
              <span className="input-shell input-shell-suffix">
                <input
                  type="number"
                  min={0}
                  max={30}
                  step="any"
                  value={Number((state.riskFree * 100).toFixed(2))}
                  onChange={(event) =>
                    onChange({
                      ...state,
                      riskFree: Math.max(0, Math.min(30, Number(event.target.value) || 0)) / 100,
                    })
                  }
                />
                <span className="input-affix">% / tahun</span>
              </span>
              <span className="field-help">Dipakai untuk Sharpe dan Sortino.</span>
            </label>
          </div>
        </section>

        <section className="panel sim-portfolios" aria-labelledby="sim-portfolios-title">
          <div className="panel-head">
            <h2 id="sim-portfolios-title">Portofolio</h2>
            <span className="panel-note">Hingga 3 portofolio pembanding</span>
          </div>

          <div className="portfolio-tabs" role="group" aria-label="Pilih portofolio">
            {state.portfolios.map((portfolio) => (
              <button
                key={portfolio.id}
                type="button"
                aria-pressed={portfolio.id === activeId}
                className={`portfolio-tab ${portfolio.id === activeId ? "is-active" : ""}`}
                onClick={() => setActiveId(portfolio.id)}
              >
                <span
                  className="portfolio-dot"
                  style={{ background: PORTFOLIO_COLORS[portfolio.id] }}
                  aria-hidden="true"
                />
                {portfolio.label}
                <span className="portfolio-tab-total">{Math.round(totalOf(portfolio))}%</span>
              </button>
            ))}
            {state.portfolios.length < 3 ? (
              <button type="button" className="portfolio-add" onClick={addPortfolio}>
                <PlusIcon width={15} height={15} />
                Tambah pembanding
              </button>
            ) : null}
          </div>

          {activePortfolio ? (
            <div className="portfolio-panel">
              <div className="portfolio-panel-head">
                <div>
                  <h3>{activePortfolio.label}</h3>
                  <p>Atur bobot aset. Bobot dinormalkan bila totalnya tidak 100%.</p>
                </div>
                {activeId !== "A" ? (
                  <button type="button" className="text-button" onClick={removePortfolio}>
                    <CloseIcon width={14} height={14} />
                    Hapus
                  </button>
                ) : null}
              </div>
              <AllocationEditor
                allocations={activePortfolio.allocations}
                instruments={assets}
                onChange={updateActive}
              />
            </div>
          ) : null}
        </section>
      </div>

      <div className={`sim-runbar ${dirty ? "is-dirty" : ""}`}>
        <div className="sim-validation" aria-live="polite">
          {error ? (
            <span className="validation-error">{error}</span>
          ) : invalidReasons.length ? (
            <span className="validation-error">{invalidReasons[0]}</span>
          ) : dirty ? (
            <span className="validation-dirty">Parameter berubah. Jalankan ulang simulasinya.</span>
          ) : (
            <span className="validation-ok">Parameter siap dihitung.</span>
          )}
        </div>
        <div className="sim-run-actions">
          <button type="submit" className="btn btn-primary sim-run" disabled={!valid}>
            Jalankan simulasi
            <ChevronRightIcon width={16} height={16} />
          </button>
        </div>
      </div>
    </form>
  );
}
