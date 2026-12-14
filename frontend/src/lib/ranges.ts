export const RANGES = [
  { value: "1m", label: "1 bln", months: 1 },
  { value: "6m", label: "6 bln", months: 6 },
  { value: "1y", label: "1 th", months: 12 },
  { value: "3y", label: "3 th", months: 36 },
  { value: "5y", label: "5 th", months: 60 },
  { value: "max", label: "Maks", months: null },
] as const;

export type RangeValue = (typeof RANGES)[number]["value"];

export function rangeMonths(range: RangeValue): number | null {
  return RANGES.find((item) => item.value === range)?.months ?? null;
}

export function rangeLabel(range: RangeValue): string {
  return RANGES.find((item) => item.value === range)?.label ?? "Maks";
}
