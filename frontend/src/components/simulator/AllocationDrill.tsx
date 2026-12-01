import { useMemo, useState } from "react";
import type { BacktestResult, BacktestSeries } from "../../api/client";
import DonutChart from "../../charts/DonutChart";
import MultiLineChart from "../../charts/MultiLineChart";
import { useChartTheme } from "../../charts/theme";
import { formatDate, formatPercent, formatRupiah, formatSignedPercent } from "../../lib/format";
import Delta from "../Delta";

const CLASS_LABEL: Record<string, string> = {
  stock: "Saham",
  crypto: "Kripto",
  commodity: "Komoditas",
};
const PAGE = 20;

/** Drill-down: portfolio -> asset class (donut) -> instrument (table) -> daily data. */
export default function AllocationDrill({
  result,
  portfolio,
}: {
  result: BacktestResult;
  portfolio: BacktestSeries;
}) {
  const t = useChartTheme();
  const [cls, setCls] = useState<string | null>(null);
  const [symbol, setSymbol] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const last = result.dates.length - 1;

  const classes = useMemo(() => {
    const acc = new Map<string, number>();
    for (const w of portfolio.weights)
      acc.set(w.asset_class, (acc.get(w.asset_class) ?? 0) + w.weight);
    return [...acc.entries()].map(([key, value]) => ({
      key,
      label: CLASS_LABEL[key] ?? key,
      value,
      color: t.classes[key] ?? t.muted,
    }));
  }, [portfolio, t]);

  const price = (s: string) => result.prices.find((p) => p.symbol === s)?.values ?? [];
  const holding = (s: string) => portfolio.holdings.find((h) => h.symbol === s)?.values ?? [];
  const filled = (s: string) => result.filled.find((p) => p.symbol === s)?.values ?? [];
  const total = portfolio.values[last];

  const crumbs = (
    <div className="breadcrumb">
      <button
        type="button"
        className="link-button"
        onClick={() => {
          setCls(null);
          setSymbol(null);
        }}
      >
        {portfolio.name}
      </button>
      {cls && (
        <>
          <span className="muted">›</span>
          <button type="button" className="link-button" onClick={() => setSymbol(null)}>
            {CLASS_LABEL[cls] ?? cls}
          </button>
        </>
      )}
      {symbol && (
        <>
          <span className="muted">›</span>
          <span>{symbol.replace(".JK", "")}</span>
        </>
      )}
    </div>
  );

  if (!cls) {
    return (
      <>
        {crumbs}
        <DonutChart
          ariaLabel={`Alokasi kelas aset ${portfolio.name}`}
          slices={classes}
          onSelect={(k) => {
            setCls(k);
            setSymbol(null);
          }}
        />
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          Bobot target. Klik irisan untuk melihat instrumennya.
        </p>
      </>
    );
  }

  if (!symbol) {
    const rows = portfolio.weights.filter((w) => w.asset_class === cls);
    return (
      <>
        {crumbs}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Instrumen</th>
                <th className="num">Bobot target</th>
                <th className="num">Nilai akhir</th>
                <th className="num">Porsi akhir</th>
                <th className="num">Return harga</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((w) => {
                const p = price(w.symbol);
                const v = holding(w.symbol)[last];
                return (
                  <tr
                    key={w.symbol}
                    className="clickable"
                    tabIndex={0}
                    onClick={() => {
                      setSymbol(w.symbol);
                      setPage(0);
                    }}
                    onKeyDown={(e) => e.key === "Enter" && setSymbol(w.symbol)}
                  >
                    <td>
                      <strong>{w.symbol.replace(".JK", "")}</strong>{" "}
                      <span className="muted">{w.name}</span>
                    </td>
                    <td className="num">{formatPercent(w.weight)}</td>
                    <td className="num">{formatRupiah(v)}</td>
                    <td className="num secondary">{formatPercent(v / total)}</td>
                    <td className="num">
                      <Delta value={p.length ? p[last] / p[0] - 1 : null} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted" style={{ fontSize: 13 }}>
          Klik instrumen untuk melihat data hariannya.
        </p>
      </>
    );
  }

  const p = price(symbol);
  const h = holding(symbol);
  const f = filled(symbol);
  const indices = result.dates.map((_, i) => i).reverse();
  const pages = Math.ceil(indices.length / PAGE);
  const shown = indices.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <>
      {crumbs}
      <MultiLineChart
        ariaLabel={`Nilai ${symbol} di ${portfolio.name}`}
        dates={result.dates}
        series={[
          { name: `${symbol} di ${portfolio.name}`, values: h, color: t.classes[cls] ?? t.series1 },
        ]}
        format={formatRupiah}
        height={220}
      />
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th className="num">Harga (adj., IDR)</th>
              <th className="num">Return harian</th>
              <th className="num">Nilai di portofolio</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((i) => (
              <tr key={i}>
                <td>
                  {formatDate(result.dates[i])}
                  {f[i] === 1 && (
                    <span
                      className="badge"
                      style={{ marginLeft: 6 }}
                      title="Tidak ada perdagangan; harga hari sebelumnya dipakai"
                    >
                      diisi
                    </span>
                  )}
                </td>
                <td className="num">{formatRupiah(p[i])}</td>
                <td className="num">
                  {i > 0 ? <Delta value={p[i] / p[i - 1] - 1} /> : <span className="muted">–</span>}
                </td>
                <td className="num">{formatRupiah(h[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, fontSize: 13 }}>
        <button
          type="button"
          className="button"
          disabled={page === 0}
          onClick={() => setPage(page - 1)}
        >
          ‹ Lebih baru
        </button>
        <span className="secondary">
          Hal. {page + 1} / {pages}
        </span>
        <button
          type="button"
          className="button"
          disabled={page >= pages - 1}
          onClick={() => setPage(page + 1)}
        >
          Lebih lama ›
        </button>
        <span className="muted">
          Return harga sepanjang periode: {formatSignedPercent(p[last] / p[0] - 1)}
        </span>
      </div>
    </>
  );
}
