import { useState } from "react";

import {
  getPipelineRun,
  getPipelineRuns,
  getPipelineStatus,
  type PipelineRun,
} from "../api/client";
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
  sample: "Data cadangan",
  replay: "Kirim ulang histori",
  bootstrap: "Pemuatan awal",
};

const dagLabel: Record<string, string> = {
  bootstrap: "Pemuatan awal",
  eod_pipeline: "Pembaruan harian",
  backfill: "Pengisian histori",
  replay: "Kirim ulang histori",
};

const assetClassLabel: Record<string, string> = {
  stock: "Saham",
  crypto: "Kripto",
  commodity: "Komoditas",
  index: "Indeks",
  fx: "Kurs",
};

/** What each stored dataset is, in words users understand. */
const COLLECTION_INFO: Record<string, { kind: "histori" | "katalog"; note: string }> = {
  instruments: { kind: "katalog", note: "Daftar aset yang bisa dipilih" },
  instrument_details: { kind: "katalog", note: "Deskripsi tiap saham" },
  prices_daily: { kind: "histori", note: "Harga harian saham, kripto, dan komoditas" },
  benchmarks_daily: { kind: "histori", note: "Harga harian IHSG" },
  fx_daily: { kind: "histori", note: "Kurs USD/IDR harian" },
  index_constituents: { kind: "katalog", note: "Daftar awal anggota IDX30" },
  market_summary: { kind: "katalog", note: "Ringkasan pasar per hari" },
  pipeline_runs: { kind: "katalog", note: "Riwayat pembaruan data" },
  simulations: { kind: "katalog", note: "Hasil simulasi yang pernah dijalankan" },
};

const issueLabel: Record<string, string> = {
  unknown_ticker: "Aset tidak dikenal",
  duplicate: "Data ganda",
  non_positive_price: "Harga tidak valid",
  spike: "Lonjakan tak wajar",
  no_fx_rate: "Kurs tidak tersedia",
  source_fallback: "Sumber cadangan dipakai",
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

function dagName(dagId: string): string {
  return dagLabel[dagId] ?? dagId;
}

function sourceName(source: string): string {
  return sourceLabel[source] ?? source;
}

function issueName(rule: string): string {
  return issueLabel[rule] ?? rule;
}

function freshnessTone(lastDate: string): "ok" | "warn" | "stale" {
  const today = new Date().toISOString().slice(0, 10);
  const days = Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastDate}T00:00:00Z`)) / 86_400_000,
  );
  if (days <= 2) return "ok";
  if (days <= 7) return "warn";
  return "stale";
}

export default function Pipeline() {
  usePageTitle("Status data");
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
  const totalDocs = s ? Object.values(s.collections).reduce((sum, count) => sum + count, 0) : null;
  const selectedRun = detail.data;

  return (
    <div className="page pipeline-page">
      <PageHeader
        title="Status data"
        description="Seberapa segar data di aplikasi ini: kapan terakhir diperbarui, apa saja yang tersimpan, dan apakah pembaruan berjalan lancar."
        meta={
          <>
            <span className="eod-pill">
              <span className="live-dot" aria-hidden="true" />
              Halaman ini menyegarkan diri tiap 20 detik
            </span>
            <span className="meta-note">Waktu mengikuti Jakarta (WIB)</span>
          </>
        }
      />

      <section className="pipeline-hero">
        <div className="pipeline-hero-main">
          <span className="pipeline-kicker">Pembaruan terakhir</span>
          <div className="pipeline-hero-status">
            {lastRun ? (
              <>
                <strong>{statusLabel[statusOf(lastRun)]}</strong>
                <StatusPill tone={statusTone[statusOf(lastRun)]}>
                  {dagName(lastRun.dag_id)}
                </StatusPill>
              </>
            ) : (
              <strong>{runs.loading ? "Memuat…" : "Belum ada pembaruan"}</strong>
            )}
          </div>
          {lastRun ? (
            <p>
              {lastRun.started_at ? formatDateTime(lastRun.started_at) : "—"}
              {lastRun.duration_s ? ` / ${formatDuration(lastRun.duration_s)}` : ""}
              {lastRun.rows ? ` / ${formatNumber(lastRun.rows.clean_rows)} baris data` : ""}
              {lastRun.sources?.length
                ? ` / sumber ${lastRun.sources.map(sourceName).join(", ")}`
                : ""}
            </p>
          ) : (
            <p>
              Belum ada pembaruan yang tercatat. Data akan terisi otomatis setelah proses pembaruan
              pertama selesai.
            </p>
          )}
          <div className="pipeline-hero-meta">
            <span>Harga diperbarui setiap hari setelah pasar tutup</span>
            <span>
              Antrian pembaruan{" "}
              {s?.kafka.error ? "tidak terbaca" : `${formatNumber(s?.kafka.lag ?? 0)} entri`}
            </span>
          </div>
        </div>
        <div className="pipeline-hero-side">
          <div className="pipeline-api">
            <span>Ketersediaan data</span>
            <ApiStatus />
          </div>
          <div className="pipeline-lag-mini">
            <div>
              <span>Antrian pembaruan</span>
              <strong>{s?.kafka.error ? "—" : `${formatNumber(s?.kafka.lag ?? 0)} entri`}</strong>
            </div>
            {s?.kafka.error ? (
              <span className="meta-note">Pemeriksaan antrian sementara tidak tersedia</span>
            ) : (
              <span className="meta-note">Entri yang masih menunggu dituliskan ke penyimpanan</span>
            )}
          </div>
        </div>
      </section>

      <section className="pipeline-kpis" aria-label="Ringkasan status data">
        <div className="pipeline-kpi">
          <span>Pembaruan terakhir</span>
          <strong>{lastRun?.started_at ? formatDate(lastRun.started_at.slice(0, 10)) : "—"}</strong>
          <small>{lastRun ? dagName(lastRun.dag_id) : "belum ada"}</small>
        </div>
        <div className="pipeline-kpi">
          <span>Baris data terproses</span>
          <strong>{lastRun?.rows ? formatNumber(lastRun.rows.clean_rows) : "—"}</strong>
          <small>pada pembaruan terakhir</small>
        </div>
        <div className="pipeline-kpi">
          <span>Antrian pembaruan</span>
          <strong>{s?.kafka.error ? "—" : formatNumber(s?.kafka.lag ?? 0)}</strong>
          <small>{s?.kafka.error ? "sementara tidak terbaca" : "entri tertunda"}</small>
        </div>
        <div className="pipeline-kpi">
          <span>Data tersimpan</span>
          <strong>{totalDocs === null ? "—" : formatNumber(totalDocs)}</strong>
          <small>entri di seluruh dataset</small>
        </div>
      </section>

      <div className="pipeline-chart-grid">
        <section className="chart-block lag-block">
          <div className="subhead">
            <div>
              <h3>Antrian pembaruan</h3>
              <span>
                Saat harga baru masuk, ia mengantre sebentar sebelum tersimpan dan tampil di
                aplikasi.
              </span>
            </div>
            <span className="lag-max-label">
              {s?.kafka.error ? "—" : `${formatNumber(s?.kafka.lag ?? 0)} entri`}
            </span>
          </div>
          {s?.kafka.error ? (
            <div className="sector-placeholder">
              <h3>Antrian tidak terbaca</h3>
              <p>
                Pembaruan data tetap berjalan; jumlah antrean akan tampil lagi ketika pemeriksaan
                pulih.
              </p>
            </div>
          ) : (s?.kafka.lag ?? 0) > 0 ? (
            <div className="lag-state lag-state-busy">
              <strong>{formatNumber(s?.kafka.lag ?? 0)}</strong>
              <span>entri sedang diproses — data terbaru menyusul dalam beberapa saat</span>
            </div>
          ) : (
            <div className="sector-placeholder">
              <h3>Lancar</h3>
              <p>
                Semua data yang masuk sudah tersimpan. Setelah pembaruan harian berjalan, angka di
                kartu ini tetap nol atau kembali ke nol.
              </p>
            </div>
          )}
        </section>

        <section className="replay-card">
          <div className="subhead">
            <h3>Cara data sampai ke sini</h3>
            <StatusPill tone={s?.kafka.error ? "danger" : "success"}>
              {s?.kafka.error ? "Gangguan" : "Lancar"}
            </StatusPill>
          </div>
          <dl className="replay-facts">
            <div>
              <dt>Jadwal</dt>
              <dd>Harga saham diperbarui setiap hari pukul 18.00 WIB; akhir pekan hanya kripto</dd>
            </div>
            <div>
              <dt>Sumber</dt>
              <dd>
                Harga penutupan harian; bila sumber utama tidak merespon, dipakai data cadangan
              </dd>
            </div>
            <div>
              <dt>Keandalan</dt>
              <dd>Pembaruan yang sama aman diulang — data tidak akan tergandakan per tanggal</dd>
            </div>
          </dl>
          <p className="replay-note">
            Halaman ini hanya laporan, bukan panel kontrol. Pembaruan berjalan otomatis di latar
            belakang.
          </p>
        </section>
      </div>

      <div className="pipeline-data-grid">
        <section className="pipeline-collections">
          <div className="subhead">
            <div>
              <h3>Data tersimpan</h3>
              <span>Jumlah entri per jenis data.</span>
            </div>
            <span className="meta-note">{s ? Object.keys(s.collections).length : "—"} jenis</span>
          </div>
          <div className="table-scroll">
            <table className="data-table pipeline-table">
              <caption className="sr-only">Jumlah entri per jenis data</caption>
              <thead>
                <tr>
                  <th scope="col">Jenis data</th>
                  <th scope="col">Sifat</th>
                  <th scope="col" className="is-numeric">
                    Entri
                  </th>
                </tr>
              </thead>
              <tbody>
                {s ? (
                  Object.entries(s.collections).map(([name, count]) => {
                    const info = COLLECTION_INFO[name] ?? { kind: "katalog" as const, note: "" };
                    return (
                      <tr key={name}>
                        <th scope="row">
                          <span className="collection-name">{info.note || name}</span>
                          <small>{info.kind === "histori" ? "Histori harian" : "Katalog"}</small>
                        </th>
                        <td>
                          <span className="kind-tag">
                            {info.kind === "histori" ? "Histori" : "Katalog"}
                          </span>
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
                          {status.error ? "Status data belum bisa dimuat" : "Memuat status…"}
                        </strong>
                        <span>
                          {status.error ?? "Pemeriksaan pertama bisa memakan waktu beberapa detik."}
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
              <h3>Data terbaru per jenis</h3>
              <span>Tanggal data terakhir yang tersedia untuk tiap kelompok aset.</span>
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
                    {assetClassLabel[row.asset_class] ?? (row.asset_class || row.collection)}
                    <small className="meta-slash"> / {row.symbols} aset</small>
                  </strong>
                  <span>
                    {row.collection === "fx_daily"
                      ? "Kurs USD/IDR"
                      : row.collection === "benchmarks_daily"
                        ? "Indeks"
                        : "Harga harian"}
                  </span>
                </div>
                <time dateTime={row.last_date}>{formatDate(row.last_date)}</time>
              </li>
            ))}
            {s && s.freshness.length === 0 ? (
              <li>
                <span className="freshness-dot freshness-template" aria-hidden="true" />
                <div>
                  <strong>Belum ada data</strong>
                  <span>Histori harga masih kosong.</span>
                </div>
              </li>
            ) : null}
          </ul>
          <div className="freshness-foot">
            <p>
              Titik hijau berarti data segar (maksimal dua hari), kuning menyusut seminggu, merah
              lebih lama dari itu.
            </p>
          </div>
        </section>
      </div>

      <section className="pipeline-runs">
        <div className="section-head">
          <div>
            <h2>Riwayat pembaruan</h2>
            <p>Klik satu pembaruan untuk melihat jumlah datanya dan catatan yang tercatat.</p>
          </div>
          <div className="run-filter" role="group" aria-label="Filter status pembaruan">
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
            <caption className="sr-only">Riwayat pembaruan data</caption>
            <thead>
              <tr>
                <th scope="col">Waktu</th>
                <th scope="col">Proses</th>
                <th scope="col">Sumber</th>
                <th scope="col" className="is-numeric">
                  Baris data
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
                      <span className="dag-tag">{dagName(run.dag_id)}</span>
                    </td>
                    <td>{run.sources?.length ? run.sources.map(sourceName).join(", ") : "—"}</td>
                    <td className="is-numeric">
                      {run.rows ? formatNumber(run.rows.clean_rows) : "—"}
                    </td>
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
                  <td colSpan={6}>
                    <div className="empty-table">
                      <strong>
                        {runs.data?.length
                          ? "Tidak ada pembaruan dengan status ini"
                          : "Belum ada pembaruan tercatat"}
                      </strong>
                      <span>
                        {runs.data?.length
                          ? "Ubah filter atau tampilkan semuanya."
                          : "Setelah proses pembaruan pertama berjalan, riwayatnya muncul di sini."}
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="table-note">
          Temuan seperti harga tidak wajar atau penggunaan data cadangan tercatat pada pembaruan
          yang bersangkutan.
        </p>
      </section>

      <Drawer
        open={selectedRunId !== null}
        onClose={() => setSelectedRunId(null)}
        title={selectedRun ? dagName(selectedRun.dag_id) : "Detail pembaruan"}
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
                <span>Baris data</span>
                <strong>
                  {selectedRun.rows ? formatNumber(selectedRun.rows.clean_rows) : "—"}
                </strong>
              </div>
              <div>
                <span>Catatan</span>
                <strong>{selectedRun.issue_count}</strong>
              </div>
            </div>
            <div className="run-detail-meta">
              <span>Sumber</span>
              <strong>
                {selectedRun.sources?.length ? selectedRun.sources.map(sourceName).join(", ") : "—"}
              </strong>
              <span>Jangka data</span>
              <strong>
                {selectedRun.window
                  ? `${formatDate(selectedRun.window.start)} – ${formatDate(selectedRun.window.end)}`
                  : "—"}
              </strong>
            </div>
            {selectedRun.error ? (
              <p className="drawer-copy">
                <strong>Gagal.</strong> {selectedRun.error}
              </p>
            ) : null}
            <div className="run-issues">
              <h3>Catatan pembaruan</h3>
              {selectedRun.issues.length ? (
                <ul>
                  {selectedRun.issues.map((issue, index) => (
                    <li key={`${issue.rule}-${index}`}>
                      <strong>{issueName(issue.rule)}</strong>
                      {issue.symbol ? ` · ${issue.symbol}` : ""}
                      {issue.date ? ` · ${issue.date}` : ""} — {issue.detail}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Tidak ada catatan khusus pada pembaruan ini.</p>
              )}
            </div>
            <p className="drawer-copy">
              Catatan membantu memastikan data yang tampil di aplikasi sudah diperiksa kewajarannya.
            </p>
          </div>
        ) : (
          <p>Memuat detail pembaruan…</p>
        )}
      </Drawer>
    </div>
  );
}
