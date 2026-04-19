"use client";

export interface FeatureSnapshotPayload {
  current: {
    delta_trade: string;
    cvd: string;
    delta_bar: string;
    poc_bar: string | null;
    value_area_bar: [string, string] | null;
    stacked_imb_len_bar: number;
    cvd_slope_n: string;
    divergence: "bullish" | "bearish" | "none";
  };
}

export interface FeatureSnapshotCardProps {
  kind: "entry" | "exit";
  timestamp: string;
  snapshot: FeatureSnapshotPayload | null;
  side: "long" | "short";
}

function formatTimestamp(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
}

function exitReason(
  side: "long" | "short",
  divergence: "bullish" | "bearish" | "none",
): string {
  const opposite = side === "long" ? "bearish" : "bullish";
  return divergence === opposite ? "opposite divergence" : "time stop";
}

export function FeatureSnapshotCard({
  kind,
  timestamp,
  snapshot,
  side,
}: FeatureSnapshotCardProps) {
  const eyebrow = kind === "entry" ? "ENTRY SNAPSHOT" : "EXIT SNAPSHOT";
  const reason = snapshot
    ? kind === "entry"
      ? snapshot.current.divergence
      : exitReason(side, snapshot.current.divergence)
    : "—";
  const reasonColor =
    kind === "entry"
      ? snapshot?.current.divergence === "bullish"
        ? "var(--positive)"
        : snapshot?.current.divergence === "bearish"
          ? "var(--negative)"
          : "var(--text-muted)"
      : reason === "opposite divergence"
        ? "var(--negative)"
        : "var(--text-muted)";

  return (
    <article
      style={{
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 4,
        padding: "12px 14px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          marginBottom: 8,
        }}
      >
        <span
          style={{
            fontSize: 10,
            textTransform: "uppercase",
            letterSpacing: "0.12em",
            color: "var(--text-muted)",
            fontWeight: 500,
          }}
        >
          {eyebrow} · {formatTimestamp(timestamp)}
        </span>
        <span
          style={{
            fontSize: 11,
            color: reasonColor,
            fontWeight: 500,
          }}
        >
          {reason}
        </span>
      </div>

      {snapshot ? (
        <dl
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "4px 14px",
            margin: 0,
            fontSize: 11,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontVariantNumeric: "tabular-nums",
            color: "var(--text-subtle)",
          }}
        >
          <Row label="cvd" value={snapshot.current.cvd} />
          <Row label="Δ bar" value={snapshot.current.delta_bar} />
          <Row
            label="poc"
            value={snapshot.current.poc_bar ?? "—"}
          />
          <Row
            label="VA"
            value={
              snapshot.current.value_area_bar
                ? `${snapshot.current.value_area_bar[0]} – ${snapshot.current.value_area_bar[1]}`
                : "—"
            }
          />
          <Row
            label="stacked"
            value={String(snapshot.current.stacked_imb_len_bar)}
          />
          <Row label="slope" value={snapshot.current.cvd_slope_n} />
          <Row label="Δ trade" value={snapshot.current.delta_trade} />
          <Row label="divergence" value={snapshot.current.divergence} />
        </dl>
      ) : (
        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
          — No trace recorded for this trade (older run).
        </div>
      )}
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
      <dt style={{ color: "var(--text-muted)" }}>{label}</dt>
      <dd style={{ margin: 0, color: "var(--text)" }}>{value}</dd>
    </div>
  );
}
