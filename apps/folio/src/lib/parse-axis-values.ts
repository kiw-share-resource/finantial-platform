export interface ParseResult {
  values?: number[];
  truncated?: boolean;
  error?: string;
}

const MAX_VALUES = 8;

function ok(values: number[], truncated = false): ParseResult {
  if (values.length === 0) return { error: "no values parsed" };
  const unique = Array.from(new Set(values)).sort((a, b) => a - b);
  if (unique.length > MAX_VALUES) {
    return { values: unique.slice(0, MAX_VALUES), truncated: true };
  }
  // Fix: omit truncated key when false so toEqual({ values }) passes
  return truncated ? { values: unique, truncated: true } : { values: unique };
}

export function parseAxisValues(raw: string): ParseResult {
  const s = raw.trim();
  if (!s) return { error: "empty input" };

  // Range syntax: "start..end [step N]"
  const rangeMatch = s.match(/^(-?\d+(?:\.\d+)?)\s*\.\.\s*(-?\d+(?:\.\d+)?)(?:\s+step\s+(-?\d+(?:\.\d+)?))?$/i);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    const step = rangeMatch[3] !== undefined ? Number(rangeMatch[3]) : 1;
    if (step === 0) return { error: "step cannot be 0" };
    if ((end - start) * step < 0) return { error: "step direction does not reach end" };
    const out: number[] = [];
    if (step > 0) {
      for (let v = start; v <= end + 1e-9 && out.length < MAX_VALUES + 1; v += step) out.push(v);
    } else {
      for (let v = start; v >= end - 1e-9 && out.length < MAX_VALUES + 1; v += step) out.push(v);
    }
    return ok(out, out.length > MAX_VALUES);
  }

  // Geometric: "start x factor count N"
  const geomMatch = s.match(/^(-?\d+(?:\.\d+)?)\s+(?:x|×)\s+(-?\d+(?:\.\d+)?)\s+count\s+(\d+)$/i);
  if (geomMatch) {
    const start = Number(geomMatch[1]);
    const factor = Number(geomMatch[2]);
    const count = Number(geomMatch[3]);
    if (factor === 1) return { error: "geometric factor cannot be 1" };
    if (count < 1) return { error: "count must be ≥ 1" };
    const out: number[] = [];
    let v = start;
    for (let i = 0; i < Math.min(count, MAX_VALUES); i++) {
      out.push(v);
      v *= factor;
    }
    return ok(out, count > MAX_VALUES);
  }

  // Linear shorthand: "start step N count M" or "start step N M"
  const linearMatch = s.match(/^(-?\d+(?:\.\d+)?)\s+step\s+(-?\d+(?:\.\d+)?)(?:\s+count)?\s+(\d+)$/i);
  if (linearMatch) {
    const start = Number(linearMatch[1]);
    const step = Number(linearMatch[2]);
    const count = Number(linearMatch[3]);
    if (step === 0) return { error: "step cannot be 0" };
    if (count < 1) return { error: "count must be ≥ 1" };
    const out: number[] = [];
    for (let i = 0; i < Math.min(count, MAX_VALUES); i++) out.push(start + step * i);
    return ok(out, count > MAX_VALUES);
  }

  // Literal: comma- and/or whitespace-separated numbers
  const tokens = s.split(/[\s,]+/).filter(Boolean);
  if (tokens.length === 0) return { error: "no values parsed" };
  const nums: number[] = [];
  for (const t of tokens) {
    const n = Number(t);
    if (!Number.isFinite(n)) return { error: `non-numeric token: ${t}` };
    nums.push(n);
  }
  const unique = Array.from(new Set(nums)).sort((a, b) => a - b);
  if (unique.length > MAX_VALUES) {
    return { values: unique.slice(0, MAX_VALUES), truncated: true };
  }
  return { values: unique };
}
