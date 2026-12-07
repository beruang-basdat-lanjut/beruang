import type { BacktestMetrics, BacktestSeries } from "../../api/client";
import {
  formatDate,
  formatNumber,
  formatPercent,
  formatRupiah,
  formatSignedPercent,
} from "../../lib/format";

type Row = {
  label: string;
  help?: string;
  value: (m: BacktestMetrics) => string;
};

const pct = (v: number | null) => (v == null ? "–" : formatPercent(v));
const ratio = (v: number | null) => (v == null ? "–" : formatNumber(v));

const ROWS: Row[] = [
  { label: "Nilai akhir", value: (m) => formatRupiah(m.final_value) },
  {
    label: "Total setoran",
    help: "Modal awal + kontribusi",
    value: (m) => formatRupiah(m.total_contributions),
  },
  {
    label: "Total return",
    help: "Time-weighted, tanpa efek setoran",
    value: (m) => formatSignedPercent(m.total_return),
  },
  { label: "CAGR", help: "Pertumbuhan majemuk per tahun", value: (m) => pct(m.cagr) },
  { label: "Volatilitas", help: "Std return bulanan × √12", value: (m) => pct(m.volatility) },
  {
    label: "Max drawdown",
    help: "Penurunan terbesar dari puncak",
    value: (m) =>
      m.max_drawdown === 0
        ? "0%"
        : `${formatSignedPercent(m.max_drawdown)}${
            m.max_drawdown_trough ? ` (${formatDate(m.max_drawdown_trough)})` : ""
          }`,
  },
  { label: "Sharpe ratio", value: (m) => ratio(m.sharpe) },
  { label: "Sortino ratio", value: (m) => ratio(m.sortino) },
  {
    label: "Tahun terbaik",
    value: (m) =>
      m.best_year ? `${m.best_year.year}: ${formatSignedPercent(m.best_year.value)}` : "–",
  },
  {
    label: "Tahun terburuk",
    value: (m) =>
      m.worst_year ? `${m.worst_year.year}: ${formatSignedPercent(m.worst_year.value)}` : "–",
  },
  {
    label: "Korelasi dengan IHSG",
    help: "Dari return bulanan",
    value: (m) => ratio(m.correlation_benchmark),
  },
];

export default function MetricsTable({
  series,
  colors,
}: {
  series: BacktestSeries[];
  colors: Record<string, string>;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Metrik</th>
            {series.map((s) => (
              <th key={s.key} className="num">
                <span className="swatch" style={{ background: colors[s.key] }} />
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.label}>
              <td>
                {r.label}
                {r.help && (
                  <div className="muted" style={{ fontSize: 12 }}>
                    {r.help}
                  </div>
                )}
              </td>
              {series.map((s) => (
                <td key={s.key} className="num">
                  {r.value(s.metrics)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
