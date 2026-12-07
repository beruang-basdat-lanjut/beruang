import type { StockQuote } from "../api/client";
import { formatCompact, formatNumber } from "../lib/format";
import Delta from "./Delta";

export default function StockTable({
  stocks,
  selected,
  onSelect,
  showSector = false,
  showVolume = false,
}: {
  stocks: StockQuote[];
  selected?: string | null;
  onSelect: (symbol: string) => void;
  showSector?: boolean;
  showVolume?: boolean;
}) {
  if (stocks.length === 0) return <div className="hint">Tidak ada data.</div>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Saham</th>
            {showSector && <th>Sektor</th>}
            <th className="num">Harga</th>
            <th className="num">Perubahan</th>
            {showVolume && <th className="num">Volume</th>}
          </tr>
        </thead>
        <tbody>
          {stocks.map((s) => (
            <tr
              key={s.symbol}
              className={`clickable${selected === s.symbol ? " selected" : ""}`}
              onClick={() => onSelect(s.symbol)}
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && onSelect(s.symbol)}
            >
              <td>
                <strong>{s.symbol.replace(".JK", "")}</strong>{" "}
                <span className="muted">{s.name}</span>
                {s.stale && (
                  <span className="badge" style={{ marginLeft: 6 }}>
                    tidak diperdagangkan
                  </span>
                )}
              </td>
              {showSector && <td className="secondary">{s.sector ?? "–"}</td>}
              <td className="num">{formatNumber(s.close)}</td>
              <td className="num">
                <Delta value={s.change_pct} />
              </td>
              {showVolume && (
                <td className="num secondary">
                  {s.volume != null ? formatCompact(s.volume) : "–"}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
