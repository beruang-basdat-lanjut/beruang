import { useEffect, useMemo, useState } from "react";
import type { ECElementEvent, EChartsOption } from "echarts";

import EChart from "../charts/EChart";
import { axisLabelMono, chartColors, seriesPalette, tooltipShell } from "../charts/theme";
import AssetPicker from "../components/AssetPicker";
import PageHeader from "../components/PageHeader";
import Segmented from "../components/Segmented";
import { CloseIcon, InfoIcon } from "../components/icons";
import { useMarket, usePrices } from "../data/MarketProvider";
import { getAlignedMarket } from "../lib/backtest";
import {
  alignMonthly,
  correlation,
  monthlyReturns,
  periodReturn,
  rollingReturn,
  rollingVolatility,
} from "../lib/analytics";
import { formatDate, formatDecimal, formatPercent, shortSymbol } from "../lib/format";
import { usePageTitle } from "../lib/usePageTitle";
import { Link } from "../lib/router";
import { assetClassLabel, instrumentClass, type AssetClass } from "../types/market";

const DEFAULT_SYMBOLS = ["BBCA.JK", "BBRI.JK", "TLKM.JK", "GOLD", "BTC", "ETH"];

type Period = "3y" | "5y" | "max";
type RollingMetric = "return" | "volatility";
type RollingWindow = "1y" | "3y" | "5y";

const periodOptions = [
  { value: "3y" as const, label: "3 th" },
  { value: "5y" as const, label: "5 th" },
  { value: "max" as const, label: "Maks" },
];

function periodMonths(period: Period): number | null {
  if (period === "3y") return 36;
  if (period === "5y") return 60;
  return null;
}

function subtractMonths(iso: string, months: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - months);
  return date.toISOString().slice(0, 10);
}

function findDateIndex(dates: string[], cutoff: string): number {
  const index = dates.findIndex((date) => date >= cutoff);
  return index < 0 ? 0 : index;
}

function symbolLabel(symbol: string): string {
  return symbol === "JKSE" ? "IHSG" : shortSymbol(symbol);
}

function corrColor(value: number): string {
  return Math.abs(value) > 0.62 ? chartColors.cream : chartColors.ink;
}

const corrNumber = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function corrLabel(value: number | null): string {
  if (value === null) return "—";
  if (Math.abs(value) < 0.005) return "0,00";
  return corrNumber.format(value);
}

interface TooltipItem {
  seriesName?: string;
  marker?: string;
  dataIndex?: number;
  axisValue?: string;
  value?: number | string | (number | string | null)[] | { value?: number | string };
  name?: string;
}

function tooltipItems(params: unknown): TooltipItem[] {
  return Array.isArray(params) ? (params as TooltipItem[]) : [params as TooltipItem];
}

function tooltipValue(item: TooltipItem | undefined): number {
  if (!item) return 0;
  if (typeof item.value === "number") return item.value;
  if (typeof item.value === "string") return Number(item.value);
  if (Array.isArray(item.value)) return Number(item.value[0] ?? 0);
  if (item.value && typeof item.value === "object") return Number(item.value.value ?? 0);
  return 0;
}

export default function Analysis() {
  usePageTitle("Analisis aset");
  const { market, loading: marketLoading, error: marketError, reload } = useMarket();
  const pricesState = usePrices();
  const [selected, setSelected] = useState<string[]>(DEFAULT_SYMBOLS);
  const [includeBenchmark, setIncludeBenchmark] = useState(true);
  const [period, setPeriod] = useState<Period>("5y");
  const [filterClass, setFilterClass] = useState<AssetClass | "all">("all");
  const [filterSector, setFilterSector] = useState("all");
  const [pair, setPair] = useState<[string, string]>(["BBCA.JK", "BBRI.JK"]);
  const [rollingMetric, setRollingMetric] = useState<RollingMetric>("return");
  const [rollingWindow, setRollingWindow] = useState<RollingWindow>("3y");

  const assets = useMemo(
    () => (market ? market.instruments.filter((instrument) => instrument.kind === "asset") : []),
    [market],
  );
  const sectors = useMemo(
    () =>
      [
        ...new Set(
          assets
            .filter((item) => item.asset_class === "stock")
            .map((item) => item.sector ?? "Lainnya"),
        ),
      ].sort(),
    [assets],
  );
  const instrumentBySymbol = useMemo(
    () => new Map((market?.instruments ?? []).map((instrument) => [instrument.symbol, instrument])),
    [market],
  );

  const filteredSelected = useMemo(
    () =>
      selected.filter((symbol) => {
        const instrument = instrumentBySymbol.get(symbol);
        if (!instrument) return false;
        if (filterClass !== "all" && instrumentClass(instrument) !== filterClass) return false;
        if (filterSector !== "all" && (instrument.sector ?? "Lainnya") !== filterSector) {
          return false;
        }
        return true;
      }),
    [filterClass, filterSector, instrumentBySymbol, selected],
  );
  const matrixSymbols = useMemo(
    () => [...filteredSelected, ...(includeBenchmark ? ["JKSE"] : [])],
    [filteredSelected, includeBenchmark],
  );
  const hiddenByFilter = selected.length - filteredSelected.length;
  useEffect(() => {
    if (
      !pair[0] ||
      !pair[1] ||
      !matrixSymbols.includes(pair[0]) ||
      !matrixSymbols.includes(pair[1])
    ) {
      if (matrixSymbols.length >= 2) setPair([matrixSymbols[0], matrixSymbols[1]]);
    }
  }, [matrixSymbols, pair]);

  useEffect(() => {
    if (filterClass === "crypto" || filterClass === "commodity") setFilterSector("all");
  }, [filterClass]);

  const pool = useMemo(() => {
    const termClass = filterClass;
    return assets.filter((instrument) => {
      if (termClass !== "all" && instrumentClass(instrument) !== termClass) return false;
      if (filterSector !== "all" && (instrument.sector ?? "Lainnya") !== filterSector) return false;
      return true;
    });
  }, [assets, filterClass, filterSector]);

  const analysis = useMemo(() => {
    if (!pricesState.prices || matrixSymbols.length === 0) return null;
    const market = getAlignedMarket(pricesState.prices);
    const asOf = market.lastDate;
    const months = periodMonths(period);
    const periodCutoff = months === null ? market.firstDate : subtractMonths(asOf, months);
    let startIndex = findDateIndex(market.dates, periodCutoff);
    for (const symbol of matrixSymbols) {
      const series = market.series.get(symbol);
      if (series) startIndex = Math.max(startIndex, series.firstValid);
    }
    startIndex = Math.max(0, Math.min(startIndex, market.dates.length - 1));
    const dates = market.dates.slice(startIndex);
    const values = new Map<string, number[]>();
    for (const symbol of matrixSymbols) {
      const series = market.series.get(symbol);
      values.set(
        symbol,
        series ? (series.values.slice(startIndex) as number[]) : new Array(dates.length).fill(0),
      );
    }
    const monthlies = new Map(
      matrixSymbols.map((symbol) => [symbol, monthlyReturns(dates, values.get(symbol) ?? [])]),
    );
    const matrix = matrixSymbols.map((rowSymbol) =>
      matrixSymbols.map((columnSymbol) => {
        if (rowSymbol === columnSymbol) return 1;
        const row = monthlies.get(rowSymbol) ?? [];
        const column = monthlies.get(columnSymbol) ?? [];
        const aligned = alignMonthly(row, column);
        return correlation(aligned.left, aligned.right);
      }),
    );
    return {
      market,
      dates,
      values,
      monthlies,
      matrix,
      startDate: dates[0] ?? asOf,
      endDate: asOf,
    };
  }, [matrixSymbols, period, pricesState.prices]);

  const pairData = useMemo(() => {
    if (!analysis) return null;
    const [a, b] = pair;
    const valuesA = analysis.values.get(a);
    const valuesB = analysis.values.get(b);
    const monthsA = analysis.monthlies.get(a) ?? [];
    const monthsB = analysis.monthlies.get(b) ?? [];
    if (!valuesA || !valuesB) return null;
    const aligned = alignMonthly(monthsA, monthsB);
    const baseA = valuesA[0] || 1;
    const baseB = valuesB[0] || 1;
    return {
      dates: analysis.dates,
      a: valuesA.map((value) => (value / baseA) * 100),
      b: valuesB.map((value) => (value / baseB) * 100),
      correlation: correlation(aligned.left, aligned.right),
      returnA: periodReturn(valuesA),
      returnB: periodReturn(valuesB),
    };
  }, [analysis, pair]);

  const rolling = useMemo(() => {
    if (!analysis) return null;
    const years = rollingWindow === "1y" ? 1 : rollingWindow === "3y" ? 3 : 5;
    const months = periodMonths(period);
    const periodCutoff =
      months === null
        ? analysis.market.firstDate
        : subtractMonths(analysis.market.lastDate, months);
    const rows = matrixSymbols.map((symbol) => {
      const series = analysis.market.series.get(symbol);
      if (!series) return { symbol, points: [] };
      const start = Math.max(0, series.firstValid);
      const symbolDates = analysis.market.dates.slice(start);
      const symbolValues = series.values.slice(start) as number[];
      const computed =
        rollingMetric === "return"
          ? rollingReturn(symbolDates, symbolValues, years)
          : rollingVolatility(symbolDates, symbolValues, years);
      return {
        symbol,
        points: computed.filter((point) => point.date >= periodCutoff),
      };
    });
    return { rows, years };
  }, [analysis, matrixSymbols, period, rollingMetric, rollingWindow]);

  const heatmapOption = useMemo<EChartsOption>(() => {
    if (!analysis) return {};
    const labels = matrixSymbols.map(symbolLabel);
    const data: { value: [number, number, number | null]; label?: { color: string } }[] = [];
    analysis.matrix.forEach((row, y) => {
      row.forEach((value, x) => {
        data.push({
          value: [x, y, value],
          label: {
            color: value === null ? chartColors.muted : corrColor(value),
          },
        });
      });
    });
    return {
      animationDuration: 450,
      grid: { left: 66, right: 14, top: 14, bottom: 58 },
      tooltip: {
        ...tooltipShell,
        trigger: "item",
        formatter: (params: unknown) => {
          const item = tooltipItems(params)[0];
          const value = Array.isArray(item?.value) ? item.value : null;
          if (!value) return "";
          const x = Number(value[0]);
          const y = Number(value[1]);
          const corr = value[2];
          return `<div style="font-size:12px">${labels[y]} vs ${labels[x]}</div><strong style="font-size:16px">${corrLabel(corr === null ? null : Number(corr))}</strong><div style="color:#c5cdc2;font-size:11px">Korelasi return bulanan</div>`;
        },
      },
      xAxis: {
        type: "category",
        data: labels,
        position: "bottom",
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { ...axisLabelMono, color: chartColors.soft, interval: 0, fontSize: 10 },
      },
      yAxis: {
        type: "category",
        data: labels,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { ...axisLabelMono, color: chartColors.soft, interval: 0, fontSize: 10 },
      },
      visualMap: {
        min: -1,
        max: 1,
        show: false,
        calculable: false,
        inRange: {
          color: [chartColors.brick, "#f0efe4", chartColors.jade],
        },
      },
      series: [
        {
          type: "heatmap",
          data,
          label: {
            show: true,
            fontSize: 10,
            fontFamily: '"Azeret Mono", monospace',
            formatter: (params: unknown) => {
              const item = tooltipItems(params)[0];
              const value = Array.isArray(item?.value) ? item.value : null;
              if (!value) return "";
              return corrLabel(value[2] === null ? null : Number(value[2]));
            },
          },
          itemStyle: { borderColor: "#faf9f2", borderWidth: 2 },
          emphasis: {
            itemStyle: { borderColor: chartColors.ink, borderWidth: 2 },
          },
        },
      ],
    };
  }, [analysis, matrixSymbols]);

  const pairOption = useMemo<EChartsOption>(() => {
    if (!pairData || !analysis) return {};
    return {
      animationDuration: 450,
      grid: { left: 6, right: 12, top: 20, bottom: 42, containLabel: true },
      legend: {
        bottom: 0,
        left: 0,
        icon: "roundRect",
        itemWidth: 14,
        itemHeight: 3,
        textStyle: { color: chartColors.soft, fontSize: 12 },
      },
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
                `<div style="display:flex;justify-content:space-between;gap:20px;margin-top:5px"><span>${item.marker ?? ""}${item.seriesName}</span><strong>${formatDecimal(tooltipValue(item))}</strong></div>`,
            )
            .join(
              "",
            )}<div style="margin-top:5px;font-size:10px;color:#c5cdc2">Indeks awal = 100</div>`;
        },
      },
      xAxis: {
        type: "category",
        data: pairData.dates,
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
        type: "value",
        scale: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          ...axisLabelMono,
          formatter: (value: string | number) => formatDecimal(Number(value)),
        },
        splitLine: { lineStyle: { color: chartColors.grid, type: "dashed" } },
      },
      series: [
        {
          name: symbolLabel(pair[0]),
          type: "line",
          data: pairData.a,
          showSymbol: false,
          lineStyle: { width: 1.8, color: chartColors.jade },
          itemStyle: { color: chartColors.jade },
        },
        {
          name: symbolLabel(pair[1]),
          type: "line",
          data: pairData.b,
          showSymbol: false,
          lineStyle: { width: 1.8, color: chartColors.amber },
          itemStyle: { color: chartColors.amber },
        },
      ],
    };
  }, [analysis, pairData, pair]);

  const rollingOption = useMemo<EChartsOption>(() => {
    if (!rolling || !analysis) return {};
    const months = periodMonths(period);
    const periodCutoff =
      months === null
        ? analysis.market.firstDate
        : subtractMonths(analysis.market.lastDate, months);
    const xDates = analysis.market.dates.filter((date) => date >= periodCutoff);
    const series = rolling.rows.map((row, index) => {
      const color =
        row.symbol === "JKSE" ? chartColors.sage : seriesPalette[index % seriesPalette.length];
      const map = new Map(row.points.map((point) => [point.date, point.value]));
      return {
        name: symbolLabel(row.symbol),
        type: "line" as const,
        data: xDates.map((date) => map.get(date) ?? null),
        showSymbol: false,
        connectNulls: false,
        sampling: "lttb" as const,
        lineStyle: {
          width: 1.8,
          color,
          type: row.symbol === "JKSE" ? ("dashed" as const) : ("solid" as const),
        },
        itemStyle: { color },
      };
    });
    return {
      animationDuration: 450,
      grid: { left: 6, right: 12, top: 20, bottom: 56, containLabel: true },
      legend: {
        type: "scroll",
        bottom: 0,
        left: 0,
        icon: "roundRect",
        itemWidth: 14,
        itemHeight: 3,
        itemGap: 14,
        textStyle: { color: chartColors.soft, fontSize: 11 },
      },
      tooltip: {
        ...tooltipShell,
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: chartColors.sage, type: "dashed" } },
        formatter: (params: unknown) => {
          const items = tooltipItems(params).filter((item) => item.value !== null);
          const date = items[0]?.axisValue ?? "";
          return `<div style="font-family:'Azeret Mono',monospace;font-size:11px;opacity:.7">${formatDate(date)}</div>${items
            .slice(0, 8)
            .map(
              (item) =>
                `<div style="display:flex;justify-content:space-between;gap:20px;margin-top:4px"><span>${item.marker ?? ""}${item.seriesName}</span><strong>${formatPercent(tooltipValue(item))}</strong></div>`,
            )
            .join("")}`;
        },
      },
      xAxis: {
        type: "category",
        data: xDates,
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
        type: "value",
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          ...axisLabelMono,
          formatter: (value: string | number) => `${formatDecimal(Number(value) * 100)}%`,
        },
        splitLine: { lineStyle: { color: chartColors.grid, type: "dashed" } },
      },
      series,
    };
  }, [analysis, period, rolling]);

  const addSymbol = (symbol: string) => {
    setSelected((current) =>
      current.includes(symbol) || current.length >= 7 ? current : [...current, symbol],
    );
  };
  const removeSymbol = (symbol: string) => {
    setSelected((current) => current.filter((item) => item !== symbol));
  };

  if (marketLoading || (!market && !marketError)) {
    return (
      <div className="page" aria-busy="true">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-lede" />
        <div className="analysis-skeleton">
          <div className="skeleton skeleton-chart" />
          <div className="skeleton skeleton-chart" />
        </div>
      </div>
    );
  }

  if (marketError || !market) {
    return (
      <div className="state-panel">
        <h1>Data analisis belum bisa dimuat</h1>
        <p>{marketError ?? "Snapshot pasar tidak tersedia."}</p>
        <button type="button" className="btn btn-primary" onClick={reload}>
          Coba lagi
        </button>
      </div>
    );
  }

  if (pricesState.loading) {
    return (
      <div className="page" aria-busy="true">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-lede" />
        <div className="analysis-skeleton">
          <div className="skeleton skeleton-chart" />
          <div className="skeleton skeleton-chart" />
        </div>
      </div>
    );
  }

  if (pricesState.error) {
    return (
      <div className="state-panel">
        <h1>Riwayat harga belum bisa dimuat</h1>
        <p>{pricesState.error}</p>
        <button type="button" className="btn btn-primary" onClick={pricesState.reload}>
          Coba lagi
        </button>
      </div>
    );
  }

  const pairInstrumentA = instrumentBySymbol.get(pair[0]);
  const pairInstrumentB = instrumentBySymbol.get(pair[1]);
  const matrixSize = matrixSymbols.length;
  const rollingLabel =
    rollingMetric === "return"
      ? `Rolling return ${rollingWindow === "1y" ? "1 tahun" : rollingWindow === "3y" ? "3 tahun" : "5 tahun"}`
      : `Rolling volatilitas ${rollingWindow === "1y" ? "1 tahun" : rollingWindow === "3y" ? "3 tahun" : "5 tahun"}`;

  return (
    <div className="page analysis-page">
      <PageHeader
        title="Analisis aset"
        description="Bandingkan pergerakan aset lewat matriks korelasi dan rolling return. Korelasi dihitung dari return bulanan, bukan harga harian."
        meta={
          <>
            <span className="eod-pill">
              <span className="live-dot" aria-hidden="true" />
              Data sampai {formatDate(market.as_of)}
            </span>
            <span className="meta-note">Minimal dua aset untuk matriks</span>
          </>
        }
      />

      <div className="analysis-filterbar">
        <div className="class-tabs" role="group" aria-label="Filter kelas aset">
          <button
            type="button"
            className={filterClass === "all" ? "is-active" : ""}
            onClick={() => setFilterClass("all")}
            aria-pressed={filterClass === "all"}
          >
            Semua kelas
          </button>
          {(["stock", "crypto", "commodity"] as AssetClass[]).map((cls) => (
            <button
              key={cls}
              type="button"
              className={filterClass === cls ? "is-active" : ""}
              onClick={() => setFilterClass(cls)}
              aria-pressed={filterClass === cls}
            >
              {assetClassLabel[cls]}
            </button>
          ))}
        </div>
        <label className="select-field select-field-compact">
          <span className="sr-only">Filter sektor</span>
          <select
            value={filterSector}
            onChange={(event) => setFilterSector(event.target.value)}
            disabled={filterClass === "crypto" || filterClass === "commodity"}
            title={
              filterClass === "crypto" || filterClass === "commodity"
                ? "Filter sektor hanya berlaku untuk saham"
                : undefined
            }
          >
            <option value="all">Semua sektor</option>
            {sectors.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div className="analysis-period">
          <span>Periode</span>
          <Segmented
            value={period}
            options={periodOptions}
            onChange={setPeriod}
            label="Periode analisis"
            size="sm"
          />
        </div>
      </div>

      <section className="analysis-selection">
        <div className="analysis-selection-head">
          <div>
            <h2>Aset yang dianalisis</h2>
            <p>
              Maksimal tujuh aset, ditambah IHSG sebagai pembanding. Filter di atas mempersempit
              pilihan.
            </p>
          </div>
          <div className="analysis-selection-actions">
            <AssetPicker
              instruments={pool}
              selected={selected}
              onSelect={addSymbol}
              maxReached={selected.length >= 7}
              label="Tambah aset"
            />
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={includeBenchmark}
                onChange={(event) => setIncludeBenchmark(event.target.checked)}
              />
              Sertakan IHSG
            </label>
          </div>
        </div>
        <div className="selected-chips">
          {selected.map((symbol) => {
            const instrument = instrumentBySymbol.get(symbol);
            const filteredOut =
              filterClass !== "all" || filterSector !== "all"
                ? !filteredSelected.includes(symbol)
                : false;
            return (
              <span
                className={`selected-chip ${filteredOut ? "is-filtered" : ""}`}
                key={symbol}
                title={filteredOut ? "Di luar filter aktif, tidak ikut dihitung." : undefined}
              >
                <strong>{shortSymbol(symbol)}</strong>
                <span>{instrument?.name ?? symbol}</span>
                <button
                  type="button"
                  onClick={() => removeSymbol(symbol)}
                  aria-label={`Hapus ${instrument?.name ?? symbol}`}
                >
                  <CloseIcon width={13} height={13} />
                </button>
              </span>
            );
          })}
          {includeBenchmark ? (
            <span className="selected-chip selected-chip-benchmark">
              <strong>IHSG</strong>
              <span>Benchmark</span>
            </span>
          ) : null}
          {selected.length === 0 && !includeBenchmark ? (
            <span className="selection-empty">Tambahkan aset untuk memulai analisis.</span>
          ) : null}
        </div>
        {hiddenByFilter > 0 ? (
          <p className="analysis-filter-note">
            {hiddenByFilter} aset di luar filter tidak ikut dihitung.
          </p>
        ) : null}
        {analysis && matrixSymbols.length ? (
          <p className="analysis-period-note">
            <InfoIcon width={14} height={14} />
            Periode efektif setelah data semua aset tersedia: {formatDate(
              analysis.startDate,
            )} – {formatDate(analysis.endDate)}.
          </p>
        ) : null}
      </section>

      {analysis && matrixSize >= 2 ? (
        <>
          <div className="analysis-grid">
            <section className="chart-block matrix-block">
              <div className="subhead">
                <div>
                  <h3>Matriks korelasi</h3>
                  <span>Klik satu sel untuk melihat dua aset.</span>
                </div>
                <span className="matrix-scale">
                  <span className="matrix-scale-bar" aria-hidden="true" />
                  <span>−1</span>
                  <span>+1</span>
                </span>
              </div>
              <EChart
                option={heatmapOption}
                height={Math.max(330, matrixSize * 42 + 80)}
                ariaLabel="Matriks korelasi return bulanan antar aset"
                onClick={(params: ECElementEvent) => {
                  const value = Array.isArray(params.value) ? params.value : null;
                  if (!value) return;
                  const x = Number(value[0]);
                  const y = Number(value[1]);
                  if (x === y) return;
                  const left = matrixSymbols[x];
                  const right = matrixSymbols[y];
                  if (left && right) setPair([left, right]);
                }}
              />
            </section>

            <section className="chart-block pair-block">
              <div className="subhead">
                <div>
                  <h3>
                    {pairInstrumentA ? shortSymbol(pair[0]) : "—"} vs{" "}
                    {pairInstrumentB ? shortSymbol(pair[1]) : "—"}
                  </h3>
                  <span>Kinerja relatif, indeks awal 100.</span>
                </div>
              </div>
              {pairData ? (
                <>
                  <EChart
                    option={pairOption}
                    height="clamp(260px, 30vw, 330px)"
                    ariaLabel={`Perbandingan kinerja ${pair[0]} dan ${pair[1]}`}
                  />
                  <div className="pair-stats">
                    <div>
                      <span>Korelasi bulanan</span>
                      <strong>{corrLabel(pairData.correlation)}</strong>
                    </div>
                    <div>
                      <span>Return {symbolLabel(pair[0])}</span>
                      <strong className={pairData.returnA >= 0 ? "is-up" : "is-down"}>
                        {formatPercent(pairData.returnA)}
                      </strong>
                    </div>
                    <div>
                      <span>Return {symbolLabel(pair[1])}</span>
                      <strong className={pairData.returnB >= 0 ? "is-up" : "is-down"}>
                        {formatPercent(pairData.returnB)}
                      </strong>
                    </div>
                  </div>
                </>
              ) : (
                <div className="pair-placeholder">
                  <h3>Pilih dua aset</h3>
                  <p>Klik sel matriks untuk melihat grafik pasangan.</p>
                </div>
              )}
            </section>
          </div>

          <section className="chart-block rolling-block">
            <div className="subhead rolling-head">
              <div>
                <h3>{rollingLabel}</h3>
                <span>Dihitung dari harga penyesuaian harian; garis putus-putus adalah IHSG.</span>
              </div>
              <div className="rolling-controls">
                <Segmented
                  value={rollingMetric}
                  options={[
                    { value: "return", label: "Return" },
                    { value: "volatility", label: "Volatilitas" },
                  ]}
                  onChange={setRollingMetric}
                  label="Metrik rolling"
                  size="sm"
                />
                <Segmented
                  value={rollingWindow}
                  options={[
                    { value: "1y", label: "1 th" },
                    { value: "3y", label: "3 th" },
                    { value: "5y", label: "5 th" },
                  ]}
                  onChange={setRollingWindow}
                  label="Jendela rolling"
                  size="sm"
                />
              </div>
            </div>
            <EChart
              option={rollingOption}
              height="clamp(300px, 38vw, 400px)"
              ariaLabel={`Grafik ${rollingLabel} untuk aset terpilih`}
            />
            <p className="chart-note">
              Rolling window memakai {rolling?.years ?? 3} tahun data harian; titik awal bergantung
              pada ketersediaan data tiap aset.
            </p>
          </section>

          <div className="analysis-footnote">
            <p>
              Korelasi mengukur arah pergerakan bersama, bukan tingkat pengembalian. Korelasi yang
              rendah membantu diversifikasi, tetapi tidak menghilangkan risiko.
            </p>
            <Link to="/simulator" className="text-link">
              Uji kombinasi ini di simulator
            </Link>
          </div>
        </>
      ) : (
        <div className="state-panel state-panel-inline">
          <h2>Tambahkan minimal dua aset</h2>
          <p>Matriks korelasi membutuhkan dua aset atau satu aset dengan IHSG.</p>
        </div>
      )}
    </div>
  );
}
