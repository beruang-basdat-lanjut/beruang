import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";

import { getMarketSummary, getSeries, type Period } from "../api/client";
import EChart from "../charts/EChart";
import Sparkline from "../charts/Sparkline";
import { areaGradient, axisLabelMono, chartColors, tooltipShell } from "../charts/theme";
import Change from "../components/Change";
import { useApi } from "../hooks/useApi";
import { usePrices } from "../data/MarketProvider";
import type { SparkPoint } from "../types/market";
import {
  formatCompactNumber,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRupiah,
  formatUsd,
  shortSymbol,
} from "../lib/format";
import { Link, useRouter } from "../lib/router";
import { usePageTitle } from "../lib/usePageTitle";

const BENCHMARK = "JKSE";

const PERIODS: [Period, string][] = [
  ["1M", "1B"],
  ["3M", "3B"],
  ["6M", "6B"],
  ["YTD", "YTD"],
  ["1Y", "1T"],
  ["3Y", "3T"],
  ["5Y", "5T"],
  ["MAX", "Maks"],
];

interface TooltipItem {
  seriesName?: string;
  marker?: string;
  value?: number | string;
  axisValue?: string;
}

function ihsgChartOption(points: { date: string; close: number }[]): EChartsOption {
  return {
    animationDuration: 600,
    grid: { left: 6, right: 8, top: 12, bottom: 26, containLabel: true },
    tooltip: {
      ...tooltipShell,
      trigger: "axis",
      axisPointer: { type: "line", lineStyle: { color: chartColors.cream, type: "dashed" } },
      formatter: (params: unknown) => {
        const item = (Array.isArray(params) ? params : [params])[0] as TooltipItem | undefined;
        const date = item?.axisValue ?? "";
        const value = Number(item?.value ?? 0);
        return `<div style="font-family:'Azeret Mono',monospace;font-size:11px;opacity:.75">${formatDate(date)}</div><strong style="font-size:14px">${formatNumber(value)}</strong>`;
      },
    },
    xAxis: {
      type: "category",
      data: points.map((point) => point.date),
      boundaryGap: false,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        ...axisLabelMono,
        color: "rgba(244, 241, 228, 0.55)",
        hideOverlap: true,
        formatter: (value: string) => value.slice(0, 7),
      },
    },
    yAxis: {
      type: "value",
      scale: true,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        ...axisLabelMono,
        color: "rgba(244, 241, 228, 0.55)",
        formatter: (value: string | number) => formatNumber(Number(value)),
      },
      splitLine: { show: false },
    },
    series: [
      {
        name: "IHSG",
        type: "line",
        data: points.map((point) => point.close),
        showSymbol: false,
        lineStyle: { width: 2, color: chartColors.cream },
        itemStyle: { color: chartColors.cream },
        areaStyle: { color: areaGradient(chartColors.cream, 0.14) },
      },
    ],
  };
}

function sparkFrom(
  series: Record<string, { adj: (number | null)[]; vol: (number | null)[] }> | undefined,
  symbol: string,
  count: number,
): SparkPoint[] {
  const raw = series?.[symbol];
  if (!raw) return [];
  const points: SparkPoint[] = [];
  for (let i = raw.adj.length - 1; i >= 0 && points.length < count; i -= 1) {
    const value = raw.adj[i];
    if (value === null || value === undefined) continue;
    points.push({ date: "", value });
  }
  return points.reverse();
}

export default function MarketPage() {
  usePageTitle("Pasar hari ini");
  const { query, navigate } = useRouter();
  const initialPeriod = query.get("periode");
  const [period, setPeriod] = useState<Period>(
    PERIODS.some(([value]) => value === initialPeriod) ? (initialPeriod as Period) : "1Y",
  );
  const [sector, setSector] = useState<string | null>(query.get("sektor"));
  const summary = useApi(getMarketSummary, []);
  const bench = useApi(() => getSeries(BENCHMARK, period), [period]);
  const pricesState = usePrices();

  const s = summary.data;
  const ihsg = s?.benchmarks.find((item) => item.symbol === BENCHMARK);

  const setPeriodParam = (next: Period) => {
    setPeriod(next);
    const params = new URLSearchParams(query);
    if (next === "1Y") params.delete("periode");
    else params.set("periode", next);
    const qs = params.toString();
    navigate(`/${qs ? `?${qs}` : ""}`, { replace: true, scroll: false });
  };

  const selectSector = (name: string | null) => {
    setSector(name);
    const params = new URLSearchParams(query);
    if (name) params.set("sektor", name);
    else params.delete("sektor");
    const qs = params.toString();
    navigate(`/${qs ? `?${qs}` : ""}`, { replace: true, scroll: false });
  };

  const sectorStocks = useMemo(
    () =>
      (s?.stocks ?? [])
        .filter((stock) => stock.sector === sector)
        .sort((a, b) => (b.change_pct ?? -Infinity) - (a.change_pct ?? -Infinity)),
    [s, sector],
  );

  const classCards = useMemo(() => {
    if (!s) return [];
    interface ClassCard {
      cls: "stock" | "crypto" | "commodity";
      label: string;
      count: number;
      change: number;
      best?: { symbol: string };
      worst?: { symbol: string };
      advancers: number;
      decliners: number;
    }
    const stockChanges = s.stocks.map((stock) => stock.change_pct ?? 0);
    const stockSorted = [...s.stocks].sort(
      (a, b) => (b.change_pct ?? -Infinity) - (a.change_pct ?? -Infinity),
    );
    const cards: ClassCard[] = [
      {
        cls: "stock",
        label: "Saham",
        count: s.stocks.length,
        change: stockChanges.length
          ? stockChanges.reduce((sum, value) => sum + value, 0) / stockChanges.length
          : 0,
        best: stockSorted[0],
        worst: stockSorted[stockSorted.length - 1],
        advancers: stockChanges.filter((value) => value > 0).length,
        decliners: stockChanges.filter((value) => value < 0).length,
      },
    ];
    for (const cls of ["crypto", "commodity"] as const) {
      const rows = s.others.filter((other) => other.asset_class === cls);
      const changes = rows.map((row) => row.change_pct ?? 0);
      const sorted = [...rows].sort(
        (a, b) => (b.change_pct ?? -Infinity) - (a.change_pct ?? -Infinity),
      );
      cards.push({
        cls,
        label: cls === "crypto" ? "Kripto" : "Komoditas",
        count: rows.length,
        change: changes.length
          ? changes.reduce((sum, value) => sum + value, 0) / changes.length
          : 0,
        best: sorted[0],
        worst: sorted[sorted.length - 1],
        advancers: changes.filter((value) => value > 0).length,
        decliners: changes.filter((value) => value < 0).length,
      });
    }
    return cards;
  }, [s]);

  const ihsgSpark = useMemo(
    () => sparkFrom(pricesState.prices?.series, BENCHMARK, 130),
    [pricesState.prices],
  );
  const classSparks = useMemo(
    () => ({
      stock: ihsgSpark,
      crypto: sparkFrom(pricesState.prices?.series, "BTC", 60),
      commodity: sparkFrom(pricesState.prices?.series, "GOLD", 60),
    }),
    [ihsgSpark, pricesState.prices],
  );

  if (summary.loading && !s) {
    return (
      <div className="page" aria-busy="true">
        <div className="skeleton skeleton-hero" />
        <div className="skeleton skeleton-strip" />
        <div className="skeleton skeleton-table" />
      </div>
    );
  }

  if (summary.error && !s) {
    return (
      <div className="state-panel">
        <h1>Ringkasan pasar belum tersedia</h1>
        <p>{summary.error} Pastikan pipeline ETL sudah berjalan, lalu cek halaman Pipeline.</p>
        <button type="button" className="btn btn-primary" onClick={summary.refetch}>
          Coba lagi
        </button>
      </div>
    );
  }
  if (!s || !ihsg) return null;

  const breadthTotal = Math.max(1, s.breadth.advancers + s.breadth.decliners + s.breadth.unchanged);
  const maxSectorChange = Math.max(...s.sectors.map((item) => Math.abs(item.avg_change_pct)), 1);

  return (
    <div className="page home-page">
      <div className="home-hero">
        <section className="market-hero" aria-label="Ringkasan IHSG">
          <div className="market-hero-top">
            <div>
              <span className="hero-kicker">IHSG · Penutupan {formatDate(ihsg.date)}</span>
              <span className="hero-sub">Indeks Harga Saham Gabungan</span>
            </div>
            <span className="hero-session">
              {s.generated_at
                ? `Diperbarui ${formatDateTime(s.generated_at)}`
                : "Yahoo Finance EOD"}
            </span>
          </div>
          <div className="hero-value-row">
            <strong className="hero-value">{formatNumber(ihsg.close)}</strong>
            <Change value={(ihsg.change_pct ?? 0) / 100} size="lg" />
          </div>
          <p className="hero-copy">
            Ringkasan pasar memakai harga penutupan harian, bukan harga berjalan. Saham, kripto, dan
            komoditas diperbarui setelah data EOD masuk lewat pipeline.
          </p>
          <div className="hero-spark">
            <Sparkline
              points={ihsgSpark}
              tone={(ihsg.change_pct ?? 0) >= 0 ? "up" : "down"}
              height={56}
              label="Tren IHSG satu tahun terakhir"
            />
          </div>
          <div className="hero-chart-bar">
            <span className="hero-chart-label">Grafik penutupan IHSG</span>
            <div className="range-tabs range-tabs-dark" role="group" aria-label="Periode grafik">
              {PERIODS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={period === value ? "is-active" : ""}
                  aria-pressed={period === value}
                  onClick={() => setPeriodParam(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <EChart
            option={ihsgChartOption(bench.data?.points ?? [])}
            height={220}
            ariaLabel={`Grafik penutupan IHSG periode ${period}`}
          />
          <div className="hero-foot">
            <span>Benchmark satu-satunya: IHSG</span>
            <span>Data EOD harian, dikonversi ke rupiah bila perlu</span>
          </div>
        </section>

        <aside className="home-side" aria-label="Breadth dan mover harian">
          <div className="breadth-strip" role="img" aria-label="Breadth saham hari ini">
            <div>
              <span className="breadth-label">Breadth saham</span>
              <span className="breadth-summary">
                <strong>
                  {s.breadth.advancers} naik · {s.breadth.decliners} turun · {s.breadth.unchanged}{" "}
                  tetap
                </strong>
              </span>
            </div>
            <div className="breadth-bar" aria-hidden="true">
              <span
                className="breadth-up"
                style={{ width: `${(s.breadth.advancers / breadthTotal) * 100}%` }}
              />
              <span
                className="breadth-flat"
                style={{ width: `${(s.breadth.unchanged / breadthTotal) * 100}%` }}
              />
              <span
                className="breadth-down"
                style={{ width: `${(s.breadth.decliners / breadthTotal) * 100}%` }}
              />
            </div>
            <div className="breadth-counts">
              <span>{s.stocks.length} saham universe</span>
            </div>
          </div>

          <div className="movers-grid">
            {[
              { title: "Top gainers", rows: s.gainers },
              { title: "Top losers", rows: s.losers },
            ].map((panel) => (
              <section className="mover-panel" key={panel.title}>
                <div className="mover-head">
                  <h3>{panel.title}</h3>
                  <span className="mover-hint">klik untuk detail</span>
                </div>
                <ul className="mover-list">
                  {panel.rows.map((stock, index) => (
                    <li className="mover-row" key={stock.symbol}>
                      <span className="mover-rank">{index + 1}</span>
                      <Link to={`/instrumen/${stock.symbol}`} className="mover-name">
                        <strong>{shortSymbol(stock.symbol)}</strong>
                        <span>{stock.name}</span>
                      </Link>
                      <Change value={(stock.change_pct ?? 0) / 100} size="sm" />
                    </li>
                  ))}
                  {panel.rows.length === 0 ? (
                    <li className="mover-row">
                      <span className="mover-rank">–</span>
                      <span className="mover-name">
                        <strong>—</strong>
                        <span>Belum ada data</span>
                      </span>
                    </li>
                  ) : null}
                </ul>
              </section>
            ))}
          </div>
        </aside>
      </div>

      <section className="home-section" aria-label="Ringkasan kelas aset">
        <div className="section-head">
          <div>
            <h2>Kelas aset</h2>
            <p>Perubahan rata-rata hari penutupan terakhir untuk tiap kelas.</p>
          </div>
        </div>
        <div className="class-grid">
          {classCards.map((card) => {
            const spark = classSparks[card.cls];
            const total = Math.max(1, card.advancers + card.decliners);
            return (
              <article className={`class-card class-${card.cls}`} key={card.cls}>
                <div className="class-card-head">
                  <span className="class-name">{card.label}</span>
                  <span className="class-count">{card.count} aset</span>
                </div>
                <div className="class-card-value">
                  <Change value={card.change / 100} size="md" />
                  <span className="class-caption">rata-rata harian</span>
                </div>
                <div className="class-spark">
                  <Sparkline
                    points={spark}
                    tone={
                      card.cls === "commodity" ? "amber" : card.cls === "crypto" ? "neutral" : "up"
                    }
                    height={40}
                    label={`Tren ${card.label}`}
                  />
                  <span>
                    {card.cls === "stock"
                      ? "Proksi: IHSG"
                      : card.cls === "crypto"
                        ? "Proksi: BTC"
                        : "Proksi: emas"}
                  </span>
                </div>
                <div className="class-breadth">
                  <div className="class-breadth-bar" aria-hidden="true">
                    <span
                      className="breadth-up"
                      style={{ width: `${(card.advancers / total) * 100}%` }}
                    />
                    <span
                      className="breadth-down"
                      style={{ width: `${(card.decliners / total) * 100}%` }}
                    />
                  </div>
                  <span>
                    {card.advancers} naik / {card.decliners} turun
                  </span>
                </div>
                <div className="class-card-foot">
                  <span>
                    Terbaik <strong>{card.best ? shortSymbol(card.best.symbol) : "—"}</strong>
                  </span>
                  <span>
                    Terburuk <strong>{card.worst ? shortSymbol(card.worst.symbol) : "—"}</strong>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="home-section" aria-label="Rata-rata perubahan sektor">
        <div className="section-head">
          <div>
            <h2>Sektor</h2>
            <p>Klik satu sektor untuk melihat saham di dalamnya.</p>
          </div>
        </div>
        <div className="sector-layout">
          <div className="sector-list">
            {s.sectors.map((item) => (
              <button
                type="button"
                className={`sector-row ${sector === item.sector ? "is-active" : ""}`}
                key={item.sector}
                onClick={() => selectSector(sector === item.sector ? null : item.sector)}
                aria-pressed={sector === item.sector}
              >
                <span>
                  <span className="sector-name">{item.sector}</span>
                  <span className="sector-count">{item.count} saham</span>
                </span>
                <span className="sector-track">
                  <span
                    className={`sector-fill ${item.avg_change_pct >= 0 ? "is-up" : "is-down"}`}
                    style={{
                      width: `${Math.min(100, (Math.abs(item.avg_change_pct) / maxSectorChange) * 100)}%`,
                    }}
                  />
                </span>
                <span className="sector-value">
                  {item.avg_change_pct >= 0 ? "+" : "−"}
                  {formatNumber(Math.abs(item.avg_change_pct))}%
                </span>
              </button>
            ))}
          </div>
          <aside className="sector-detail">
            {sector ? (
              <>
                <div className="sector-detail-head">
                  <div>
                    <span className="closing-label">Saham sektor</span>
                    <h3>{sector}</h3>
                  </div>
                  <div className="sector-detail-stats">
                    <span>{sectorStocks.length} saham</span>
                  </div>
                </div>
                <ul className="sector-stock-list">
                  {sectorStocks.map((stock) => (
                    <li className="sector-stock-row" key={stock.symbol}>
                      <Link to={`/instrumen/${stock.symbol}`}>
                        <strong>{shortSymbol(stock.symbol)}</strong>
                        <span>{stock.name}</span>
                      </Link>
                      <span className="sector-stock-price">
                        {formatRupiah(stock.close)}
                        {stock.volume ? ` · ${formatCompactNumber(stock.volume)} lembar` : ""}
                      </span>
                      <Change value={(stock.change_pct ?? 0) / 100} size="sm" />
                    </li>
                  ))}
                  {sectorStocks.length === 0 ? (
                    <li className="sector-stock-row">
                      <span>
                        <strong>—</strong>
                        <span>Tidak ada saham pada sektor ini.</span>
                      </span>
                    </li>
                  ) : null}
                </ul>
              </>
            ) : (
              <div className="sector-placeholder">
                <h3>Pilih sektor</h3>
                <p>
                  Daftar di sebelah menampilkan perubahan rata-rata per sektor. Klik satu sektor
                  untuk membuka sahamnya di panel ini.
                </p>
              </div>
            )}
          </aside>
        </div>
      </section>

      <section className="home-section" aria-label="Kripto dan komoditas">
        <div className="section-head">
          <div>
            <h2>Kripto &amp; komoditas</h2>
            <p>Harga dalam rupiah memakai kurs penutupan; harga asli ditampilkan bila ada.</p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <caption className="sr-only">Harga kripto dan komoditas penutupan terakhir</caption>
            <thead>
              <tr>
                <th scope="col">Aset</th>
                <th scope="col">Kelas</th>
                <th scope="col" className="is-numeric">
                  Harga (IDR)
                </th>
                <th scope="col" className="is-numeric">
                  Harga asli
                </th>
                <th scope="col" className="is-numeric">
                  Perubahan
                </th>
                <th scope="col" className="is-numeric">
                  Tanggal
                </th>
              </tr>
            </thead>
            <tbody>
              {s.others.map((other) => (
                <tr key={other.symbol}>
                  <th scope="row">
                    <Link to={`/instrumen/${other.symbol}`} className="table-link">
                      <strong>{shortSymbol(other.symbol)}</strong>
                      <span>{other.name}</span>
                    </Link>
                  </th>
                  <td>{other.asset_class === "crypto" ? "Kripto" : "Komoditas"}</td>
                  <td className="is-numeric">{formatRupiah(other.close)}</td>
                  <td className="is-numeric">
                    {other.close_native != null && other.native_currency === "USD"
                      ? `${formatUsd(other.close_native)}${other.asset_class === "commodity" ? " / troy oz" : ""}`
                      : "—"}
                  </td>
                  <td className="is-numeric">
                    <Change value={(other.change_pct ?? 0) / 100} size="sm" />
                  </td>
                  <td className="is-numeric">{formatDate(other.date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="closing-note">
        <div>
          <span className="closing-label">Catatan data</span>
          <p>
            Data per penutupan {formatDate(s.date)}. Kripto diperdagangkan 24/7 sehingga harga hari
            terakhirnya bisa lebih baru daripada saham. Emas dan perak memakai harga global per troy
            ounce. Daftar saham mengikuti anggota IDX30 saat seed dibuat, jadi ada survivorship
            bias.
          </p>
        </div>
        <div>
          <span className="closing-label">Disclaimer</span>
          <p>
            Bukan saran investasi. Hasil masa lalu tidak menjamin hasil masa depan. Untuk
            penghitungan portofolio, gunakan halaman simulator.
          </p>
          <Link to="/simulator" className="text-link">
            Buka simulator
          </Link>
        </div>
      </div>
    </div>
  );
}
