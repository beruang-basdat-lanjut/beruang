import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { type BacktestResult, getInstruments, postBacktest } from "../api/client";
import GroupedBarChart from "../charts/GroupedBarChart";
import MultiLineChart from "../charts/MultiLineChart";
import { useChartTheme } from "../charts/theme";
import AllocationDrill from "../components/simulator/AllocationDrill";
import BacktestFormView from "../components/simulator/BacktestFormView";
import DateBreakdown from "../components/simulator/DateBreakdown";
import MetricsTable from "../components/simulator/MetricsTable";
import MonthlyTable from "../components/simulator/MonthlyTable";
import { useApi } from "../hooks/useApi";
import {
  type BacktestForm,
  DEFAULT_FORM,
  decodeForm,
  encodeForm,
  formErrors,
  toRequest,
} from "../lib/backtestUrl";
import {
  formatCompact,
  formatDate,
  formatPercent,
  formatRupiah,
  formatSignedPercent,
} from "../lib/format";

const REBALANCE_TEXT: Record<string, string> = {
  none: "tanpa rebalancing",
  monthly: "rebalancing bulanan",
  quarterly: "rebalancing kuartalan",
  annual: "rebalancing tahunan",
};

export default function SimulatorPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const t = useChartTheme();
  const instruments = useApi(() => getInstruments("asset"), []);

  const fromUrl = useMemo(() => decodeForm(location.search), [location.search]);
  const [form, setForm] = useState<BacktestForm>(fromUrl ?? DEFAULT_FORM);
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState(false);
  const [pointIndex, setPointIndex] = useState<number | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [allocKey, setAllocKey] = useState("p1");
  const [copied, setCopied] = useState(false);

  // The URL is the source of truth: run whenever it holds a valid simulation.
  useEffect(() => {
    if (!fromUrl) {
      setResult(null);
      return;
    }
    setForm(fromUrl);
    if (formErrors(fromUrl).length > 0) return;
    let cancelled = false;
    setRunning(true);
    setError(null);
    postBacktest(toRequest(fromUrl))
      .then((r) => {
        if (cancelled) return;
        setResult(r);
        setPointIndex(null);
        setYear(r.series[0].annual.at(-1)?.year ?? null);
        setAllocKey("p1");
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancelled && setRunning(false));
    return () => {
      cancelled = true;
    };
  }, [fromUrl]);

  const errors = formErrors(form);
  const colors = useMemo(() => {
    const c: Record<string, string> = { benchmark: t.bench };
    ["p1", "p2", "p3"].forEach((k, i) => (c[k] = t.series[i]));
    return c;
  }, [t]);

  const lines = useMemo(
    () =>
      result?.series.map((s) => ({
        name: s.name,
        values: s.values,
        color: colors[s.key],
        dashed: s.kind === "benchmark",
      })) ?? [],
    [result, colors],
  );
  const drawdowns = useMemo(
    () =>
      result?.series.map((s) => ({
        name: s.name,
        values: s.drawdown,
        color: colors[s.key],
        dashed: s.kind === "benchmark",
      })) ?? [],
    [result, colors],
  );
  const years = useMemo(
    () => [...new Set(result?.series.flatMap((s) => s.annual.map((a) => a.year)) ?? [])].sort(),
    [result],
  );
  const annualSeries = useMemo(
    () =>
      result?.series.map((s) => ({
        name: s.name,
        color: colors[s.key],
        values: years.map((y) => s.annual.find((a) => a.year === y)?.value ?? null),
      })) ?? [],
    [result, colors, years],
  );

  const portfolios = result?.series.filter((s) => s.kind === "portfolio") ?? [];
  const allocPortfolio = portfolios.find((p) => p.key === allocKey) ?? portfolios[0];

  const legend = result && (
    <div className="legend">
      {result.series.map((s) => (
        <span key={s.key}>
          <span
            className="swatch"
            style={{
              background: s.kind === "benchmark" ? "transparent" : colors[s.key],
              borderTop: s.kind === "benchmark" ? `2px dashed ${colors[s.key]}` : undefined,
            }}
          />
          {s.name}
        </span>
      ))}
    </div>
  );

  return (
    <div className="page">
      <div className="page-head">
        <h1>Simulasi portofolio</h1>
        {result && (
          <button
            type="button"
            className="button"
            onClick={() => {
              navigator.clipboard
                ?.writeText(window.location.href)
                .then(() => setCopied(true))
                .catch(() => setCopied(false));
              window.setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? "Tautan disalin ✓" : "Salin tautan simulasi"}
          </button>
        )}
      </div>

      <BacktestFormView
        form={form}
        instruments={instruments.data ?? []}
        colors={[colors.p1, colors.p2, colors.p3]}
        errors={errors}
        running={running}
        onChange={setForm}
        onSubmit={() => navigate({ search: `?${encodeForm(form)}` })}
      />

      {error && (
        <div className="error" style={{ marginTop: 16 }}>
          Simulasi gagal: {error}
        </div>
      )}

      {result && (
        <div className={running ? "loading" : undefined} style={{ marginTop: 16 }}>
          {result.truncated && (
            <div className="notice">
              Periode disesuaikan: simulasi dimulai {formatDate(result.start)} (diminta{" "}
              {formatDate(result.requested_start)}) karena data{" "}
              {result.late_assets
                .map(
                  (a) =>
                    `${a.symbol.replace(".JK", "")}${a.first_date ? ` baru tersedia sejak ${formatDate(a.first_date)}` : ""}`,
                )
                .join(", ")}
              .
            </div>
          )}
          <p className="secondary" style={{ marginTop: 0 }}>
            {formatDate(result.start)} – {formatDate(result.end)} ·{" "}
            {REBALANCE_TEXT[result.rebalance]}
            {" · "}risk-free {formatPercent(result.risk_free)} · semua nilai dalam Rupiah
            {result.cached && <span className="muted"> · dari cache</span>}
          </p>

          <div className="grid">
            <div className="card span-12">
              <h2>Ringkasan</h2>
              <MetricsTable series={result.series} colors={colors} />
            </div>

            <div className="card span-12">
              <div className="page-head" style={{ marginBottom: 8 }}>
                <h2 style={{ margin: 0 }}>Pertumbuhan nilai portofolio vs IHSG</h2>
                <div className="filters" style={{ margin: 0 }} role="group" aria-label="Skala">
                  <button
                    type="button"
                    className="pill"
                    aria-pressed={!log}
                    onClick={() => setLog(false)}
                  >
                    Linear
                  </button>
                  <button
                    type="button"
                    className="pill"
                    aria-pressed={log}
                    onClick={() => setLog(true)}
                  >
                    Log
                  </button>
                </div>
              </div>
              {legend}
              <MultiLineChart
                ariaLabel="Pertumbuhan nilai portofolio dibanding IHSG"
                dates={result.dates}
                series={lines}
                format={formatRupiah}
                axisFormat={(v) => `Rp ${formatCompact(v)}`}
                log={log}
                selectedIndex={pointIndex}
                onSelectIndex={setPointIndex}
              />
              <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                Klik grafik untuk melihat rincian nilai per aset pada tanggal itu.
              </p>
            </div>

            {pointIndex != null && pointIndex >= 0 && pointIndex < result.dates.length && (
              <DateBreakdown
                result={result}
                index={pointIndex}
                colors={colors}
                onClose={() => setPointIndex(null)}
              />
            )}

            <div className="card span-12">
              <h2>Return tahunan</h2>
              {legend}
              <GroupedBarChart
                ariaLabel="Return tahunan per portofolio"
                categories={years.map(String)}
                series={annualSeries}
                format={(v) => formatSignedPercent(v)}
                selected={year != null ? String(year) : null}
                onSelect={(c) => setYear(Number(c))}
              />
              <p className="muted" style={{ fontSize: 13 }}>
                Klik tahun untuk melihat return bulanannya.
              </p>
              {year != null && <MonthlyTable series={result.series} year={year} colors={colors} />}
            </div>

            <div className="card span-8">
              <h2>Drawdown</h2>
              {legend}
              <MultiLineChart
                ariaLabel="Drawdown dari puncak sebelumnya"
                dates={result.dates}
                series={drawdowns}
                format={(v) => formatPercent(v)}
                axisFormat={(v) => formatPercent(v).replace(",00", "")}
                area
                height={280}
              />
            </div>

            <div className="card span-4">
              <h2>Alokasi</h2>
              {portfolios.length > 1 && (
                <div className="filters">
                  {portfolios.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      className="pill"
                      aria-pressed={p.key === allocPortfolio?.key}
                      onClick={() => setAllocKey(p.key)}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
              {allocPortfolio && (
                <AllocationDrill
                  key={allocPortfolio.key}
                  result={result}
                  portfolio={allocPortfolio}
                />
              )}
            </div>
          </div>
          <p className="muted" style={{ fontSize: 12 }}>
            Biaya transaksi dan pajak tidak diperhitungkan. Rebalancing dan kontribusi diterapkan
            pada penutupan hari bursa terakhir tiap periode. Return dihitung time-weighted, sehingga
            setoran tidak dihitung sebagai keuntungan. Harga memakai adjusted close (dividen &amp;
            split) dan aset USD dikonversi ke Rupiah dengan kurs harian.
          </p>
        </div>
      )}

      {!result && !running && !error && (
        <p className="hint">
          Pilih aset dan bobotnya, lalu jalankan simulasi. Hingga 3 portofolio dapat dibandingkan
          dengan IHSG.
        </p>
      )}
    </div>
  );
}
