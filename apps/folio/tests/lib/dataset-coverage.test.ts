import { describe, it, expect, vi } from "vitest";
import { enumerateDays, verifyDatasetCoverage } from "@/lib/dataset-coverage";

describe("enumerateDays", () => {
  it("returns one entry for a same-day range", () => {
    const days = enumerateDays(new Date("2026-04-25T00:00:00Z"), new Date("2026-04-25T23:59:59Z"));
    expect(days).toHaveLength(1);
    expect(days[0].toISOString().slice(0, 10)).toBe("2026-04-25");
  });

  it("spans a month boundary inclusively", () => {
    const days = enumerateDays(new Date("2026-03-30T00:00:00Z"), new Date("2026-04-02T00:00:00Z"));
    expect(days.map((d) => d.toISOString().slice(0, 10))).toEqual([
      "2026-03-30", "2026-03-31", "2026-04-01", "2026-04-02",
    ]);
  });

  it("spans a year boundary inclusively", () => {
    const days = enumerateDays(new Date("2025-12-30T00:00:00Z"), new Date("2026-01-02T00:00:00Z"));
    expect(days.map((d) => d.toISOString().slice(0, 10))).toEqual([
      "2025-12-30", "2025-12-31", "2026-01-01", "2026-01-02",
    ]);
  });

  it("includes a leap day", () => {
    const days = enumerateDays(new Date("2028-02-28T00:00:00Z"), new Date("2028-03-01T00:00:00Z"));
    expect(days.map((d) => d.toISOString().slice(0, 10))).toEqual([
      "2028-02-28", "2028-02-29", "2028-03-01",
    ]);
  });

  it("uses UTC regardless of local time in the input", () => {
    const days = enumerateDays(new Date("2026-04-25T00:00:00Z"), new Date("2026-04-25T23:59:59Z"));
    expect(days).toHaveLength(1);
  });

  it("returns empty if end < start", () => {
    const days = enumerateDays(new Date("2026-04-26T00:00:00Z"), new Date("2026-04-25T00:00:00Z"));
    expect(days).toEqual([]);
  });

  it("produces 365 entries for a full year", () => {
    const days = enumerateDays(new Date("2025-01-01T00:00:00Z"), new Date("2025-12-31T00:00:00Z"));
    expect(days).toHaveLength(365);
  });

  it("produces 366 entries for 2024 (leap)", () => {
    const days = enumerateDays(new Date("2024-01-01T00:00:00Z"), new Date("2024-12-31T00:00:00Z"));
    expect(days).toHaveLength(366);
  });
});

describe("verifyDatasetCoverage", () => {
  it("counts presentDays and fullyVerifiedDays", async () => {
    const mockSend = vi.fn(async (cmd: { input: { Prefix?: string } }) => {
      const prefix = cmd.input.Prefix ?? "";
      if (prefix.includes("/2026/06/01/")) return { Contents: [{ Key: `${prefix}00_binance_vision.parquet` }] };
      if (prefix.includes("/2026/06/02/")) return { Contents: [{ Key: `${prefix}trades_1717200000.parquet` }] };
      return { Contents: [] };
    });
    const s3 = { send: mockSend } as unknown as Parameters<typeof verifyDatasetCoverage>[3];
    const r = await verifyDatasetCoverage(
      "BTCUSDT",
      new Date("2026-06-01T00:00:00Z"),
      new Date("2026-06-03T00:00:00Z"),
      s3,
      "folio-trades",
    );
    expect(r.totalDays).toBe(3);
    expect(r.presentDays).toBe(2);
    expect(r.fullyVerifiedDays).toBe(1);
    expect(r.gapCount).toBe(1);
    expect(r.missingDates).toEqual(["2026-06-03"]);
  });
});
