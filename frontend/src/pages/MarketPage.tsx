import { useMemo, useState } from "react";
import { getMarketSummary, getSeries, type Period } from "../api/client";
import ChangeBarChart from "../charts/ChangeBarChart";
import PriceLineChart from "../charts/PriceLineChart";
import Delta from "../components/Delta";
import PeriodFilter from "../components/PeriodFilter";
import StockTable from "../components/StockTable";
import { useApi } from "../hooks/useApi";
import { formatDate, formatNumber, formatRupiah, formatUsd } from "../lib/format";

const BENCHMARK = "JKSE";
const CLASS_LABEL: Record<string, string> = { crypto: "Kripto", commodity: "Komoditas" };

export default function MarketPage() {
  const [period, setPeriod] = useState<Period>("1Y");
  const [sector, setSector] = useState<string | null>(null);
  const [stock, setStock] = useState<string | null>(null);

  const summary = useApi(getMarketSummary, []);
  const bench = useApi(() => getSeries(BENCHMARK, period), [period]);
  const stockSeries = useApi(
    () => (stock ? getSeries(stock, period) : Promise.resolve(null)),
    [stock, period],
  );

  const s = summary.data;
  const ihsg = s?.benchmarks.find((b) => b.symbol === BENCHMARK);
  const sectorStocks = useMemo(
    () =>
      (s?.stocks ?? [])
        .filter((x) => x.sector === sector)
        .sort((a, b) => (b.change_pct ?? -Infinity) - (a.change_pct ?? -Infinity)),
    [s, sector],
  );
  const selectedStock = s?.stocks.find((x) => x.symbol === stock);

  const pickStock = (symbol: string) => {
    setStock(symbol);
    const st = s?.stocks.find((x) => x.symbol === symbol);
    if (st?.sector) setSector(st.sector);
  };

  if (summary.error && !s) {
    return (
      <div className="page">
        <div className="error">
          Ringkasan pasar belum tersedia ({summary.error}). Pastikan pipeline sudah berjalan, lihat
          halaman Pipeline.
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Pasar hari ini</h1>
        <span className="secondary">
          {s ? `Data per penutupan ${formatDate(s.date)}` : "Memuat…"}
        </span>
      </div>

      <div className="grid">
        <div className="card span-4">
          <div className="stat-label">IHSG</div>
          <div className="stat-value">{ihsg ? formatNumber(ihsg.close) : "–"}</div>
          <Delta value={ihsg?.change_pct} />
        </div>
        <div className="card span-4">
          <div className="stat-label">Saham dalam universe</div>
          <div className="stat-value">
            <span className="delta-up">{s?.breadth.advancers ?? "–"}</span>
            <span className="muted"> / </span>
            <span className="delta-down">{s?.breadth.decliners ?? "–"}</span>
            <span className="muted"> / {s?.breadth.unchanged ?? "–"}</span>
          </div>
          <span className="secondary">naik / turun / tetap</span>
        </div>
        <div className="card span-4">
          <div className="stat-label">Sektor terkuat</div>
          <div className="stat-value" style={{ fontSize: 20 }}>
            {s?.sectors[0]?.sector ?? "–"}
          </div>
          <Delta value={s?.sectors[0]?.avg_change_pct} />
        </div>

        <div className="span-12">
          <PeriodFilter value={period} onChange={setPeriod} />
          <div className="card">
            <h2>IHSG</h2>
            {bench.data && (
              <PriceLineChart
                name="IHSG"
                points={bench.data.points}
                format={formatNumber}
                dimmed={bench.loading}
              />
            )}
          </div>
        </div>

        <div className="card span-6">
          <h2>Top gainers</h2>
          <StockTable stocks={s?.gainers ?? []} selected={stock} onSelect={pickStock} />
        </div>
        <div className="card span-6">
          <h2>Top losers</h2>
          <StockTable stocks={s?.losers ?? []} selected={stock} onSelect={pickStock} />
        </div>

        <div className="card span-6">
          <h2>Rata-rata perubahan per sektor</h2>
          <p className="muted" style={{ margin: "-6px 0 8px", fontSize: 13 }}>
            Klik sektor untuk melihat sahamnya.
          </p>
          {s && (
            <ChangeBarChart
              ariaLabel="Rata-rata perubahan harga per sektor"
              bars={s.sectors.map((x) => ({
                label: x.sector,
                value: x.avg_change_pct,
                detail: `${x.count} saham, ${x.advancers} naik, ${x.decliners} turun`,
              }))}
              selected={sector}
              onSelect={(label) => {
                setSector(label);
                setStock(null);
              }}
            />
          )}
        </div>
        <div className="card span-6">
          <h2>{sector ? `Saham sektor ${sector}` : "Saham per sektor"}</h2>
          {sector ? (
            <StockTable stocks={sectorStocks} selected={stock} onSelect={pickStock} showVolume />
          ) : (
            <div className="hint">Pilih sektor pada grafik di samping.</div>
          )}
        </div>

        {selectedStock && (
          <div className="card span-12">
            <div className="page-head" style={{ marginBottom: 8 }}>
              <h2 style={{ margin: 0 }}>
                {selectedStock.symbol.replace(".JK", "")}{" "}
                <span className="secondary" style={{ fontWeight: 400 }}>
                  {selectedStock.name} · {selectedStock.sector}
                </span>
              </h2>
              <span>
                <strong>{formatRupiah(selectedStock.close)}</strong>{" "}
                <Delta value={selectedStock.change_pct} />{" "}
                <button type="button" className="link-button" onClick={() => setStock(null)}>
                  Tutup
                </button>
              </span>
            </div>
            {stockSeries.data && (
              <PriceLineChart
                name={selectedStock.symbol}
                points={stockSeries.data.points}
                format={formatRupiah}
                height={260}
                dimmed={stockSeries.loading}
              />
            )}
          </div>
        )}

        <div className="card span-12">
          <h2>Kripto &amp; komoditas</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Aset</th>
                  <th>Kelas</th>
                  <th className="num">Harga (IDR)</th>
                  <th className="num">Harga asli</th>
                  <th className="num">Perubahan</th>
                  <th className="num">Tanggal</th>
                </tr>
              </thead>
              <tbody>
                {(s?.others ?? []).map((o) => (
                  <tr key={o.symbol}>
                    <td>
                      <strong>{o.symbol}</strong> <span className="muted">{o.name}</span>
                    </td>
                    <td className="secondary">{CLASS_LABEL[o.asset_class] ?? o.asset_class}</td>
                    <td className="num">{formatRupiah(o.close)}</td>
                    <td className="num secondary">
                      {o.close_native != null && o.native_currency === "USD"
                        ? formatUsd(o.close_native)
                        : "–"}
                      {o.asset_class === "commodity" && " /oz"}
                    </td>
                    <td className="num">
                      <Delta value={o.change_pct} />
                    </td>
                    <td className="num secondary">{formatDate(o.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>
            Kripto diperdagangkan 24/7; harga kripto hari terakhir bisa berubah sampai hari UTC
            ditutup (07.00 WIB). Emas &amp; perak memakai harga global per troy ounce.
          </p>
        </div>
      </div>
    </div>
  );
}
