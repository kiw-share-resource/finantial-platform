"use client";

export interface CoverageStats {
  total_days: number | null;
  present_days: number | null;
  fully_verified_days: number | null;
  gap_count: number | null;
  verified_at: string | null;
}

export interface DatasetCoverageCardProps {
  stats: CoverageStats;
  onVerify: () => void;
  pending?: boolean;
}

function bar(label: string, numerator: number | null, denominator: number | null, color: string) {
  const pct = denominator && numerator !== null ? Math.round((numerator / denominator) * 100) : 0;
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
        <span style={{ color: "var(--text-subtle)" }}>{label}</span>
        <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
          {numerator ?? "—"} / {denominator ?? "—"} ({pct}%)
        </span>
      </div>
      <div style={{ height: 6, background: "var(--section-bg)", borderRadius: 3, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export function DatasetCoverageCard({ stats, onVerify, pending = false }: DatasetCoverageCardProps) {
  const unverified = !stats.verified_at;
  return (
    <section className="card" style={{ padding: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div className="label">Coverage</div>
        <button
          onClick={onVerify}
          disabled={pending}
          className="pill"
          style={{
            background: pending ? "var(--section-bg)" : "var(--text)",
            color: pending ? "var(--text-muted)" : "var(--bg)",
            border: "1px solid var(--border)",
            cursor: pending ? "default" : "pointer",
          }}
        >
          {pending ? "Verifying…" : stats.verified_at ? "Re-verify" : "Verify"}
        </button>
      </div>

      {unverified ? (
        <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Not yet verified. Click Verify to scan MinIO.</p>
      ) : (
        <>
          {bar("Present days (any parquet)", stats.present_days, stats.total_days, "var(--positive)")}
          {bar("Fully verified (bulk parquet)", stats.fully_verified_days, stats.total_days, "var(--positive)")}
          <div style={{ fontSize: 12, color: (stats.gap_count ?? 0) > 0 ? "var(--negative)" : "var(--text-subtle)" }}>
            Gaps: <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>{stats.gap_count ?? 0}</span> day{(stats.gap_count ?? 0) === 1 ? "" : "s"}
          </div>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 10 }}>
            Verified: {new Date(stats.verified_at!).toLocaleString()}
          </div>
        </>
      )}
    </section>
  );
}
