import type { Instrument } from "../../api/client";
import {
  type BacktestForm,
  type Frequency,
  type PortfolioForm,
  type Rebalance,
  totalWeight,
} from "../../lib/backtestUrl";
import { formatDate } from "../../lib/format";

const CLASS_LABEL: Record<string, string> = {
  stock: "Saham",
  crypto: "Kripto",
  commodity: "Komoditas",
};

const REBALANCE_LABEL: Record<Rebalance, string> = {
  none: "Tidak ada",
  monthly: "Bulanan",
  quarterly: "Kuartalan",
  annual: "Tahunan",
};

const FREQ_LABEL: Record<Frequency, string> = {
  monthly: "per bulan",
  quarterly: "per kuartal",
  annual: "per tahun",
};

export interface BacktestFormViewProps {
  form: BacktestForm;
  instruments: Instrument[];
  colors: string[];
  errors: string[];
  running: boolean;
  onChange: (f: BacktestForm) => void;
  onSubmit: () => void;
}

export default function BacktestFormView({
  form,
  instruments,
  colors,
  errors,
  running,
  onChange,
  onSubmit,
}: BacktestFormViewProps) {
  const set = <K extends keyof BacktestForm>(k: K, v: BacktestForm[K]) =>
    onChange({ ...form, [k]: v });
  const setPortfolio = (i: number, p: PortfolioForm) =>
    set(
      "portfolios",
      form.portfolios.map((x, j) => (j === i ? p : x)),
    );
  const grouped = Object.entries(
    instruments.reduce<Record<string, Instrument[]>>((acc, ins) => {
      (acc[ins.asset_class] ??= []).push(ins);
      return acc;
    }, {}),
  );

  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="form-row" style={{ marginBottom: 16 }}>
        <label className="field">
          Modal awal (Rp)
          <input
            type="number"
            min={1}
            step={1000}
            value={form.initial}
            onChange={(e) => set("initial", Number(e.target.value))}
            style={{ width: 160 }}
          />
        </label>
        <label className="field">
          Tanggal mulai
          <input type="date" value={form.start} onChange={(e) => set("start", e.target.value)} />
        </label>
        <label className="field">
          Tanggal akhir
          <input type="date" value={form.end} onChange={(e) => set("end", e.target.value)} />
        </label>
        <label className="field">
          Rebalancing
          <select
            value={form.rebalance}
            onChange={(e) => set("rebalance", e.target.value as Rebalance)}
          >
            {Object.entries(REBALANCE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Kontribusi berkala (Rp)
          <input
            type="number"
            min={0}
            step={1000}
            value={form.contribution}
            onChange={(e) => set("contribution", Number(e.target.value))}
            style={{ width: 140 }}
          />
        </label>
        <label className="field">
          Frekuensi
          <select
            value={form.contributionFreq}
            disabled={form.contribution <= 0}
            onChange={(e) => set("contributionFreq", e.target.value as Frequency)}
          >
            {Object.entries(FREQ_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Risk-free (%/tahun)
          <input
            type="number"
            min={0}
            max={50}
            step={0.25}
            value={form.riskFreePct}
            onChange={(e) => set("riskFreePct", Number(e.target.value))}
            style={{ width: 90 }}
          />
        </label>
      </div>

      <div className="grid">
        {form.portfolios.map((pf, i) => {
          const total = totalWeight(pf);
          const ok = Math.abs(total - 100) <= 0.01;
          return (
            <div key={i} className="span-4" style={{ minWidth: 0 }}>
              <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
                <span className="swatch box" style={{ background: colors[i] }} />
                <input
                  className="portfolio-name"
                  aria-label={`Nama portofolio ${i + 1}`}
                  value={pf.name}
                  maxLength={40}
                  onChange={(e) => setPortfolio(i, { ...pf, name: e.target.value })}
                  style={{ flex: 1 }}
                />
                {form.portfolios.length > 1 && (
                  <button
                    type="button"
                    className="icon-button"
                    title="Hapus portofolio"
                    aria-label={`Hapus ${pf.name}`}
                    onClick={() =>
                      set(
                        "portfolios",
                        form.portfolios.filter((_, j) => j !== i),
                      )
                    }
                  >
                    ×
                  </button>
                )}
              </div>
              {pf.holdings.map((h, k) => (
                <div className="holding" key={k}>
                  <select
                    aria-label="Aset"
                    value={h.symbol}
                    onChange={(e) =>
                      setPortfolio(i, {
                        ...pf,
                        holdings: pf.holdings.map((x, j) =>
                          j === k ? { ...x, symbol: e.target.value } : x,
                        ),
                      })
                    }
                  >
                    <option value="">Pilih aset…</option>
                    {grouped.map(([cls, list]) => (
                      <optgroup key={cls} label={CLASS_LABEL[cls] ?? cls}>
                        {list.map((ins) => (
                          <option key={ins.symbol} value={ins.symbol}>
                            {ins.symbol.replace(".JK", "")} · {ins.name}
                            {ins.first_date ? ` (sejak ${formatDate(ins.first_date)})` : ""}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <input
                    type="number"
                    aria-label="Bobot (%)"
                    min={0}
                    max={100}
                    step={0.5}
                    value={h.weight}
                    onChange={(e) =>
                      setPortfolio(i, {
                        ...pf,
                        holdings: pf.holdings.map((x, j) =>
                          j === k ? { ...x, weight: Number(e.target.value) } : x,
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Hapus aset"
                    disabled={pf.holdings.length === 1}
                    onClick={() =>
                      setPortfolio(i, { ...pf, holdings: pf.holdings.filter((_, j) => j !== k) })
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <button
                  type="button"
                  className="link-button"
                  disabled={pf.holdings.length >= 15}
                  onClick={() =>
                    setPortfolio(i, {
                      ...pf,
                      holdings: [...pf.holdings, { symbol: "", weight: Math.max(0, 100 - total) }],
                    })
                  }
                >
                  + Tambah aset
                </button>
                <span className={ok ? "secondary" : "delta-down"}>
                  {ok ? "✓" : "!"} Total {total.toLocaleString("id-ID")}%
                </span>
              </div>
            </div>
          );
        })}
        {form.portfolios.length < 3 && (
          <div className="span-4" style={{ display: "flex", alignItems: "flex-start" }}>
            <button
              type="button"
              className="button"
              onClick={() =>
                set("portfolios", [
                  ...form.portfolios,
                  {
                    name: `Portofolio ${form.portfolios.length + 1}`,
                    holdings: [{ symbol: "", weight: 100 }],
                  },
                ])
              }
            >
              + Bandingkan portofolio lain
            </button>
          </div>
        )}
      </div>

      {errors.length > 0 && (
        <ul className="delta-down" style={{ fontSize: 13, margin: "12px 0 0", paddingLeft: 18 }}>
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <div style={{ marginTop: 16, display: "flex", gap: 8 }}>
        <button type="submit" className="button primary" disabled={running || errors.length > 0}>
          {running ? "Menghitung…" : "Jalankan simulasi"}
        </button>
      </div>
    </form>
  );
}
