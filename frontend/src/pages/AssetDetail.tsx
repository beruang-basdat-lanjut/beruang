import { useEffect, useMemo, useState } from "react";

import Change from "../components/Change";
import PageHeader from "../components/PageHeader";
import PriceVolumeChart from "../components/PriceVolumeChart";
import Segmented from "../components/Segmented";
import { ArrowLeftIcon, DownloadIcon } from "../components/icons";
import { useMarket, usePrices } from "../data/MarketProvider";
import { assetClassLabel, instrumentClass, type Instrument } from "../types/market";
import {
  formatCompactNumber,
  formatDate,
  formatPercent,
  formatRupiah,
  formatUnitPrice,
  shortSymbol,
} from "../lib/format";
import { RANGES, rangeLabel, rangeMonths, type RangeValue } from "../lib/ranges";
import { Link, useRouter } from "../lib/router";
import { pointsSince, priceStats, symbolPoints, type PricePoint } from "../lib/series";
import { usePageTitle } from "../lib/usePageTitle";

function MetaLine({ instrument }: { instrument: Instrument }) {
  const cls = instrumentClass(instrument);
  return (
    <span className="asset-meta-line">
      {cls ? assetClassLabel[cls] : "Aset"}
      {instrument.sector ? ` / ${instrument.sector}` : ""}
      <span className="meta-slash">/</span>
      {instrument.currency === "USD" ? "Harga asli USD, dikonversi ke IDR" : "Rupiah"}
    </span>
  );
}

export default function AssetDetail() {
  const { pathname, navigate } = useRouter();
  const symbol = decodeURIComponent(pathname.split("/")[2] ?? "");
  const { market, loading: marketLoading, error: marketError, reload } = useMarket();
  const pricesState = usePrices();
  const [range, setRange] = useState<RangeValue>("1y");
  const [nativeView, setNativeView] = useState(false);
  const [selectedPoint, setSelectedPoint] = useState<PricePoint | null>(null);
  const [visibleRows, setVisibleRows] = useState(30);

  const instrument = market?.instruments.find((item) => item.symbol === symbol) ?? null;
  usePageTitle(
    instrument ? `${shortSymbol(instrument.symbol)} — ${instrument.name}` : "Detail instrumen",
  );

  useEffect(() => {
    setNativeView(false);
    setSelectedPoint(null);
    setVisibleRows(30);
  }, [symbol]);

  const allPoints = useMemo(
    () =>
      pricesState.prices && instrument
        ? symbolPoints(pricesState.prices, instrument.symbol, nativeView)
        : [],
    [instrument, nativeView, pricesState.prices],
  );
  const points = useMemo(() => pointsSince(allPoints, rangeMonths(range)), [allPoints, range]);
  const stats = useMemo(() => priceStats(points), [points]);
  const currency = nativeView && instrument?.currency === "USD" ? "USD" : "IDR";
  const latest = points[points.length - 1];

  useEffect(() => {
    setSelectedPoint(null);
    setVisibleRows(30);
  }, [range, nativeView]);

  const dailyRows = useMemo(() => {
    return points
      .map((point, index) => {
        const previous = points[index - 1]?.value ?? point.value;
        return {
          ...point,
          change: previous ? point.value / previous - 1 : 0,
        };
      })
      .reverse();
  }, [points]);

  const downloadCsv = () => {
    if (!instrument || !points.length) return;
    const header = "tanggal,harga_penyesuaian,volume,mata_uang";
    const rows = points.map(
      (point) => `${point.date},${point.value},${point.volume ?? 0},${currency}`,
    );
    const blob = new Blob([`${header}\n${rows.join("\n")}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `beruang-${instrument.symbol}-${range}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  if (marketLoading || (!market && !marketError)) {
    return (
      <div className="page" aria-busy="true">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-lede" />
        <div className="skeleton skeleton-chart" />
        <div className="skeleton skeleton-table" />
      </div>
    );
  }

  if (marketError || !market) {
    return (
      <div className="state-panel">
        <h1>Data instrumen belum bisa dimuat</h1>
        <p>{marketError ?? "Snapshot pasar tidak tersedia."}</p>
        <button type="button" className="btn btn-primary" onClick={reload}>
          Coba lagi
        </button>
      </div>
    );
  }

  if (!instrument) {
    return (
      <div className="state-panel">
        <h1>Instrumen tidak ditemukan</h1>
        <p>
          Simbol <code>{symbol || "kosong"}</code> tidak ada di koleksi instrumen. Daftar aset
          mengikuti seed, bukan di-hardcode di halaman.
        </p>
        <Link to="/instrumen" className="btn btn-primary">
          Kembali ke eksplorasi
        </Link>
      </div>
    );
  }

  const isAsset = instrument.kind === "asset";
  const simulatorHref = `/simulator?p=${encodeURIComponent(instrument.symbol)}:100&from=2019-01-02&to=${market.as_of}`;
  const latestIdr = instrument.latest.adj_close_idr;

  return (
    <div className="page asset-page">
      <button type="button" className="back-link" onClick={() => navigate("/instrumen")}>
        <ArrowLeftIcon width={15} height={15} />
        Eksplorasi instrumen
      </button>

      <PageHeader
        title={instrument.name}
        description={
          <span className="asset-subtitle">
            <strong>{shortSymbol(instrument.symbol)}</strong>
            <MetaLine instrument={instrument} />
          </span>
        }
        meta={
          <>
            <span className="eod-pill">
              <span className="live-dot" aria-hidden="true" />
              Penutupan {formatDate(instrument.latest.date)}
            </span>
            <span className="meta-note">Data pertama {formatDate(instrument.first_date)}</span>
          </>
        }
        actions={
          isAsset ? (
            <Link to={simulatorHref} className="btn btn-primary">
              Simulasikan aset ini
            </Link>
          ) : (
            <span className="meta-note">Benchmark tidak dapat dipilih sebagai aset.</span>
          )
        }
      />

      <section className="asset-quote-strip">
        <div className="asset-price-block">
          <span className="asset-price-label">Harga penyesuaian</span>
          <div className="asset-price-row">
            <strong>{formatUnitPrice(latest?.value ?? latestIdr, currency)}</strong>
            <Change value={stats.latestChange} />
          </div>
          {instrument.currency === "USD" ? (
            <span className="asset-native-note">
              {currency === "USD"
                ? `Setara ${formatRupiah(latestIdr)} / unit`
                : `Harga asli ${formatUnitPrice(instrument.latest.close_native ?? 0, "USD")} / unit`}
            </span>
          ) : null}
        </div>
        <div className="asset-quote-facts">
          <div>
            <span>Return {rangeLabel(range)}</span>
            <strong className={stats.periodReturn >= 0 ? "is-up" : "is-down"}>
              {formatPercent(stats.periodReturn)}
            </strong>
          </div>
          <div>
            <span>Volatilitas disetahunkan</span>
            <strong>
              {stats.annualisedVolatility === null
                ? "—"
                : formatPercent(stats.annualisedVolatility)}
            </strong>
          </div>
          <div>
            <span>Max drawdown</span>
            <strong className="is-down">{formatPercent(stats.maxDrawdown)}</strong>
          </div>
          <div>
            <span>Rentang harga</span>
            <strong>
              {formatUnitPrice(stats.low, currency)} – {formatUnitPrice(stats.high, currency)}
            </strong>
          </div>
        </div>
      </section>

      <section className="asset-chart-panel">
        <div className="asset-chart-toolbar">
          <div className="range-tabs" role="group" aria-label="Periode grafik">
            {RANGES.map((item) => (
              <button
                key={item.value}
                type="button"
                className={range === item.value ? "is-active" : ""}
                onClick={() => setRange(item.value)}
                aria-pressed={range === item.value}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="asset-chart-actions">
            {instrument.currency === "USD" ? (
              <Segmented
                value={currency}
                options={[
                  { value: "IDR", label: "IDR" },
                  { value: "USD", label: "USD" },
                ]}
                onChange={(value) => setNativeView(value === "USD")}
                label="Mata uang grafik"
                size="sm"
              />
            ) : null}
            <button type="button" className="btn btn-ghost btn-small" onClick={downloadCsv}>
              <DownloadIcon width={15} height={15} />
              Unduh CSV
            </button>
          </div>
        </div>

        {pricesState.loading ? (
          <div className="skeleton skeleton-chart" aria-busy="true" />
        ) : pricesState.error ? (
          <div className="state-panel state-panel-inline">
            <h2>Riwayat harga belum bisa dimuat</h2>
            <p>{pricesState.error}</p>
            <button type="button" className="btn btn-secondary" onClick={pricesState.reload}>
              Coba lagi
            </button>
          </div>
        ) : (
          <>
            <PriceVolumeChart
              points={points}
              currency={currency}
              height="clamp(300px, 40vw, 460px)"
              ariaLabel={`Grafik harga ${instrument.name} dan volume, periode ${rangeLabel(range)}`}
              onPointSelect={setSelectedPoint}
            />
            <div className="asset-chart-detail" aria-live="polite">
              {selectedPoint ? (
                <>
                  <span>{formatDate(selectedPoint.date)}</span>
                  <strong>{formatUnitPrice(selectedPoint.value, currency)}</strong>
                  <span>Volume {formatCompactNumber(selectedPoint.volume ?? 0)}</span>
                </>
              ) : (
                <span>
                  Klik titik pada grafik untuk melihat penutupan dan volume pada tanggal tersebut.
                </span>
              )}
            </div>
          </>
        )}
      </section>

      <section className="asset-table-section">
        <div className="section-head">
          <div>
            <h2>Data harian</h2>
            <p>
              Harga penyesuaian {currency === "USD" ? "dalam USD asli" : "dalam rupiah"} untuk
              periode {rangeLabel(range)}. {points.length} baris tersedia.
            </p>
          </div>
          <span className="meta-note">Terbaru di atas</span>
        </div>

        <div className="table-scroll">
          <table className="data-table asset-daily-table">
            <caption className="sr-only">Data harga harian {instrument.name}</caption>
            <thead>
              <tr>
                <th scope="col">Tanggal</th>
                <th scope="col">Harga penyesuaian</th>
                <th scope="col">Perubahan</th>
                <th scope="col">Volume</th>
                <th scope="col">Mata uang</th>
              </tr>
            </thead>
            <tbody>
              {dailyRows.slice(0, visibleRows).map((row) => (
                <tr key={row.date}>
                  <td>{formatDate(row.date)}</td>
                  <td>{formatUnitPrice(row.value, currency)}</td>
                  <td>
                    <Change value={row.change} size="sm" />
                  </td>
                  <td>{formatCompactNumber(row.volume ?? 0)}</td>
                  <td>{currency}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <span>
            Menampilkan {Math.min(visibleRows, dailyRows.length)} dari {dailyRows.length} baris
          </span>
          {visibleRows < dailyRows.length ? (
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => setVisibleRows((count) => count + 30)}
            >
              Muat 30 baris lagi
            </button>
          ) : null}
        </div>
        <p className="table-note">
          Harga penyesuaian memperhitungkan dividen dan split. Volume mengikuti satuan asli dari
          sumber.
        </p>
      </section>
    </div>
  );
}
