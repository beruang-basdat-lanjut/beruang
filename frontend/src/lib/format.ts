// UI formatting with id-ID locale (AGENTS.md section 10).

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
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

/** 1234567 -> "Rp 1.234.567" (normal space, not NBSP). */
export const formatRupiah = (value: number): string => rupiah.format(value).replace(/\s/g, " ");

/** 0.1234 -> "12,34%" */
export const formatPercent = (ratio: number): string => percent.format(ratio);

/** "2026-12-01" -> "01 Des 2026" */
export const formatDate = (iso: string): string => date.format(new Date(`${iso}T00:00:00+07:00`));
