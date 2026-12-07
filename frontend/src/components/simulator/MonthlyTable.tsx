import type { BacktestSeries } from "../../api/client";
import Delta from "../Delta";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Monthly returns of one year for every series (opened by clicking a year bar). */
export default function MonthlyTable({
  series,
  year,
  colors,
}: {
  series: BacktestSeries[];
  year: number;
  colors: Record<string, string>;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{year}</th>
            {MONTHS.map((m) => (
              <th key={m} className="num">
                {m}
              </th>
            ))}
            <th className="num">Tahun</th>
          </tr>
        </thead>
        <tbody>
          {series.map((s) => {
            const byMonth = new Map(
              s.monthly.filter((m) => m.year === year).map((m) => [m.month, m.value]),
            );
            const annual = s.annual.find((a) => a.year === year);
            return (
              <tr key={s.key}>
                <td style={{ whiteSpace: "nowrap" }}>
                  <span className="swatch" style={{ background: colors[s.key] }} />
                  {s.name}
                </td>
                {MONTHS.map((_, i) => (
                  <td key={i} className="num" style={{ whiteSpace: "nowrap", fontSize: 13 }}>
                    {byMonth.has(i + 1) ? (
                      <Delta value={byMonth.get(i + 1)} />
                    ) : (
                      <span className="muted">–</span>
                    )}
                  </td>
                ))}
                <td className="num" style={{ whiteSpace: "nowrap", fontWeight: 600 }}>
                  <Delta value={annual?.value} />
                  {annual?.partial && <span className="muted"> *</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="muted" style={{ fontSize: 12 }}>
        * Tahun tidak penuh (periode simulasi dimulai/berakhir di tengah tahun).
      </p>
    </div>
  );
}
