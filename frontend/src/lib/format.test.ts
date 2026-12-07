import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDuration,
  formatInteger,
  formatPercent,
  formatRupiah,
  formatSignedPercent,
} from "./format";

describe("id-ID formatting", () => {
  it("formats rupiah without decimals", () => {
    expect(formatRupiah(1234567)).toBe("Rp 1.234.567");
  });

  it("formats percent with comma decimal", () => {
    expect(formatPercent(0.1234)).toBe("12,34%");
  });

  it("formats signed percent with a true minus sign", () => {
    expect(formatSignedPercent(0.0152)).toBe("+1,52%");
    expect(formatSignedPercent(-0.03)).toBe("−3,00%");
    expect(formatSignedPercent(0)).toBe("0,00%");
  });

  it("formats integers with dot grouping", () => {
    expect(formatInteger(101193)).toBe("101.193");
  });

  it("formats date as DD MMM YYYY", () => {
    expect(formatDate("2026-12-01")).toBe("01 Des 2026");
  });

  it("formats durations", () => {
    expect(formatDuration(42.4)).toBe("42 dtk");
    expect(formatDuration(75.3)).toBe("1 mnt 15 dtk");
  });
});
