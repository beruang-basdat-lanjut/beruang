import { useEffect, useMemo, useState } from "react";

import Change from "../components/Change";
import PageHeader from "../components/PageHeader";
import PriceVolumeChart from "../components/PriceVolumeChart";
import Segmented from "../components/Segmented";
import { ArrowUpRightIcon, SearchIcon } from "../components/icons";
import { useMarket, usePrices } from "../data/MarketProvider";
import {
  assetClassLabel,
  instrumentClass,
  type AssetClass,
  type Instrument,
} from "../types/market";
import {
  formatCompactNumber,
  formatCompactRupiah,
  formatDate,
  formatDecimal,
  formatPercent,
  formatPercentOne,
  formatUnitPrice,
  shortSymbol,
} from "../lib/format";
import { Link, useRouter } from "../lib/router";
import { RANGES, rangeLabel, rangeMonths, type RangeValue } from "../lib/ranges";
import { pointsSince, priceStats, symbolPoints, type PricePoint } from "../lib/series";
import { usePageTitle } from "../lib/usePageTitle";

type SortKey = "symbol" | "price" | "change" | "return1y" | "return3y" | "return5y" | "volatility";
type SortDir = "asc" | "desc";

function trendClass(value: number | null): string {
  if (value === null) return "";
  return value >= 0 ? "is-up" : "is-down";
}

function priceLabel(value: number): string {
  return value >= 1_000_000 ? formatCompactRupiah(value) : `Rp ${formatDecimal(value)}`;
}

function sortValue(instrument: Instrument, key: SortKey): string | number | null {
  switch (key) {
    case "symbol":
      return instrument.symbol;
    case "price":
      return instrument.latest.adj_close_idr;
    case "change":
      return instrument.latest.change_pct;
    case "return1y":
      return instrument.stats.return_1y;
    case "return3y":
      return instrument.stats.return_3y;
    case "return5y":
      return instrument.stats.return_5y;
    case "volatility":
      return instrument.stats.volatility_1y;
  }
}

function InstrumentChart({
  instrument,
  points,
  currency,
  onNativeChange,
  nativeAvailable,
  range,
  onRangeChange,
  onPointSelect,
  selectedPoint,
}: {
  instrument: Instrument;
  points: PricePoint[];
  currency: "IDR" | "USD";
  onNativeChange: (native: boolean) => void;
  nativeAvailable: boolean;
  range: RangeValue;
  onRangeChange: (range: RangeValue) => void;
  onPointSelect: (point: PricePoint | null) => void;
  selectedPoint: PricePoint | null;
}) {
  const stats = useMemo(() => priceStats(points), [points]);
  const cls = instrumentClass(instrument);
  return (
    <div className="detail-panel">
      <div className="detail-panel-head">
        <div>
          <span className="detail-symbol">{shortSymbol(instrument.symbol)}</span>
          <h2>{instrument.name}</h2>
          <p>
            {cls ? assetClassLabel[cls] : "Aset"}
            {instrument.sector ? ` / ${instrument.sector}` : ""}
          </p>
        </div>
        {instrument.currency === "USD" && nativeAvailable ? (
          <Segmented
            value={currency}
            options={[
              { value: "IDR", label: "IDR" },
              { value: "USD", label: "USD" },
            ]}
            onChange={(value) => onNativeChange(value === "USD")}
            label="Mata uang grafik"
            size="sm"
          />
        ) : null}
      </div>

      <div className="detail-quote-row">
        <strong>{formatUnitPrice(points[points.length - 1]?.value ?? 0, currency)}</strong>
        <Change value={stats.latestChange} size="sm" />
        <span className="detail-range-label">{rangeLabel(range)}</span>
      </div>

      <div className="chart-toolbar">
        <div className="range-tabs" role="group" aria-label="Periode grafik">
          {RANGES.map((item) => (
            <button
              key={item.value}
              type="button"
              className={range === item.value ? "is-active" : ""}
              onClick={() => onRangeChange(item.value)}
              aria-pressed={range === item.value}
            >
              {item.label}
            </button>
          ))}
        </div>
        <Link to={`/instrumen/${instrument.symbol}`} className="text-link">
          Buka detail
        </Link>
      </div>

      <PriceVolumeChart
        points={points}
        currency={currency}
        height="clamp(250px, 34vw, 330px)"
        ariaLabel={`Grafik harga ${instrument.name} dan volume, periode ${rangeLabel(range)}`}
        onPointSelect={onPointSelect}
      />

      <div className="mini-stat-grid">
        <div>
          <span>Return periode</span>
          <strong className={stats.periodReturn >= 0 ? "is-up" : "is-down"}>
            {formatPercent(stats.periodReturn)}
          </strong>
        </div>
        <div>
          <span>Volatilitas</span>
          <strong>
            {stats.annualisedVolatility === null ? "—" : formatPercent(stats.annualisedVolatility)}
          </strong>
        </div>
        <div>
          <span>Max drawdown</span>
          <strong className="is-down">{formatPercent(stats.maxDrawdown)}</strong>
        </div>
        <div>
          <span>Rentang</span>
          <strong className="mini-range">
            {formatUnitPrice(stats.low, currency)} – {formatUnitPrice(stats.high, currency)}
          </strong>
        </div>
      </div>

      <div className="chart-detail" aria-live="polite">
        {selectedPoint ? (
          <>
            <span>{formatDate(selectedPoint.date)}</span>
            <strong>{formatUnitPrice(selectedPoint.value, currency)}</strong>
            <span>Volume {formatCompactNumber(selectedPoint.volume ?? 0)}</span>
          </>
        ) : (
          <span>Klik titik pada grafik untuk melihat penutupan pada tanggal itu.</span>
        )}
      </div>
    </div>
  );
}

export default function Instruments() {
  usePageTitle("Eksplorasi instrumen");
  const { market, loading: marketLoading, error: marketError, reload: reloadMarket } = useMarket();
  const pricesState = usePrices();
  const { query, navigate } = useRouter();

  const initialClass = query.get("class");
  const [assetClass, setAssetClass] = useState<AssetClass | "all">(
    initialClass === "stock" || initialClass === "crypto" || initialClass === "commodity"
      ? initialClass
      : "all",
  );
  const [sector, setSector] = useState(query.get("sector") ?? "all");
  const [search, setSearch] = useState(query.get("q") ?? "");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "symbol", dir: "asc" });
  const [selectedSymbol, setSelectedSymbol] = useState("BBCA.JK");
  const [nativeView, setNativeView] = useState(false);
  const [range, setRange] = useState<RangeValue>("1y");
  const [selectedPoint, setSelectedPoint] = useState<PricePoint | null>(null);
  const [isNarrow, setIsNarrow] = useState(() => window.matchMedia("(max-width: 760px)").matches);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const onChange = () => setIsNarrow(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const chooseInstrument = (symbol: string) => {
    if (isNarrow) {
      navigate(`/instrumen/${encodeURIComponent(symbol)}`);
    } else {
      setSelectedSymbol(symbol);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams();
    if (assetClass !== "all") params.set("class", assetClass);
    if (sector !== "all") params.set("sector", sector);
    if (search.trim()) params.set("q", search.trim());
    const next = params.toString();
    if (next !== query.toString()) {
      navigate(`/instrumen${next ? `?${next}` : ""}`, { replace: true, scroll: false });
    }
  }, [assetClass, navigate, query, search, sector]);

  useEffect(() => {
    setNativeView(false);
    setSelectedPoint(null);
  }, [selectedSymbol, range]);

  const instruments = useMemo(
    () => (market ? market.instruments.filter((instrument) => instrument.kind === "asset") : []),
    [market],
  );
  const sectors = useMemo(
    () =>
      [
        ...new Set(
          instruments
            .filter((item) => item.asset_class === "stock")
            .map((item) => item.sector ?? "Lainnya"),
        ),
      ].sort(),
    [instruments],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const rows = instruments.filter((instrument) => {
      if (assetClass !== "all" && instrumentClass(instrument) !== assetClass) return false;
      if (sector !== "all" && (instrument.sector ?? "Lainnya") !== sector) return false;
      if (!term) return true;
      return (
        instrument.symbol.toLowerCase().includes(term) ||
        instrument.name.toLowerCase().includes(term) ||
        (instrument.sector ?? "").toLowerCase().includes(term)
      );
    });
    return [...rows].sort((a, b) => {
      const left = sortValue(a, sort.key);
      const right = sortValue(b, sort.key);
      if (left === null && right === null) return 0;
      if (left === null) return 1;
      if (right === null) return -1;
      const result =
        typeof left === "string" && typeof right === "string"
          ? left.localeCompare(right)
          : Number(left) - Number(right);
      return sort.dir === "asc" ? result : -result;
    });
  }, [assetClass, instruments, search, sector, sort]);

  const shown = filtered.find((instrument) => instrument.symbol === selectedSymbol) ?? filtered[0];
  const allPoints =
    shown && pricesState.prices ? symbolPoints(pricesState.prices, shown.symbol, nativeView) : [];
  const points = pointsSince(allPoints, rangeMonths(range));
  const currency = nativeView && shown?.currency === "USD" ? "USD" : "IDR";

  useEffect(() => {
    setSelectedPoint(null);
  }, [shown?.symbol, range, nativeView]);

  const updateSort = (key: SortKey) => {
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "symbol" ? "asc" : "desc" },
    );
  };

  const header = (key: SortKey, label: string, numeric = false) => (
    <th
      scope="col"
      className={numeric ? "is-numeric" : undefined}
      aria-sort={sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button type="button" className="sort-button" onClick={() => updateSort(key)}>
        {label}
        <span className="sort-indicator" aria-hidden="true">
          {sort.key === key ? (sort.dir === "asc" ? "↑" : "↓") : ""}
        </span>
      </button>
    </th>
  );

  if (marketLoading) {
    return (
      <div className="page" aria-busy="true">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-lede" />
        <div className="instruments-layout">
          <div className="skeleton skeleton-table" />
          <div className="skeleton skeleton-chart" />
        </div>
      </div>
    );
  }

  if (marketError || !market) {
    return (
      <div className="state-panel">
        <h1>Instrumen belum bisa dimuat</h1>
        <p>{marketError ?? "Snapshot pasar tidak tersedia."}</p>
        <button type="button" className="btn btn-primary" onClick={reloadMarket}>
          Coba lagi
        </button>
      </div>
    );
  }

  return (
    <div className="page instruments-page">
      <PageHeader
        title="Eksplorasi instrumen"
        description="Telusuri saham, kripto, dan komoditas. Pilih satu aset untuk melihat harga, volume, dan metrik periode."
        meta={
          <>
            <span className="eod-pill">
              <span className="live-dot" aria-hidden="true" />
              Data sampai {formatDate(market.as_of)}
            </span>
            <span className="meta-note">
              {instruments.filter((item) => item.asset_class === "stock").length} saham /{" "}
              {instruments.filter((item) => item.asset_class === "crypto").length} kripto /{" "}
              {instruments.filter((item) => item.asset_class === "commodity").length} komoditas
            </span>
          </>
        }
      />

      <div className="filter-bar">
        <label className="search-field">
          <SearchIcon width={17} height={17} />
          <span className="sr-only">Cari instrumen</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari simbol atau nama"
          />
        </label>

        <div className="class-tabs" role="group" aria-label="Filter kelas aset">
          <button
            type="button"
            className={assetClass === "all" ? "is-active" : ""}
            onClick={() => setAssetClass("all")}
            aria-pressed={assetClass === "all"}
          >
            Semua
          </button>
          {(["stock", "crypto", "commodity"] as AssetClass[]).map((cls) => (
            <button
              key={cls}
              type="button"
              className={assetClass === cls ? "is-active" : ""}
              onClick={() => {
                setAssetClass(cls);
                setSector("all");
              }}
              aria-pressed={assetClass === cls}
            >
              {assetClassLabel[cls]}
            </button>
          ))}
        </div>

        <label className="select-field">
          <span className="sr-only">Filter sektor</span>
          <select value={sector} onChange={(event) => setSector(event.target.value)}>
            <option value="all">Semua sektor</option>
            {sectors.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>

        <span className="filter-count">{filtered.length} aset</span>
      </div>

      <div className="instruments-layout">
        <div className="instruments-table-wrap">
          <p className="mobile-list-hint">Ketuk aset untuk membuka grafik dan data harian.</p>
          <div className="table-scroll">
            <table className="data-table instruments-table">
              <caption className="sr-only">
                Daftar instrumen dengan harga penutupan terakhir
              </caption>
              <thead>
                <tr>
                  {header("symbol", "Aset")}
                  <th scope="col">Kelas</th>
                  {header("price", "Harga", true)}
                  {header("change", "Harian", true)}
                  {header("return1y", "1 th", true)}
                  {header("return3y", "3 th", true)}
                  {header("return5y", "5 th", true)}
                  {header("volatility", "Vol 1 th", true)}
                  <th scope="col" aria-label="Tindakan" />
                </tr>
              </thead>
              <tbody>
                {filtered.length ? (
                  filtered.map((instrument) => {
                    const cls = instrumentClass(instrument);
                    const isSelected = shown?.symbol === instrument.symbol;
                    return (
                      <tr
                        key={instrument.symbol}
                        className={isSelected ? "is-selected" : ""}
                        onClick={() => chooseInstrument(instrument.symbol)}
                      >
                        <th scope="row">
                          <button
                            type="button"
                            className="table-asset-button"
                            onClick={() => chooseInstrument(instrument.symbol)}
                          >
                            <strong>{shortSymbol(instrument.symbol)}</strong>
                            <span>{instrument.name}</span>
                          </button>
                        </th>
                        <td>
                          <span className="class-tag">
                            {cls ? assetClassLabel[cls] : "Aset"}
                            {instrument.sector ? <small>{instrument.sector}</small> : null}
                          </span>
                        </td>
                        <td className="is-numeric">
                          {priceLabel(instrument.latest.adj_close_idr)}
                        </td>
                        <td className="is-numeric">
                          <Change value={instrument.latest.change_pct / 100} size="sm" />
                        </td>
                        <td className={`is-numeric ${trendClass(instrument.stats.return_1y)}`}>
                          {instrument.stats.return_1y === null
                            ? "—"
                            : formatPercentOne(instrument.stats.return_1y / 100)}
                        </td>
                        <td className={`is-numeric ${trendClass(instrument.stats.return_3y)}`}>
                          {instrument.stats.return_3y === null
                            ? "—"
                            : formatPercentOne(instrument.stats.return_3y / 100)}
                        </td>
                        <td className={`is-numeric ${trendClass(instrument.stats.return_5y)}`}>
                          {instrument.stats.return_5y === null
                            ? "—"
                            : formatPercentOne(instrument.stats.return_5y / 100)}
                        </td>
                        <td className="is-numeric">
                          {instrument.stats.volatility_1y === null
                            ? "—"
                            : formatPercentOne(instrument.stats.volatility_1y / 100)}
                        </td>
                        <td className="is-action">
                          <Link
                            to={`/instrumen/${instrument.symbol}`}
                            className="row-link"
                            aria-label={`Buka detail ${instrument.name}`}
                          >
                            <ArrowUpRightIcon width={16} height={16} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9}>
                      <div className="empty-table">
                        <strong>Tidak ada aset yang cocok</strong>
                        <span>Ubah kata kunci, kelas aset, atau sektor.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="table-note">
            Return 1/3/5 tahun memakai harga penyesuaian dalam rupiah. Volatilitas disetahunkan dari
            return harian.
          </p>
        </div>

        {!isNarrow ? (
          <aside className="instrument-detail-wrap">
            {shown ? (
              pricesState.loading ? (
                <div className="skeleton skeleton-detail" aria-busy="true" />
              ) : pricesState.error ? (
                <div className="state-panel state-panel-inline">
                  <h2>Grafik belum bisa dimuat</h2>
                  <p>{pricesState.error}</p>
                  <button type="button" className="btn btn-secondary" onClick={pricesState.reload}>
                    Coba lagi
                  </button>
                </div>
              ) : (
                <InstrumentChart
                  instrument={shown}
                  points={points}
                  currency={currency}
                  nativeAvailable={Boolean(pricesState.prices?.series[shown.symbol]?.native)}
                  range={range}
                  onRangeChange={setRange}
                  onNativeChange={setNativeView}
                  onPointSelect={setSelectedPoint}
                  selectedPoint={selectedPoint}
                />
              )
            ) : (
              <div className="state-panel state-panel-inline">
                <h2>Pilih instrumen</h2>
                <p>Hasil filter tidak memiliki aset.</p>
              </div>
            )}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
