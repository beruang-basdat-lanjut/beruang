// Backtest parameters <-> URL query string, so a simulation can be shared by link (Q9).
//
// ?start=2015-01-01&end=&initial=100000000&rebal=annual&contrib=1000000&cfreq=monthly&rf=5
//  &p=Saham%20%2B%20Emas~BBCA.JK:60,GOLD:40&p=Kripto~BTC:100

export type Rebalance = "none" | "monthly" | "quarterly" | "annual";
export type Frequency = "monthly" | "quarterly" | "annual";

export interface HoldingForm {
  symbol: string;
  weight: number;
}

export interface PortfolioForm {
  name: string;
  holdings: HoldingForm[];
}

export interface BacktestForm {
  start: string;
  end: string; // "" = latest data
  initial: number;
  rebalance: Rebalance;
  contribution: number; // 0 = none
  contributionFreq: Frequency;
  riskFreePct: number;
  portfolios: PortfolioForm[];
}

export const DEFAULT_FORM: BacktestForm = {
  start: "2015-01-01",
  end: "",
  initial: 100_000_000,
  rebalance: "annual",
  contribution: 0,
  contributionFreq: "monthly",
  riskFreePct: 5,
  portfolios: [{ name: "Portofolio 1", holdings: [{ symbol: "", weight: 100 }] }],
};

const REBALANCE: Rebalance[] = ["none", "monthly", "quarterly", "annual"];
const FREQ: Frequency[] = ["monthly", "quarterly", "annual"];
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const num = (v: string | null, fallback: number) => {
  const n = Number(v);
  return v !== null && v !== "" && Number.isFinite(n) ? n : fallback;
};

export function encodeForm(f: BacktestForm): string {
  const p = new URLSearchParams();
  p.set("start", f.start);
  if (f.end) p.set("end", f.end);
  p.set("initial", String(f.initial));
  p.set("rebal", f.rebalance);
  if (f.contribution > 0) {
    p.set("contrib", String(f.contribution));
    p.set("cfreq", f.contributionFreq);
  }
  p.set("rf", String(f.riskFreePct));
  for (const pf of f.portfolios) {
    const holdings = pf.holdings
      .filter((h) => h.symbol)
      .map((h) => `${h.symbol}:${h.weight}`)
      .join(",");
    p.append("p", `${pf.name.replace(/~/g, "-")}~${holdings}`);
  }
  return p.toString();
}

/** Parse a query string; returns null when it holds no portfolio (show the empty form). */
export function decodeForm(search: string): BacktestForm | null {
  const p = new URLSearchParams(search);
  const portfolios: PortfolioForm[] = p
    .getAll("p")
    .slice(0, 3)
    .map((raw, i) => {
      const [name, list = ""] = raw.split("~");
      const holdings = list
        .split(",")
        .filter(Boolean)
        .slice(0, 15)
        .map((item) => {
          const [symbol, w] = item.split(":");
          return { symbol: symbol ?? "", weight: num(w ?? null, 0) };
        });
      return { name: name || `Portofolio ${i + 1}`, holdings };
    })
    .filter((pf) => pf.holdings.length > 0);
  if (portfolios.length === 0) return null;

  const start = p.get("start") ?? "";
  const end = p.get("end") ?? "";
  const rebal = p.get("rebal") as Rebalance;
  const cfreq = p.get("cfreq") as Frequency;
  return {
    start: ISO.test(start) ? start : DEFAULT_FORM.start,
    end: ISO.test(end) ? end : "",
    initial: num(p.get("initial"), DEFAULT_FORM.initial),
    rebalance: REBALANCE.includes(rebal) ? rebal : DEFAULT_FORM.rebalance,
    contribution: Math.max(0, num(p.get("contrib"), 0)),
    contributionFreq: FREQ.includes(cfreq) ? cfreq : "monthly",
    riskFreePct: num(p.get("rf"), DEFAULT_FORM.riskFreePct),
    portfolios,
  };
}

/** Request body for POST /api/backtest. */
export function toRequest(f: BacktestForm) {
  return {
    start: f.start,
    end: f.end || null,
    initial: f.initial,
    rebalance: f.rebalance,
    contribution:
      f.contribution > 0 ? { amount: f.contribution, frequency: f.contributionFreq } : null,
    risk_free: f.riskFreePct / 100,
    portfolios: f.portfolios.map((pf) => ({
      name: pf.name,
      holdings: pf.holdings.filter((h) => h.symbol).map((h) => ({ ...h })),
    })),
  };
}

export const totalWeight = (pf: PortfolioForm) =>
  pf.holdings.reduce((s, h) => s + (Number.isFinite(h.weight) ? h.weight : 0), 0);

/** Client-side checks mirroring the backend, shown before submitting. */
export function formErrors(f: BacktestForm): string[] {
  const errors: string[] = [];
  if (!(f.initial > 0)) errors.push("Modal awal harus lebih dari 0.");
  if (f.end && f.end <= f.start) errors.push("Tanggal akhir harus setelah tanggal mulai.");
  const names = new Set<string>();
  for (const pf of f.portfolios) {
    if (!pf.name.trim()) errors.push("Setiap portofolio perlu nama.");
    if (names.has(pf.name)) errors.push(`Nama portofolio "${pf.name}" dipakai lebih dari sekali.`);
    names.add(pf.name);
    const picked = pf.holdings.filter((h) => h.symbol);
    if (picked.length === 0) errors.push(`${pf.name}: pilih minimal satu aset.`);
    if (new Set(picked.map((h) => h.symbol)).size !== picked.length)
      errors.push(`${pf.name}: ada aset yang dipilih dua kali.`);
    const total = picked.reduce((s, h) => s + h.weight, 0);
    if (Math.abs(total - 100) > 0.01)
      errors.push(`${pf.name}: total bobot ${total.toLocaleString("id-ID")}%, harus 100%.`);
  }
  return errors;
}
