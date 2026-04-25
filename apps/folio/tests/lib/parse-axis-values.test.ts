import { describe, it, expect } from "vitest";
import { parseAxisValues } from "@/lib/parse-axis-values";

describe("parseAxisValues — literal lists", () => {
  it("parses comma-separated", () => {
    expect(parseAxisValues("5, 10, 15")).toEqual({ values: [5, 10, 15] });
  });
  it("parses whitespace-separated", () => {
    expect(parseAxisValues("5 10 15")).toEqual({ values: [5, 10, 15] });
  });
  it("tolerates extra spaces and mixed separators", () => {
    expect(parseAxisValues("  5,10 , 15 ")).toEqual({ values: [5, 10, 15] });
  });
  it("dedupes and sorts ascending", () => {
    expect(parseAxisValues("10, 5, 10")).toEqual({ values: [5, 10] });
  });
});

describe("parseAxisValues — labeled shorthand", () => {
  it("parses 'start step N count M'", () => {
    expect(parseAxisValues("5 step 5 count 3")).toEqual({ values: [5, 10, 15] });
  });
  it("treats trailing number as count when 'count' keyword absent", () => {
    expect(parseAxisValues("5 step 5 3")).toEqual({ values: [5, 10, 15] });
  });
  it("rejects step=0 on linear", () => {
    expect(parseAxisValues("5 step 0 count 3").error).toBeDefined();
  });
});

describe("parseAxisValues — range syntax", () => {
  it("parses 'start..end step N'", () => {
    expect(parseAxisValues("5..15 step 5")).toEqual({ values: [5, 10, 15] });
  });
  it("implicit step 1 expands the integer range", () => {
    expect(parseAxisValues("5..8")).toEqual({ values: [5, 6, 7, 8] });
  });
});

describe("parseAxisValues — geometric", () => {
  it("parses 'start x factor count N'", () => {
    expect(parseAxisValues("5 x 3 count 5")).toEqual({ values: [5, 15, 45, 135, 405] });
  });
  it("rejects factor=1 (no progression)", () => {
    expect(parseAxisValues("5 x 1 count 5").error).toBeDefined();
  });
});

describe("parseAxisValues — caps and errors", () => {
  it("caps a literal list at 8", () => {
    const r = parseAxisValues("1, 2, 3, 4, 5, 6, 7, 8, 9, 10");
    expect(r.values).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(r.truncated).toBe(true);
  });
  it("caps a range at 8 and reports", () => {
    const r = parseAxisValues("1..100");
    expect(r.values).toHaveLength(8);
    expect(r.truncated).toBe(true);
  });
  it("rejects all-non-numeric input", () => {
    expect(parseAxisValues("abc").error).toBeDefined();
  });
  it("rejects empty input", () => {
    expect(parseAxisValues("   ").error).toBeDefined();
  });
});
