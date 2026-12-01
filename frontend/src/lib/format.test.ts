import { describe, expect, it } from "vitest";
import { formatDate, formatPercent, formatRupiah } from "./format";

describe("id-ID formatting", () => {
  it("formats rupiah without decimals", () => {
    expect(formatRupiah(1234567)).toBe("Rp 1.234.567");
  });

  it("formats percent with comma decimal", () => {
    expect(formatPercent(0.1234)).toBe("12,34%");
  });

  it("formats date as DD MMM YYYY", () => {
    expect(formatDate("2026-12-01")).toBe("01 Des 2026");
  });
});
