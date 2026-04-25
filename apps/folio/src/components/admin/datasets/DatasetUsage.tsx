"use client";

export interface DatasetUsageProps {
  datasetId: string;
}

export function DatasetUsage({ datasetId: _ }: DatasetUsageProps) {
  return (
    <section className="card" style={{ padding: 16 }}>
      <div className="label" style={{ marginBottom: 8 }}>Usage</div>
      <p style={{ color: "var(--text-muted)", fontSize: 13 }}>
        No backtest groups reference this dataset yet. Usage tracking lands with the backtest-group consolidation.
      </p>
    </section>
  );
}
