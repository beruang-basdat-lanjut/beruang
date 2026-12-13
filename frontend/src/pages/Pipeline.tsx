import { useState } from "react";
import type { EChartsOption } from "echarts";

import {
  getPipelineRun,
  getPipelineRuns,
  getPipelineStatus,
  type PipelineRun,
} from "../api/client";
import EChart from "../charts/EChart";
import { axisLabelMono, chartColors, tooltipShell } from "../charts/theme";
import ApiStatus from "../components/ApiStatus";
import Drawer from "../components/Drawer";
import PageHeader from "../components/PageHeader";
import StatusPill from "../components/StatusPill";
import { useApi } from "../hooks/useApi";
import { formatDate, formatDateTime, formatDuration, formatNumber } from "../lib/format";
import { usePageTitle } from "../lib/usePageTitle";

type RunStatus = "success" | "failed" | "running";

const statusLabel: Record<RunStatus, string> = {
  success: "Berhasil",
  failed: "Gagal",
  running: "Berjalan",
};

const statusTone: Record<RunStatus, "success" | "warning" | "danger" | "info"> = {
  success: "success",
  failed: "danger",
  running: "info",
};

const sourceLabel: Record<string, string> = {
  yahoo: "Yahoo Finance",
  sample: "Sample fallback",
  replay: "Replay",
  bootstrap: "Bootstrap",
};

const COLLECTION_NOTES: Record<string, { kind: string; note: string }> = {
  instruments: { kind: "reguler", note: "Master aset" },
  instrument_details: { kind: "reguler", note: "Deskripsi saham" },
  prices_daily: { kind: "time-series", note: "Harga harian aset" },
  benchmarks_daily: { kind: "time-series", note: "IHSG" },
  fx_daily: { kind: "time-series", note: "Kurs USD/IDR" },
  index_constituents: { kind: "reguler", note: "Anggota IDX30 awal" },
  market_summary: { kind: "reguler", note: "Ringkasan pasar" },
  pipeline_runs: { kind: "reguler", note: "Audit ETL" },
  simulations: { kind: "reguler", note: "Cache hasil backtest" },
};

type RunFilter = "all" | RunStatus;

const filters: { value: RunFilter; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "success", label: "Berhasil" },
  { value: "running", label: "Berjalan" },
  { value: "failed", label: "Gagal" },
];

function statusOf(run: PipelineRun): RunStatus {
  if (run.status === "success" || run.status === "failed") return run.status;
  return "running";
}

function lagChartOption(partitions: Record<string, number>): EChartsOption {
  const entries = Object.entries(partitions);
  return {
    animationDuration: 400,
    grid: { left: 8, right: 12, top: 16, bottom: 26, containLabel: true },
    tooltip: {
      ...tooltipShell,
      trigger: "axis",
      axisPointer: { type: "shadow" },
      formatter: (params: unknown) => {
        const item = (Array.isArray(params) ? params : [params])[0] as
          | { name?: string; value?: number }
          | undefined;
        return `<div style="font-family:'Azeret Mono',monospace;font-size:11px;opacity:.7">Partisi ${item?.name ?? ""}</div><strong>${formatNumber(Number(item?.value ?? 0))} event</strong>`;
      },
    },
    xAxis: {
      type: "category",
      data: entries.map(([partition]) => partition),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { ...axisLabelMono },
    },
    yAxis: {
      type: "value",
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        ...axisLabelMono,
        formatter: (value: string | number) => formatNumber(Number(value)),
      },
      splitLine: { lineStyle: { color: chartColors.grid, type: "dashed" } },
    },
    series: [
      {
        name: "Lag",
        type: "bar",
        data: entries.map(([, lag]) => lag),
        barWidth: 22,
        itemStyle: { color: chartColors.amber, borderRadius: [2, 2, 0, 0] },
      },
    ],
  };
}

export default function Pipeline() {
  usePageTitle("Pipeline monitor");
  const [filter, setFilter] = useState<RunFilter>("all");
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const runs = useApi(() => getPipelineRuns(30), [], 20000);
  const status = useApi(getPipelineStatus, [], 20000);
  const detail = useApi(
    () => (selectedRunId ? getPipelineRun(selectedRunId) : Promise.resolve(null)),
    [selectedRunId],
  );

  const runList = (runs.data ?? []).filter((run) => filter === "all" || statusOf(run) === filter);
  const lastRun = runs.data?.[0] ?? null;
  const s = status.data;
  const kafka = s?.kafka;
  const lagTotal = kafka?.lag ?? 0;
  const timeSeriesCount = s
    ? Object.keys(s.collections).filter((name) => COLLECTION_NOTES[name]?.kind === "time-series")
        .length
    : 0;
  const selectedRun = detail.data;

  const freshnessTone = (lastDate: string): "ok" | "warn" | "stale" => {
    const today = new Date().toISOString().slice(0, 10);
    const days = Math.round(
      (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastDate}T00:00:00Z`)) / 86_400_000,
    );
    if (days <= 2) return "ok";
    if (days <= 7) return "warn";
    return "stale";
  };

  return (
    <div className="page pipeline-page">
      <PageHeader
        title="Pipeline monitor"
        description="Riwayat run ETL, isi koleksi MongoDB, kesegaran data, dan lag consumer Kafka. Semua angka dibaca langsung dari API backend."
        meta={
          <>
            <span className="eod-pill">
              <span className="live-dot" aria-hidden="true" />
              Diperbarui otomatis tiap 20 detik
            </span>
            <span className="meta-note">Zona waktu Asia/Jakarta</span>
          </>
        }
      />

      <section className="pipeline-hero">
        <div className="pipeline-hero-main">
          <span className="pipeline-kicker">Run terakhir</span>
          <div className="pipeline-hero-status">
            {lastRun ? (
              <>
                <strong>{statusLabel[statusOf(lastRun)]}</strong>
                <StatusPill tone={statusTone[statusOf(lastRun)]}>{lastRun.dag_id}</StatusPill>
              </>
            ) : (
              <strong>{runs.loading ? "Memuat…" : "Belum ada run"}</strong>
            )}
          </div>
          {lastRun ? (
            <p>
              {lastRun.started_at ? formatDateTime(lastRun.started_at) : "—"}
              {lastRun.duration_s ? ` / ${formatDuration(lastRun.duration_s)}` : ""}
              {lastRun.rows ? ` / ${formatNumber(lastRun.rows.clean_rows)} baris clean` : ""}
              {lastRun.sources?.length
                ? ` / sumber ${lastRun.sources.map((source) => sourceLabel[source] ?? source).join(", ")}`
                : ""}
            </p>
          ) : (
            <p>
              Pipeline belum pernah berjalan. Jalankan DAG <code>bootstrap</code> atau{" "}
              <code>eod_pipeline</code> untuk mengisi data.
            </p>
          )}
          <div className="pipeline-hero-meta">
            <span>Raw → clean → Kafka → MongoDB</span>
            <span>
              Consumer lag {kafka?.error ? "tidak terbaca" : `${formatNumber(lagTotal)} event`}
            </span>
          </div>
        </div>
        <div className="pipeline-hero-side">
          <div className="pipeline-api">
            <span>Koneksi API</span>
            <ApiStatus />
          </div>
          <div className="pipeline-lag-mini">
            <div>
              <span>Lag consumer</span>
              <strong>{kafka?.error ? "—" : `${formatNumber(lagTotal)} event`}</strong>
            </div>
            {kafka?.error ? (
              <span className="meta-note">{kafka.error}</span>
            ) : (
              <span className="meta-note">
                Topic {kafka?.topic ?? "prices.eod"} · group {kafka?.group ?? "—"}
              </span>
            )}
          </div>
        </div>
      </section>

      <section className="pipeline-kpis" aria-label="Ringkasan pipeline">
        <div className="pipeline-kpi">
          <span>Run terakhir</span>
          <strong>{lastRun?.started_at ? formatDate(lastRun.started_at.slice(0, 10)) : "—"}</strong>
          <small>{lastRun?.dag_id ?? "belum ada"}</small>
        </div>
        <div className="pipeline-kpi">
          <span>Baris clean terakhir</span>
          <strong>{lastRun?.rows ? formatNumber(lastRun.rows.clean_rows) : "—"}</strong>
          <small>
            {lastRun?.rows ? `${formatNumber(lastRun.rows.events)} event Kafka` : "belum ada data"}
          </small>
        </div>
        <div className="pipeline-kpi">
          <span>Lag consumer</span>
          <strong>{kafka?.error ? "—" : formatNumber(lagTotal)}</strong>
          <small>{kafka?.error ? "Kafka tidak terjangkau" : "event menunggu dikonsumsi"}</small>
        </div>
        <div className="pipeline-kpi">
          <span>Koleksi</span>
          <strong>{s ? Object.keys(s.collections).length : "—"}</strong>
          <small>{timeSeriesCount} time-series collection</small>
        </div>
      </section>

      <div className="pipeline-chart-grid">
        <section className="chart-block lag-block">
          <div className="subhead">
            <div>
              <h3>Lag per partisi</h3>
              <span>
                Jumlah event tertunda di topic {kafka?.topic ?? "prices.eod"} per partisi Kafka.
              </span>
            </div>
            <span className="lag-max-label">
              {kafka?.error ? "—" : `${formatNumber(lagTotal)} event total`}
            </span>
          </div>
          {kafka && Object.keys(kafka.partitions).length ? (
            <EChart
              option={lagChartOption(kafka.partitions)}
              height={230}
              ariaLabel="Lag consumer Kafka per partisi"
            />
          ) : (
            <div className="sector-placeholder">
              <h3>{kafka?.error ? "Kafka tidak terjangkau" : "Lag nol"}</h3>
              <p>
                {kafka?.error
                  ? "Consumer group tidak bisa dibaca saat ini. Run tetap berjalan; lag akan tampil lagi saat Kafka pulih."
                  : "Semua event sudah dikonsumsi. Setelah run EOD atau replay berjalan, grafik partisi akan muncul di sini."}
              </p>
            </div>
          )}
        </section>

        <section className="replay-card">
          <div className="subhead">
            <h3>Kafka &amp; replay</h3>
            <StatusPill tone={kafka?.error ? "danger" : "success"}>
              {kafka?.error ? "Gangguan" : "Sehat"}
            </StatusPill>
          </div>
          <div className="replay-figure">
            <span>Topic event harga</span>
            <strong>{kafka?.topic ?? "prices.eod"}</strong>
            <small>consumer group {kafka?.group ?? "—"}</small>
          </div>
          <dl className="replay-facts">
            <div>
              <dt>Mode replay</dt>
              <dd>DAG replay mengirim ulang histori clean/ ke topic yang sama</dd>
            </div>
            <div>
              <dt>Idempotensi</dt>
              <dd>Consumer upsert per (symbol, tanggal), aman diulang</dd>
            </div>
            <div>
              <dt>Fallback sumber</dt>
              <dd>Yahoo gagal → sample-data, tercatat sebagai issue source_fallback</dd>
            </div>
          </dl>
          <p className="replay-note">
            Replay dijalankan lewat Airflow, bukan dari UI, supaya kecepatan kirimnya bisa diatur
            per demo.
          </p>
        </section>
      </div>

      <div className="pipeline-data-grid">
        <section className="pipeline-collections">
          <div className="subhead">
            <div>
              <h3>Isi koleksi</h3>
              <span>Jumlah dokumen per koleksi MongoDB.</span>
            </div>
            <span className="meta-note">{s ? Object.keys(s.collections).length : "—"} koleksi</span>
          </div>
          <div className="table-scroll">
            <table className="data-table pipeline-table">
              <caption className="sr-only">Jumlah dokumen per koleksi MongoDB</caption>
              <thead>
                <tr>
                  <th scope="col">Koleksi</th>
                  <th scope="col">Jenis</th>
                  <th scope="col" className="is-numeric">
                    Dokumen
                  </th>
                </tr>
              </thead>
              <tbody>
                {s ? (
                  Object.entries(s.collections).map(([name, count]) => {
                    const meta = COLLECTION_NOTES[name] ?? { kind: "reguler", note: "" };
                    return (
                      <tr key={name}>
                        <th scope="row">
                          <span className="collection-name">{name}</span>
                          <small>{meta.note}</small>
                        </th>
                        <td>
                          <span className="kind-tag">{meta.kind}</span>
                        </td>
                        <td className="is-numeric">{formatNumber(count)}</td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={3}>
                      <div className="empty-table">
                        <strong>
                          {status.error ? "Status pipeline belum bisa dimuat" : "Memuat status…"}
                        </strong>
                        <span>
                          {status.error ??
                            "Pertanyaan pertama ke Kafka bisa memakan waktu beberapa detik."}
                        </span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="pipeline-freshness">
          <div className="subhead">
            <div>
              <h3>Kesegaran data</h3>
              <span>Tanggal data terakhir per koleksi dan kelas aset.</span>
            </div>
          </div>
          <ul className="freshness-list">
            {(s?.freshness ?? []).map((row) => (
              <li key={`${row.collection}-${row.asset_class}`}>
                <span
                  className={`freshness-dot freshness-${freshnessTone(row.last_date)}`}
                  aria-hidden="true"
                />
                <div>
                  <strong>
                    {row.asset_class || row.collection}
                    <small className="meta-slash"> / {row.collection}</small>
                  </strong>
                  <span>{row.symbols} simbol</span>
                </div>
                <time dateTime={row.last_date}>{formatDate(row.last_date)}</time>
              </li>
            ))}
            {s && s.freshness.length === 0 ? (
              <li>
                <span className="freshness-dot freshness-template" aria-hidden="true" />
                <div>
                  <strong>Belum ada data</strong>
                  <span>Time-series collection masih kosong.</span>
                </div>
              </li>
            ) : null}
          </ul>
          <div className="freshness-foot">
            <p>
              Data pasar diperbarui harian pukul 18.00 WIB. Akhir pekan hanya kripto yang
              diperbarui.
            </p>
          </div>
        </section>
      </div>

      <section className="pipeline-runs">
        <div className="section-head">
          <div>
            <h2>Riwayat run</h2>
            <p>Klik satu run untuk melihat jumlah baris, sumber, dan issue yang tercatat.</p>
          </div>
          <div className="run-filter" role="group" aria-label="Filter status run">
            {filters.map((item) => (
              <button
                key={item.value}
                type="button"
                className={filter === item.value ? "is-active" : ""}
                onClick={() => setFilter(item.value)}
                aria-pressed={filter === item.value}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table runs-table">
            <caption className="sr-only">Riwayat run pipeline</caption>
            <thead>
              <tr>
                <th scope="col">Waktu</th>
                <th scope="col">DAG</th>
                <th scope="col">Sumber</th>
                <th scope="col" className="is-numeric">
                  Clean
                </th>
                <th scope="col" className="is-numeric">
                  Event
                </th>
                <th scope="col" className="is-numeric">
                  Durasi
                </th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {runList.length ? (
                runList.map((run) => (
                  <tr key={run.run_id} onClick={() => setSelectedRunId(run.run_id)}>
                    <th scope="row">
                      <button
                        type="button"
                        className="run-time-button"
                        onClick={() => setSelectedRunId(run.run_id)}
                      >
                        <strong>
                          {run.started_at ? formatDate(run.started_at.slice(0, 10)) : "—"}
                        </strong>
                        <span>
                          {run.started_at ? formatDateTime(run.started_at) : "waktu tidak tercatat"}
                        </span>
                      </button>
                    </th>
                    <td>
                      <span className="dag-tag">{run.dag_id}</span>
                    </td>
                    <td>
                      {run.sources?.length
                        ? run.sources.map((source) => sourceLabel[source] ?? source).join(", ")
                        : "—"}
                    </td>
                    <td className="is-numeric">
                      {run.rows ? formatNumber(run.rows.clean_rows) : "—"}
                    </td>
                    <td className="is-numeric">{run.rows ? formatNumber(run.rows.events) : "—"}</td>
                    <td className="is-numeric">
                      {run.duration_s != null ? formatDuration(run.duration_s) : "—"}
                    </td>
                    <td>
                      <StatusPill tone={statusTone[statusOf(run)]}>
                        {statusLabel[statusOf(run)]}
                      </StatusPill>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-table">
                      <strong>
                        {runs.data?.length
                          ? "Tidak ada run dengan status ini"
                          : "Belum ada run tercatat"}
                      </strong>
                      <span>
                        {runs.data?.length
                          ? "Ubah filter atau tampilkan semua run."
                          : "Jalankan pipeline ETL dari Airflow, lalu riwayatnya muncul di sini."}
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="table-note">
          Issue EOD harian (harga tidak wajar, fallback sumber) tersimpan di dokumen run
          masing-masing.
        </p>
      </section>

      <Drawer
        open={selectedRunId !== null}
        onClose={() => setSelectedRunId(null)}
        title={selectedRun ? selectedRun.dag_id : "Detail run"}
        subtitle={selectedRun?.started_at ? formatDateTime(selectedRun.started_at) : undefined}
        width="520px"
      >
        {selectedRun ? (
          <div className="drawer-stack">
            <div className="drawer-stat-grid">
              <div>
                <span>Status</span>
                <StatusPill tone={statusTone[statusOf(selectedRun)]}>
                  {statusLabel[statusOf(selectedRun)]}
                </StatusPill>
              </div>
              <div>
                <span>Durasi</span>
                <strong>
                  {selectedRun.duration_s != null ? formatDuration(selectedRun.duration_s) : "—"}
                </strong>
              </div>
              <div>
                <span>Baris clean / event</span>
                <strong>
                  {selectedRun.rows
                    ? `${formatNumber(selectedRun.rows.clean_rows)} / ${formatNumber(selectedRun.rows.events)}`
                    : "—"}
                </strong>
              </div>
              <div>
                <span>Issue tercatat</span>
                <strong>{selectedRun.issue_count}</strong>
              </div>
            </div>
            <div className="run-detail-meta">
              <span>Sumber</span>
              <strong>
                {selectedRun.sources?.length
                  ? selectedRun.sources.map((source) => sourceLabel[source] ?? source).join(", ")
                  : "—"}
              </strong>
              <span>Jendela</span>
              <strong>
                {selectedRun.window
                  ? `${formatDate(selectedRun.window.start)} – ${formatDate(selectedRun.window.end)}`
                  : "—"}
              </strong>
              <span>Run ID</span>
              <code>{selectedRun.run_id}</code>
            </div>
            {selectedRun.error ? (
              <p className="drawer-copy">
                <strong>Error.</strong> {selectedRun.error}
              </p>
            ) : null}
            <div className="run-issues">
              <h3>Issue dan catatan</h3>
              {selectedRun.issues.length ? (
                <ul>
                  {selectedRun.issues.map((issue, index) => (
                    <li key={`${issue.rule}-${index}`}>
                      <code>{issue.rule}</code>
                      {issue.symbol ? ` · ${issue.symbol}` : ""}
                      {issue.date ? ` · ${issue.date}` : ""} — {issue.detail}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Tidak ada issue yang tercatat pada run ini.</p>
              )}
            </div>
            <p className="drawer-copy">
              Ringkasan ini mengikuti field <code>pipeline_runs.issues</code> pada rancangan MongoDB
              (AGENTS.md §6).
            </p>
          </div>
        ) : (
          <p>Memuat detail run…</p>
        )}
      </Drawer>
    </div>
  );
}
