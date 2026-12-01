// UI formatting with id-ID locale (AGENTS.md section 10).

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });
const usd = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

const percent = new Intl.NumberFormat("id-ID", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const date = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

const dateTime = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const spaces = (s: string) => s.replace(/\s/g, " ");

/** 1234567 -> "Rp 1.234.567" (normal space, not NBSP). */
export const formatRupiah = (value: number): string => spaces(rupiah.format(value));

/** 61176.6 -> "US$ 61.176,60" */
export const formatUsd = (value: number): string => spaces(usd.format(value));

/** 1234.567 -> "1.234,57" */
export const formatNumber = (value: number): string => number.format(value);

/** 101193 -> "101.193" */
export const formatInteger = (value: number): string => integer.format(value);

/** 129298200 -> "129,3 jt" */
export const formatCompact = (value: number): string => spaces(compact.format(value));

/** 0.1234 -> "12,34%" */
export const formatPercent = (ratio: number): string => percent.format(ratio);

/** 0.0152 -> "+1,52%", -0.03 -> "−3,00%" (true minus sign) */
export const formatSignedPercent = (ratio: number): string =>
  (ratio > 0 ? "+" : ratio < 0 ? "−" : "") + percent.format(Math.abs(ratio));

/** "2026-12-01" -> "01 Des 2026" */
export const formatDate = (iso: string): string => date.format(new Date(`${iso}T00:00:00+07:00`));

/** ISO datetime -> "01 Des 2026, 19.47" (WIB) */
export const formatDateTime = (iso: string): string => dateTime.format(new Date(iso));

/** 75.3 -> "1 mnt 15 dtk" */
export const formatDuration = (seconds: number): string => {
  const s = Math.round(seconds);
  if (s < 60) return `${s} dtk`;
  return `${Math.floor(s / 60)} mnt ${s % 60} dtk`;
};
