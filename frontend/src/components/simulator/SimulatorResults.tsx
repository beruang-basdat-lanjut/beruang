import { useEffect, useMemo, useState } from "react";
import type { ECElementEvent, EChartsOption } from "echarts";

import EChart from "../../charts/EChart";
import {
  areaGradient,
  axisLabelMono,
  chartColors,
  seriesPalette,
  tooltipShell,
  withAlpha,
} from "../../charts/theme";
import Change from "../Change";
import Drawer from "../Drawer";
import Segmented from "../Segmented";
import { ArrowUpRightIcon, CheckIcon, ShareIcon } from "../icons";
import type { SimulationResult, PerformanceResult } from "../../lib/backtest";
import {
  formatCompactRupiah,
  formatDate,
  formatDecimal,
  formatPercent,
  formatPercentOne,
  formatRupiah,
  shortSymbol,
} from "../../lib/format";
import { PORTFOLIO_COLORS } from "../../lib/presets";
import { Link } from "../../lib/router";
import {
  assetClassLabel,
  instrumentClass,
  type AssetClass,
  type MarketSnapshot,
} from "../../types/market";

const monthLabels = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

interface TooltipItem {
  seriesName?: string;
  marker?: string;
  name?: string;
  value?: number | string | { value?: number | string };
  dataIndex?: number;
  axisValue?: string;
  percent?: number;
}

function tooltipItems(params: unknown): TooltipItem[] {
  return Array.isArray(params) ? (params as TooltipItem[]) : [params as TooltipItem];
}

function tooltipValue(item: TooltipItem): number {
  if (typeof item.value === "number") return item.value;
  if (typeof item.value === "string") return Number(item.value);
  if (item.value && typeof item.value === "object") return Number(item.value.value ?? 0);
  return 0;
}

function portfolioColor(id: string): string {
  return PORTFOLIO_COLORS[id] ?? chartColors.soft;
}

function metricRow(
  label: string,
  value: (result: PerformanceResult) => string,
  tone?: (result: PerformanceResult) => string,
) {
  return { label, value, tone };
}

const rows = [
  metricRow("Nilai akhir", (result) => formatRupiah(result.finalValue)),
  metricRow("Total investasi", (result) => formatRupiah(result.invested)),
  metricRow(
    "Laba / rugi",
    (result) => formatRupiah(result.profit),
    (result) => (result.profit >= 0 ? "is-up" : "is-down"),
  ),
  metricRow(
    "Total return (TWR)",
    (result) => formatPercent(result.metrics.totalReturn),
    (result) => (result.metrics.totalReturn >= 0 ? "is-up" : "is-down"),
  ),
  metricRow("CAGR", (result) => formatPercent(result.metrics.cagr)),
  metricRow("Tahun terbaik", (result) =>
    result.metrics.bestYear
      ? `${result.metrics.bestYear.year}: ${formatPercent(result.metrics.bestYear.ret)}`
      : "—",
  ),
  metricRow("Tahun terburuk", (result) =>
    result.metrics.worstYear
      ? `${result.metrics.worstYear.year}: ${formatPercent(result.metrics.worstYear.ret)}`
      : "—",
  ),
  metricRow("Volatilitas", (result) =>
    result.metrics.volatility === null ? "—" : formatPercent(result.metrics.volatility),
  ),
  metricRow("Max drawdown", (result) => formatPercent(result.metrics.maxDrawdown)),
  metricRow("Sharpe", (result) =>
    result.metrics.sharpe === null ? "—" : formatDecimal(result.metrics.sharpe),
  ),
  metricRow("Sortino", (result) =>
    result.metrics.sortino === null ? "—" : formatDecimal(result.metrics.sortino),
  ),
  metricRow("Korelasi IHSG", (result) =>
    result.kind === "benchmark" || result.metrics.correlation === null
      ? "—"
      : formatDecimal(result.metrics.correlation),
  ),
  metricRow("Bulan positif", (result) =>
    result.metrics.months ? `${result.metrics.positiveMonths} / ${result.metrics.months}` : "—",
  ),
];

export default function SimulatorResults({
  result,
  market,
  shareUrl,
}: {
  result: SimulationResult;
  market: MarketSnapshot;
  shareUrl: string;
}) {
  const [selectedId, setSelectedId] = useState(result.portfolios[0]?.id ?? "A");
  const [logScale, setLogScale] = useState(false);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [assetSymbol, setAssetSymbol] = useState<string | null>(null);
  const [dateIndex, setDateIndex] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const instrumentBySymbol = useMemo(
    () => new Map(market.instruments.map((instrument) => [instrument.symbol, instrument])),
    [market.instruments],
  );

  useEffect(() => {
    setSelectedId(result.portfolios[0]?.id ?? "A");
    setSelectedYear(null);
    setAssetSymbol(null);
    setDateIndex(null);
    setLogScale(false);
  }, [result]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const selected =
    result.portfolios.find((portfolio) => portfolio.id === selectedId) ?? result.portfolios[0];
  if (!selected) throw new Error("Simulation result has no portfolios");
  const comparison = useMemo(() => [...result.portfolios, result.benchmark], [result]);
  const dates = selected.dates;
  const assetRows = selected.finalAllocation;
  const assetPosition = assetSymbol
    ? selected.finalAllocation.find((position) => position.symbol === assetSymbol)
    : undefined;
  const assetInstrument = assetSymbol ? instrumentBySymbol.get(assetSymbol) : undefined;
  const initialPosition = assetSymbol
    ? selected.initialAllocation.find((position) => position.symbol === assetSymbol)
    : undefined;
  const dateDetail =
    dateIndex !== null && selected.dates[dateIndex]
      ? {
          date: selected.dates[dateIndex],
          value: selected.values[dateIndex],
          invested: selected.investedSeries[dateIndex],
          previous: selected.values[dateIndex - 1] ?? selected.values[dateIndex],
          positions: selected.assetValues
            ? Object.entries(selected.assetValues).map(([symbol, values]) => ({
                symbol,
                value: values[dateIndex] ?? 0,
              }))
            : [],
        }
      : null;

  const monthlyRows = selected.annual.map((year) => ({
    year: year.year,
    ret: year.ret,
    months: Array.from({ length: 12 }, (_, index) => {
      const match = year.months.find((month) => month.month === index + 1);
      return match?.ret ?? null;
    }),
  }));

  const growthOption = useMemo<EChartsOption>(() => {
    const series = comparison.map((performance) => ({
      id: performance.id,
      name: performance.label,
      type: "line" as const,
      data: performance.values,
      showSymbol: false,
      symbol: "circle",
      symbolSize: 5,
      triggerLineEvent: true,
      lineStyle: {
        width: performance.kind === "benchmark" ? 1.6 : 2.2,
        color: portfolioColor(performance.id),
        type: performance.kind === "benchmark" ? ("dashed" as const) : ("solid" as const),
      },
      itemStyle: { color: portfolioColor(performance.id) },
      emphasis: { focus: "series" as const },
      z: performance.kind === "benchmark" ? 1 : 3,
    }));
    return {
      animationDuration: 700,
      grid: { left: 8, right: 16, top: 18, bottom: 42, containLabel: true },
      legend: {
        bottom: 0,
        left: 0,
        icon: "roundRect",
        itemWidth: 14,
        itemHeight: 3,
        itemGap: 18,
        textStyle: { color: chartColors.soft, fontSize: 12 },
      },
      tooltip: {
        ...tooltipShell,
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: chartColors.sage, type: "dashed" } },
        formatter: (params: unknown) => {
          const items = tooltipItems(params);
          const index = items[0]?.dataIndex ?? 0;
          const date = dates[index] ?? "";
          const invested = selected.investedSeries[index] ?? 0;
          const lines = items
            .map(
              (item) =>
                `<div style="display:flex;justify-content:space-between;gap:20px;margin-top:6px"><span>${item.marker ?? ""}${item.seriesName}</span><strong style="font-family:'Azeret Mono',monospace">${formatCompactRupiah(tooltipValue(item))}</strong></div>`,
            )
            .join("");
          return `<div style="min-width:220px"><div style="font-family:'Azeret Mono',monospace;font-size:11px;opacity:.7">${formatDate(date)}</div>${lines}<div style="border-top:1px solid rgba(244,241,228,.18);margin-top:8px;padding-top:7px;font-size:11px;color:#c5cdc2">Total investasi ${formatCompactRupiah(invested)}</div></div>`;
        },
      },
      xAxis: {
        type: "category",
        data: dates,
        boundaryGap: ["2%", "2%"],
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          ...axisLabelMono,
          hideOverlap: true,
          formatter: (value: string) => value.slice(0, 7),
        },
      },
      yAxis: {
        type: logScale ? "log" : "value",
        logBase: 10,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          ...axisLabelMono,
          formatter: (value: string | number) => formatCompactRupiah(Number(value)),
        },
        splitLine: { lineStyle: { color: chartColors.grid, type: "dashed" } },
      },
      series,
    };
  }, [comparison, dates, logScale, selected.investedSeries]);

  const annualOption = useMemo<EChartsOption>(() => {
    const annual = selected.annual;
    const annualBenchmark = result.benchmark.annual;
    const categories = annual.map((year) => String(year.year));
    const selectedColor = portfolioColor(selected.id);
    return {
      animationDuration: 500,
      grid: { left: 8, right: 12, top: 20, bottom: 30, containLabel: true },
      legend: {
        bottom: 0,
        left: 0,
        icon: "roundRect",
        itemWidth: 12,
        itemHeight: 3,
        textStyle: { color: chartColors.soft, fontSize: 12 },
      },
      tooltip: {
        ...tooltipShell,
        trigger: "axis",
        axisPointer: { type: "shadow", shadowStyle: { color: "rgba(22,32,27,.05)" } },
        formatter: (params: unknown) => {
          const items = tooltipItems(params);
          const year = items[0]?.axisValue ?? "";
          return `<div style="font-family:'Azeret Mono',monospace;font-size:11px;opacity:.7">${year}</div>${items
            .map(
              (item) =>
                `<div style="display:flex;justify-content:space-between;gap:18px;margin-top:5px"><span>${item.marker ?? ""}${item.seriesName}</span><strong>${formatPercent(tooltipValue(item))}</strong></div>`,
            )
            .join("")}`;
        },
      },
      xAxis: {
        type: "category",
        data: categories,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { ...axisLabelMono, color: chartColors.soft },
      },
      yAxis: {
        type: "value",
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          ...axisLabelMono,
          formatter: (value: string | number) => `${formatDecimal(Number(value) * 100)}%`,
        },
        splitLine: { lineStyle: { color: chartColors.grid, type: "dashed" } },
      },
      series: [
        {
          name: selected.label,
          type: "bar",
          data: annual.map((year) => ({
            value: year.ret,
            itemStyle: {
              color: selectedColor,
              opacity: selectedYear === null || selectedYear === year.year ? 1 : 0.3,
              borderRadius: [2, 2, 0, 0],
            },
          })),
          barWidth: 13,
        },
        {
          name: "IHSG",
          type: "bar",
          data: annualBenchmark.map((year) => ({
            value: year.ret,
            itemStyle: {
              color: "#b9c0ae",
              opacity: selectedYear === null || selectedYear === year.year ? 1 : 0.3,
              borderRadius: [2, 2, 0, 0],
            },
          })),
          barWidth: 13,
        },
      ],
    };
  }, [result.benchmark.annual, selected, selectedYear]);

  const drawdownOption = useMemo<EChartsOption>(
    () => ({
      grid: { left: 8, right: 16, top: 18, bottom: 38, containLabel: true },
      tooltip: {
        ...tooltipShell,
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: chartColors.sage, type: "dashed" } },
        formatter: (params: unknown) => {
          const items = tooltipItems(params);
          const date = items[0]?.axisValue ?? "";
          return `<div style="font-family:'Azeret Mono',monospace;font-size:11px;opacity:.7">${formatDate(date)}</div>${items
            .map(
              (item) =>
                `<div style="display:flex;justify-content:space-between;gap:18px;margin-top:5px"><span>${item.marker ?? ""}${item.seriesName}</span><strong>${formatPercent(tooltipValue(item))}</strong></div>`,
            )
            .join("")}`;
        },
      },
      legend: {
        bottom: 0,
        left: 0,
        icon: "roundRect",
        itemWidth: 14,
        itemHeight: 3,
        textStyle: { color: chartColors.soft, fontSize: 12 },
      },
      xAxis: {
        type: "category",
        data: selected.dates,
        boundaryGap: false,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          ...axisLabelMono,
          hideOverlap: true,
          formatter: (value: string) => value.slice(0, 7),
        },
      },
      yAxis: {
        type: "value",
        max: 0,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          ...axisLabelMono,
          formatter: (value: string | number) => `${formatDecimal(Number(value) * 100)}%`,
        },
        splitLine: { lineStyle: { color: chartColors.grid, type: "dashed" } },
      },
      series: [
        {
          name: selected.label,
          type: "line",
          data: selected.drawdown.map((point) => point.value),
          showSymbol: false,
          lineStyle: { width: 1.7, color: portfolioColor(selected.id) },
          itemStyle: { color: portfolioColor(selected.id) },
          areaStyle: { color: areaGradient(portfolioColor(selected.id), 0.18) },
        },
        {
          name: "IHSG",
          type: "line",
          data: result.benchmark.drawdown.map((point) => point.value),
          showSymbol: false,
          lineStyle: { width: 1.2, color: chartColors.sage, type: "dashed" },
          itemStyle: { color: chartColors.sage },
        },
      ],
    }),
    [result.benchmark.drawdown, selected],
  );

  const donutData = useMemo(
    () =>
      assetRows.map((position, index) => ({
        name: shortSymbol(position.symbol),
        value: position.value,
        itemStyle: { color: seriesPalette[index % seriesPalette.length] },
      })),
    [assetRows],
  );

  const donutOption = useMemo<EChartsOption>(
    () => ({
      tooltip: {
        ...tooltipShell,
        trigger: "item",
        formatter: (params: unknown) => {
          const item = tooltipItems(params)[0];
          return `<div style="font-size:11px;opacity:.7">${item?.name}</div><strong style="font-size:15px">${formatRupiah(tooltipValue(item))}</strong><div style="margin-top:4px;color:#c5cdc2">${formatPercent((item?.percent ?? 0) / 100)} dari portofolio</div>`;
        },
      },
      title: {
        text: formatCompactRupiah(selected.finalValue),
        subtext: "nilai akhir",
        left: "center",
        top: "37%",
        textAlign: "center",
        textStyle: {
          fontFamily: '"Azeret Mono", monospace',
          fontSize: 19,
          fontWeight: 500,
          color: chartColors.ink,
        },
        subtextStyle: {
          color: chartColors.muted,
          fontSize: 11,
          fontFamily: '"Schibsted Grotesk", sans-serif',
        },
      },
      series: [
        {
          type: "pie",
          radius: ["57%", "80%"],
          center: ["50%", "48%"],
          avoidLabelOverlap: false,
          itemStyle: { borderColor: "#faf9f2", borderWidth: 3 },
          label: { show: false },
          emphasis: { scale: true, scaleSize: 5 },
          data: donutData,
        },
      ],
    }),
    [donutData, selected.finalValue],
  );

  const selectedYearData = monthlyRows.find((row) => row.year === selectedYear);

  const classGroups = useMemo(() => {
    const groups = new Map<
      string,
      { cls: AssetClass | null; positions: typeof assetRows; total: number }
    >();
    for (const position of assetRows) {
      const instrument = instrumentBySymbol.get(position.symbol);
      const cls = instrument ? instrumentClass(instrument) : null;
      const key = cls ?? "other";
      const group = groups.get(key) ?? { cls, positions: [], total: 0 };
      group.positions.push(position);
      group.total += position.value;
      groups.set(key, group);
    }
    return [...groups.entries()].sort(([, a], [, b]) => b.total - a.total);
  }, [assetRows, instrumentBySymbol]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      window.prompt("Salin tautan simulasi ini:", shareUrl);
    }
  };

  return (
    <section className="sim-results" aria-labelledby="results-heading">
      <div className="results-head">
        <div>
          <span className="results-kicker">Hasil simulasi</span>
          <h2 id="results-heading">
            {formatDate(result.start)} – {formatDate(result.end)}
          </h2>
          <p className="results-meta">
            Modal awal {formatRupiah(result.initialCapital)}
            {result.contribution > 0
              ? `, kontribusi ${formatRupiah(result.contribution)} / bulan`
              : ""}
            {" / "}
            Rebalancing{" "}
            {
              { none: "tidak ada", monthly: "bulanan", quarterly: "kuartalan", yearly: "tahunan" }[
                result.rebalance
              ]
            }
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-small" onClick={copyLink}>
          {copied ? <CheckIcon width={16} height={16} /> : <ShareIcon width={16} height={16} />}
          {copied ? "Tautan disalin" : "Salin tautan"}
        </button>
      </div>

      {result.startClamp || result.endClamp || result.weightNotices.length ? (
        <div className="result-notices">
          {result.startClamp ? (
            <p>
              Periode diminta {formatDate(result.startClamp.requested)}, tetapi dimulai{" "}
              {formatDate(result.startClamp.actual)} karena{" "}
              {result.startClamp.symbols.map(shortSymbol).join(", ") || "aset terpilih"} baru
              tersedia sejak saat itu.
            </p>
          ) : null}
          {result.endClamp ? (
            <p>
              Tanggal akhir disesuaikan ke {formatDate(result.endClamp.actual)} karena data terbaru
              hanya sampai tanggal tersebut.
            </p>
          ) : null}
          {result.weightNotices.map((notice) => (
            <p key={notice.portfolio}>
              Bobot {notice.portfolio} berjumlah {formatDecimal(notice.total)}%; bobot dinormalkan
              saat perhitungan.
            </p>
          ))}
        </div>
      ) : null}

      <div className="portfolio-switch" role="group" aria-label="Pilih portofolio untuk rincian">
        {result.portfolios.map((portfolio) => (
          <button
            key={portfolio.id}
            type="button"
            aria-pressed={selected.id === portfolio.id}
            className={`portfolio-switch-button ${selected.id === portfolio.id ? "is-active" : ""}`}
            onClick={() => setSelectedId(portfolio.id)}
          >
            <span className="portfolio-dot" style={{ background: portfolioColor(portfolio.id) }} />
            {portfolio.label}
          </button>
        ))}
        <span className="portfolio-switch-note">Rincian di bawah mengikuti pilihan ini.</span>
      </div>

      <div className="result-lead">
        <div className="result-lead-main">
          <span className="result-lead-label">Nilai akhir {selected.label}</span>
          <strong className="result-lead-value">{formatRupiah(selected.finalValue)}</strong>
          <div className="result-lead-sub">
            <Change
              value={selected.invested > 0 ? selected.finalValue / selected.invested - 1 : 0}
              size="md"
            />
            <span>dari total investasi</span>
          </div>
        </div>
        <div className="result-facts">
          <div>
            <span>Modal awal</span>
            <strong>{formatRupiah(result.initialCapital)}</strong>
          </div>
          <div>
            <span>Total investasi</span>
            <strong>{formatRupiah(selected.invested)}</strong>
          </div>
          <div>
            <span>Kontribusi</span>
            <strong>{formatRupiah(selected.contributions)}</strong>
          </div>
          <div>
            <span>Laba / rugi</span>
            <strong className={selected.profit >= 0 ? "is-up" : "is-down"}>
              {formatRupiah(selected.profit)}
            </strong>
          </div>
        </div>
      </div>

      <div className="comparison-block">
        <div className="subhead">
          <h3>Perbandingan metrik</h3>
          <span>Return risiko memakai data bulanan; CAGR memakai hari kalender.</span>
        </div>
        <div className="table-scroll">
          <table className="data-table comparison-table">
            <caption className="sr-only">Perbandingan metrik portofolio dan benchmark IHSG</caption>
            <thead>
              <tr>
                <th scope="col">Metrik</th>
                {comparison.map((performance) => (
                  <th scope="col" key={performance.id}>
                    <span className="table-series">
                      <span
                        className="portfolio-dot"
                        style={{ background: portfolioColor(performance.id) }}
                      />
                      {performance.label}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {comparison.map((performance) => (
                    <td
                      key={performance.id}
                      className={row.tone ? row.tone(performance) : undefined}
                    >
                      {row.value(performance)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {result.contribution > 0 ? (
          <p className="table-note">
            Kontribusi bulanan diterapkan di akhir bulan. Metrik return memakai indeks time-weighted
            agar arus kontribusi tidak menggelembungkan hasil.
          </p>
        ) : null}
      </div>

      <div className="chart-block growth-block">
        <div className="subhead chart-subhead">
          <div>
            <h3>Pertumbuhan nilai</h3>
            <span>Klik titik pada grafik untuk melihat rincian aset pada tanggal itu.</span>
          </div>
          <Segmented
            value={logScale ? "log" : "linear"}
            options={[
              { value: "linear", label: "Linear" },
              { value: "log", label: "Log" },
            ]}
            onChange={(value) => setLogScale(value === "log")}
            label="Skala grafik pertumbuhan"
            size="sm"
          />
        </div>
        <EChart
          option={growthOption}
          height="clamp(280px, 38vw, 390px)"
          ariaLabel={`Grafik pertumbuhan nilai ${selected.label} dibanding IHSG`}
          onCanvasClick={(point, instance) => {
            if (point[1] > instance.getHeight() - 38) return;
            const converted = instance.convertFromPixel({ seriesIndex: 0 }, point);
            if (!Array.isArray(converted)) return;
            const index = Math.round(converted[0]);
            if (Number.isFinite(index) && index >= 0 && index < dates.length) {
              setDateIndex(index);
            }
          }}
        />
        {result.contribution > 0 ? (
          <p className="chart-note">Nilai pada grafik termasuk kontribusi bulanan.</p>
        ) : null}
      </div>

      <div className="results-duo">
        <div className="chart-block">
          <div className="subhead">
            <h3>Return tahunan</h3>
            <span>Klik batang tahun untuk membaca return bulanannya.</span>
          </div>
          <EChart
            option={annualOption}
            height={280}
            ariaLabel={`Return tahunan ${selected.label} dan IHSG`}
            onCanvasClick={(point, instance) => {
              if (point[1] > instance.getHeight() - 26) return;
              const converted = instance.convertFromPixel({ seriesIndex: 0 }, point);
              if (!Array.isArray(converted)) return;
              const index = Math.round(converted[0]);
              const year = selected.annual[index]?.year;
              if (year) setSelectedYear(year);
            }}
          />
          <div className="year-detail" aria-live="polite">
            {selectedYearData ? (
              <>
                <div className="year-detail-head">
                  <strong>{selectedYearData.year}</strong>
                  <span className={selectedYearData.ret >= 0 ? "is-up" : "is-down"}>
                    {formatPercent(selectedYearData.ret)}
                  </span>
                </div>
                <div className="year-detail-months">
                  {selectedYearData.months.map((value, index) => (
                    <span
                      key={monthLabels[index]}
                      title={`${monthLabels[index]} ${selectedYearData.year}`}
                    >
                      <small>{monthLabels[index]}</small>
                      <b className={value === null ? "" : value >= 0 ? "is-up" : "is-down"}>
                        {value === null ? "—" : formatPercentOne(value)}
                      </b>
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <span className="year-detail-empty">
                Pilih tahun pada grafik untuk melihat dua belas bulannya.
              </span>
            )}
          </div>
        </div>

        <div className="chart-block">
          <div className="subhead">
            <h3>Drawdown</h3>
            <span>Penurunan dari puncak nilai sebelumnya.</span>
          </div>
          <EChart
            option={drawdownOption}
            height={280}
            ariaLabel={`Grafik drawdown ${selected.label} dan IHSG`}
          />
        </div>
      </div>

      <div className="chart-block">
        <div className="subhead">
          <h3>Return bulanan</h3>
          <span>Warna menunjukkan arah dan besar return. Tahun terpilih ditandai.</span>
        </div>
        <div className="table-scroll monthly-scroll">
          <table className="data-table monthly-table">
            <caption className="sr-only">Return bulanan {selected.label} per tahun</caption>
            <thead>
              <tr>
                <th scope="col">Tahun</th>
                {monthLabels.map((month) => (
                  <th scope="col" key={month}>
                    {month}
                  </th>
                ))}
                <th scope="col">Tahun</th>
              </tr>
            </thead>
            <tbody>
              {monthlyRows.map((row) => (
                <tr key={row.year} className={selectedYear === row.year ? "is-selected" : ""}>
                  <th scope="row">
                    <button
                      type="button"
                      className="year-button"
                      onClick={() => setSelectedYear(row.year)}
                    >
                      {row.year}
                    </button>
                  </th>
                  {row.months.map((value, index) => (
                    <td
                      key={monthLabels[index]}
                      className="month-cell"
                      style={
                        value === null
                          ? undefined
                          : {
                              background: withAlpha(
                                value >= 0 ? chartColors.jade : chartColors.brick,
                                Math.min(0.2, 0.035 + Math.abs(value) * 0.55),
                              ),
                            }
                      }
                    >
                      {value === null ? "—" : formatPercentOne(value)}
                    </td>
                  ))}
                  <td className={row.ret >= 0 ? "is-up month-total" : "is-down month-total"}>
                    {formatPercent(row.ret)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="table-note">
          Tahun pertama dan terakhir bisa memuat periode yang tidak penuh.
        </p>
      </div>

      <div className="allocation-block">
        <div className="allocation-chart">
          <div className="subhead">
            <h3>Alokasi akhir</h3>
            <span>Klik irisan untuk membuka detail aset.</span>
          </div>
          <EChart
            option={donutOption}
            height={280}
            ariaLabel={`Alokasi akhir ${selected.label}`}
            onClick={(params: ECElementEvent) => {
              const position = assetRows[params.dataIndex ?? -1];
              if (position) setAssetSymbol(position.symbol);
            }}
          />
        </div>
        <div className="allocation-list-wrap">
          <div className="subhead">
            <h3>Komposisi portofolio</h3>
            <span>Nilai dan bobot tiap aset pada akhir periode.</span>
          </div>
          <ul className="allocation-legend">
            {assetRows.map((position, index) => {
              const instrument = instrumentBySymbol.get(position.symbol);
              return (
                <li key={position.symbol}>
                  <button
                    type="button"
                    className="allocation-legend-row"
                    onClick={() => setAssetSymbol(position.symbol)}
                  >
                    <span
                      className="allocation-color"
                      style={{ background: seriesPalette[index % seriesPalette.length] }}
                    />
                    <span className="allocation-legend-name">
                      <strong>{shortSymbol(position.symbol)}</strong>
                      <span>{instrument?.name ?? position.symbol}</span>
                    </span>
                    <span className="allocation-legend-weight">
                      {formatPercent(position.weight)}
                    </span>
                    <span className="allocation-legend-value">{formatRupiah(position.value)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="composition-block">
        <div className="subhead">
          <h3>Telusuri portofolio</h3>
          <span>Portofolio → kelas aset → instrumen → data harian.</span>
        </div>
        <div className="composition-groups">
          {classGroups.map(([key, group]) => (
            <details key={key} className="composition-group" open>
              <summary>
                <span className="composition-class">
                  {group.cls ? assetClassLabel[group.cls] : "Lainnya"}
                </span>
                <span className="composition-summary-meta">
                  {group.positions.length} aset
                  <span className="composition-summary-value">{formatRupiah(group.total)}</span>
                  <span className="composition-summary-weight">
                    {formatPercent(selected.finalValue > 0 ? group.total / selected.finalValue : 0)}
                  </span>
                </span>
              </summary>
              <div className="composition-rows">
                {group.positions.map((position) => {
                  const instrument = instrumentBySymbol.get(position.symbol);
                  return (
                    <div className="composition-row" key={position.symbol}>
                      <button
                        type="button"
                        className="composition-asset"
                        onClick={() => setAssetSymbol(position.symbol)}
                      >
                        <strong>{shortSymbol(position.symbol)}</strong>
                        <span>{instrument?.name ?? position.symbol}</span>
                      </button>
                      <span className="composition-value">{formatRupiah(position.value)}</span>
                      <span className="composition-weight">{formatPercent(position.weight)}</span>
                      <Change value={position.assetReturn ?? 0} size="sm" />
                      <Link
                        to={`/instrumen/${position.symbol}`}
                        className="composition-link"
                        aria-label={`Buka data harian ${instrument?.name ?? position.symbol}`}
                      >
                        Data harian
                        <ArrowUpRightIcon width={14} height={14} />
                      </Link>
                    </div>
                  );
                })}
              </div>
            </details>
          ))}
        </div>
      </div>

      <Drawer
        open={assetSymbol !== null}
        onClose={() => setAssetSymbol(null)}
        title={assetInstrument?.name ?? assetSymbol ?? "Detail aset"}
        subtitle={
          assetInstrument ? (
            <>
              {shortSymbol(assetInstrument.symbol)}
              {assetInstrument.sector ? ` / ${assetInstrument.sector}` : ""}
            </>
          ) : (
            assetSymbol
          )
        }
      >
        {assetPosition ? (
          <div className="drawer-stack">
            <div className="drawer-stat-grid">
              <div>
                <span>Nilai akhir</span>
                <strong>{formatRupiah(assetPosition.value)}</strong>
              </div>
              <div>
                <span>Bobot portofolio</span>
                <strong>{formatPercent(assetPosition.weight)}</strong>
              </div>
              <div>
                <span>Nilai awal</span>
                <strong>{formatRupiah(initialPosition?.value ?? 0)}</strong>
              </div>
              <div>
                <span>Return aset</span>
                <strong
                  className={
                    assetPosition.assetReturn === null
                      ? ""
                      : assetPosition.assetReturn >= 0
                        ? "is-up"
                        : "is-down"
                  }
                >
                  {assetPosition.assetReturn === null
                    ? "—"
                    : formatPercent(assetPosition.assetReturn)}
                </strong>
              </div>
            </div>
            <p className="drawer-copy">
              Return aset dihitung dari harga penyesuaian pada awal periode hingga akhir periode,
              sebelum efek bobot dan rebalancing portofolio.
            </p>
            <div className="drawer-actions">
              {assetSymbol ? (
                <Link to={`/instrumen/${assetSymbol}`} className="btn btn-primary">
                  Buka data harian
                </Link>
              ) : null}
              <button type="button" className="btn btn-ghost" onClick={() => setAssetSymbol(null)}>
                Tutup
              </button>
            </div>
          </div>
        ) : (
          <p>Aset tidak ditemukan pada portofolio ini.</p>
        )}
      </Drawer>

      <Drawer
        open={dateDetail !== null}
        onClose={() => setDateIndex(null)}
        title={dateDetail ? `Rincian ${formatDate(dateDetail.date)}` : "Rincian tanggal"}
        subtitle={selected.label}
        width="560px"
      >
        {dateDetail ? (
          <div className="drawer-stack">
            <div className="drawer-stat-grid">
              <div>
                <span>Nilai portofolio</span>
                <strong>{formatRupiah(dateDetail.value)}</strong>
              </div>
              <div>
                <span>Perubahan harian</span>
                <Change
                  value={dateDetail.previous > 0 ? dateDetail.value / dateDetail.previous - 1 : 0}
                  size="sm"
                />
              </div>
              <div>
                <span>Total investasi</span>
                <strong>{formatRupiah(dateDetail.invested)}</strong>
              </div>
              <div>
                <span>Jumlah aset</span>
                <strong>{dateDetail.positions.length}</strong>
              </div>
            </div>
            <table className="data-table drawer-table">
              <caption className="sr-only">Nilai per aset pada tanggal terpilih</caption>
              <thead>
                <tr>
                  <th scope="col">Aset</th>
                  <th scope="col">Nilai</th>
                  <th scope="col">Bobot</th>
                </tr>
              </thead>
              <tbody>
                {dateDetail.positions
                  .sort((a, b) => b.value - a.value)
                  .map((position) => {
                    const instrument = instrumentBySymbol.get(position.symbol);
                    return (
                      <tr key={position.symbol}>
                        <td>
                          <Link to={`/instrumen/${position.symbol}`} className="table-link">
                            <strong>{shortSymbol(position.symbol)}</strong>
                            <span>{instrument?.name ?? position.symbol}</span>
                          </Link>
                        </td>
                        <td>{formatRupiah(position.value)}</td>
                        <td>
                          {formatPercent(
                            dateDetail.value > 0 ? position.value / dateDetail.value : 0,
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
            <p className="drawer-copy">
              Klik tanggal lain pada grafik pertumbuhan untuk berpindah.
            </p>
          </div>
        ) : null}
      </Drawer>
    </section>
  );
}
