import { useState } from "react";
import { getPipelineRun, getPipelineRuns, getPipelineStatus } from "../api/client";
import RunsBarChart from "../charts/RunsBarChart";
import { useApi } from "../hooks/useApi";
import { formatDate, formatDateTime, formatDuration, formatInteger } from "../lib/format";

const REFRESH_MS = 15_000;

const COLLECTION_NOTE: Record<string, string> = {
  prices_daily: "time-series",
  benchmarks_daily: "time-series",
  fx_daily: "time-series",
};

const STATUS: Record<string, { label: string; icon: string; color: string }> = {
  success: { label: "Sukses", icon: "✓", color: "var(--status-good)" },
  failed: { label: "Gagal", icon: "✕", color: "var(--status-critical)" },
  running: { label: "Berjalan", icon: "●", color: "var(--status-warning)" },
};

function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, icon: "•", color: "var(--text-muted)" };
  return (
    <span className="badge">
      <span aria-hidden="true" style={{ color: s.color, fontWeight: 700 }}>
        {s.icon}
      </span>
      {s.label}
    </span>
  );
}

export default function PipelinePage() {
  const [selected, setSelected] = useState<string | null>(null);
  const status = useApi(getPipelineStatus, [], REFRESH_MS);
  const runs = useApi(() => getPipelineRuns(30), [], REFRESH_MS);
  const detail = useApi(
    () => (selected ? getPipelineRun(selected) : Promise.resolve(null)),
    [selected],
  );

  const st = status.data;
  const lag = st?.kafka.lag;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Pipeline monitor</h1>
        <span className="muted">Diperbarui otomatis tiap 15 detik</span>
      </div>
      {(status.error || runs.error) && (
        <div className="error">Gagal memuat data: {status.error ?? runs.error}</div>
      )}

      <div className="grid">
        <div className="card span-4">
          <h2>Dokumen per koleksi</h2>
          <table>
            <tbody>
              {st &&
                Object.entries(st.collections).map(([name, n]) => (
                  <tr key={name}>
                    <td>
                      <code>{name}</code>{" "}
                      {COLLECTION_NOTE[name] && (
                        <span className="muted">{COLLECTION_NOTE[name]}</span>
                      )}
                    </td>
                    <td className="num">{formatInteger(n)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        <div className="card span-4">
          <h2>Kesegaran data</h2>
          <table>
            <thead>
              <tr>
                <th>Kelas aset</th>
                <th className="num">Simbol</th>
                <th className="num">Data terakhir</th>
              </tr>
            </thead>
            <tbody>
              {st?.freshness.map((f) => (
                <tr key={`${f.collection}-${f.asset_class}`}>
                  <td>{f.asset_class}</td>
                  <td className="num">{f.symbols}</td>
                  <td className="num">{formatDate(f.last_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card span-4">
          <h2>Kafka</h2>
          <div className="stat-label">Lag consumer</div>
          <div className="stat-value">{lag != null ? formatInteger(lag) : "–"}</div>
          {st?.kafka.error ? (
            <span className="badge">
              <span aria-hidden="true" style={{ color: "var(--status-critical)", fontWeight: 700 }}>
                ✕
              </span>
              Tidak terhubung
            </span>
          ) : (
            lag != null && (
              <span className="badge">
                <span
                  aria-hidden="true"
                  style={{
                    color: lag === 0 ? "var(--status-good)" : "var(--status-warning)",
                    fontWeight: 700,
                  }}
                >
                  {lag === 0 ? "✓" : "●"}
                </span>
                {lag === 0 ? "Semua event sudah dimuat" : "Consumer sedang memuat"}
              </span>
            )
          )}
          <p className="muted" style={{ fontSize: 12 }}>
            Topic <code>{st?.kafka.topic}</code>, group <code>{st?.kafka.group}</code>
            {st &&
              Object.keys(st.kafka.partitions).length > 0 &&
              ` · lag per partisi: ${Object.values(st.kafka.partitions).join(", ")}`}
          </p>
        </div>

        <div className="card span-12">
          <h2>Event yang dimuat per run</h2>
          <p className="muted" style={{ margin: "-6px 0 8px", fontSize: 13 }}>
            Klik batang atau baris tabel untuk melihat detail run.
          </p>
          {runs.data && runs.data.length > 0 ? (
            <RunsBarChart runs={runs.data} selected={selected} onSelect={setSelected} />
          ) : (
            <div className="hint">Belum ada run.</div>
          )}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mulai</th>
                  <th>DAG</th>
                  <th>Status</th>
                  <th>Sumber</th>
                  <th>Jendela data</th>
                  <th className="num">Event</th>
                  <th className="num">Temuan</th>
                  <th className="num">Durasi</th>
                </tr>
              </thead>
              <tbody>
                {runs.data?.map((r) => (
                  <tr
                    key={r.run_id}
                    className={`clickable${selected === r.run_id ? " selected" : ""}`}
                    onClick={() => setSelected(r.run_id)}
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && setSelected(r.run_id)}
                  >
                    <td>{r.started_at ? formatDateTime(r.started_at) : "–"}</td>
                    <td>
                      <code>{r.dag_id}</code>
                    </td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="secondary">{r.sources.join(", ") || "–"}</td>
                    <td className="secondary">
                      {r.window
                        ? `${formatDate(r.window.start)} – ${formatDate(r.window.end)}`
                        : "–"}
                    </td>
                    <td className="num">{formatInteger(r.rows?.events ?? 0)}</td>
                    <td className="num">{formatInteger(r.issue_count)}</td>
                    <td className="num">
                      {r.duration_s != null ? formatDuration(r.duration_s) : "–"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {selected && detail.data && (
          <div className="card span-12">
            <div className="page-head" style={{ marginBottom: 8 }}>
              <h2 style={{ margin: 0 }}>
                Detail run <code style={{ fontWeight: 400 }}>{detail.data.run_id}</code>
              </h2>
              <button type="button" className="link-button" onClick={() => setSelected(null)}>
                Tutup
              </button>
            </div>
            <p className="secondary" style={{ marginTop: 0 }}>
              Baris mentah {formatInteger(detail.data.rows?.raw_rows ?? 0)} → bersih{" "}
              {formatInteger(detail.data.rows?.clean_rows ?? 0)} → event{" "}
              {formatInteger(detail.data.rows?.events ?? 0)}
              {detail.data.market_summary_date &&
                ` · ringkasan pasar ${formatDate(detail.data.market_summary_date)}`}
            </p>
            {detail.data.error && <div className="error">{detail.data.error}</div>}
            <h2>Temuan validasi ({formatInteger(detail.data.issue_count)})</h2>
            {detail.data.issues.length === 0 ? (
              <div className="hint">Tidak ada temuan.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Aturan</th>
                      <th>Simbol</th>
                      <th>Tanggal</th>
                      <th>Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.data.issues.map((i, idx) => (
                      <tr key={idx}>
                        <td>
                          <code>{i.rule}</code>
                        </td>
                        <td>{i.symbol ?? "–"}</td>
                        <td>{i.date ? formatDate(i.date) : "–"}</td>
                        <td className="secondary">{i.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
