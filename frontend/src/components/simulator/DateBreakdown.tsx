import type { BacktestResult } from "../../api/client";
import { formatDate, formatPercent, formatRupiah } from "../../lib/format";

/** Value of every asset in every portfolio at one date (click on the growth chart). */
export default function DateBreakdown({
  result,
  index,
  colors,
  onClose,
}: {
  result: BacktestResult;
  index: number;
  colors: Record<string, string>;
  onClose: () => void;
}) {
  const portfolios = result.series.filter((s) => s.kind === "portfolio");
  return (
    <div className="card span-12">
      <div className="page-head" style={{ marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>Rincian per {formatDate(result.dates[index])}</h2>
        <button type="button" className="link-button" onClick={onClose}>
          Tutup
        </button>
      </div>
      <div className="grid">
        {portfolios.map((p) => {
          const total = p.values[index];
          return (
            <div key={p.key} className="span-4">
              <h2 style={{ fontSize: 14 }}>
                <span className="swatch" style={{ background: colors[p.key] }} />
                {p.name}: {formatRupiah(total)}
              </h2>
              <table>
                <thead>
                  <tr>
                    <th>Aset</th>
                    <th className="num">Nilai</th>
                    <th className="num">Porsi</th>
                  </tr>
                </thead>
                <tbody>
                  {p.holdings
                    .map((h) => ({ symbol: h.symbol, value: h.values[index] }))
                    .sort((a, b) => b.value - a.value)
                    .map((h) => (
                      <tr key={h.symbol}>
                        <td>{h.symbol.replace(".JK", "")}</td>
                        <td className="num">{formatRupiah(h.value)}</td>
                        <td className="num secondary">{formatPercent(h.value / total)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
    </div>
  );
}
