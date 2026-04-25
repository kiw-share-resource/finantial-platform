"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DatasetList, type DatasetListItem } from "@/components/admin/datasets/DatasetList";

export default function DatasetsIndexPage() {
  const [datasets, setDatasets] = useState<DatasetListItem[] | null>(null);

  useEffect(() => {
    fetch("/api/datasets")
      .then((r) => r.ok ? r.json() : [])
      .then(setDatasets)
      .catch(() => setDatasets([]));
  }, []);

  return (
    <section style={{ color: "var(--text)" }}>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div className="label">Admin · Datasets</div>
          <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>Datasets</h1>
          <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>
            Verified slices of ingested market data.
          </p>
        </div>
        <Link href="/admin/datasets/new" className="pill" style={{ background: "var(--text)", color: "var(--bg)", textDecoration: "none" }}>
          + New dataset
        </Link>
      </header>

      {datasets === null ? (
        <div style={{ color: "var(--text-muted)" }}>Loading…</div>
      ) : (
        <DatasetList datasets={datasets} />
      )}
    </section>
  );
}
