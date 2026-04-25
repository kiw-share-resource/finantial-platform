"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DatasetCoverageCard } from "@/components/admin/datasets/DatasetCoverageCard";
import { DatasetMissingDaysList } from "@/components/admin/datasets/DatasetMissingDaysList";
import { DatasetUsage } from "@/components/admin/datasets/DatasetUsage";

interface DatasetDetail {
  id: string;
  label: string;
  description: string | null;
  symbol: string;
  start: string;
  end: string;
  verified_at: string | null;
  total_days: number | null;
  present_days: number | null;
  fully_verified_days: number | null;
  gap_count: number | null;
  created_at: string;
  updated_at: string;
  live_coverage: {
    total_days: number;
    present_days: number;
    fully_verified_days: number;
    gap_count: number;
    missing_dates: string[];
    missing_dates_truncated: boolean;
  };
  backtest_groups: Array<{
    id: string;
    label: string | null;
    status: string;
    mode: "single" | "set";
    total_count: number;
    completed_count: number;
    created_at: string;
  }>;
}

export default function DatasetDetailPage(props: { params: Promise<{ id: string }> }) {
  const { id } = use(props.params);
  const router = useRouter();
  const [ds, setDs] = useState<DatasetDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  async function load() {
    const r = await fetch(`/api/datasets/${id}`);
    if (!r.ok) {
      setError(r.status === 401 ? "Sign in required." : `Load failed (${r.status}).`);
      return;
    }
    setDs(await r.json());
  }

  useEffect(() => { void load(); }, [id]);

  async function verify() {
    setVerifying(true);
    try {
      await fetch(`/api/datasets/${id}/verify`, { method: "POST" });
      await load();
    } finally {
      setVerifying(false);
    }
  }

  async function del() {
    if (!confirm("Delete this dataset?")) return;
    const r = await fetch(`/api/datasets/${id}`, { method: "DELETE" });
    if (r.ok) router.push("/admin/datasets");
  }

  if (error) return <p style={{ color: "var(--negative)" }}>{error}</p>;
  if (!ds) return <p style={{ color: "var(--text-muted)" }}>Loading…</p>;

  return (
    <section style={{ color: "var(--text)" }}>
      <nav style={{ padding: "8px 0" }}>
        <Link href="/admin/datasets" style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>← datasets</Link>
      </nav>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div className="label">Admin · Dataset · {id.slice(0, 8)}</div>
          <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>{ds.label}</h1>
          <p style={{ fontSize: 13, color: "var(--text-subtle)", margin: "10px 0 0", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            {ds.symbol} · {ds.start.slice(0, 10)} → {ds.end.slice(0, 10)}
          </p>
          {ds.description && <p style={{ fontSize: 13, color: "var(--text-subtle)", margin: "10px 0 0" }}>{ds.description}</p>}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Link href={`/admin/datasets/${id}/edit`} className="pill" style={{ background: "var(--section-bg)", color: "var(--text-subtle)", textDecoration: "none", border: "1px solid var(--border)" }}>Edit</Link>
          <button onClick={del} className="pill" style={{ background: "var(--section-bg)", color: "var(--negative)", border: "1px solid var(--border)", cursor: "pointer" }}>Delete</button>
        </div>
      </header>

      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <DatasetCoverageCard
          stats={{
            total_days: ds.live_coverage.total_days,
            present_days: ds.live_coverage.present_days,
            fully_verified_days: ds.live_coverage.fully_verified_days,
            gap_count: ds.live_coverage.gap_count,
            verified_at: ds.verified_at,
          }}
          onVerify={verify}
          pending={verifying}
        />
        <DatasetMissingDaysList dates={ds.live_coverage.missing_dates} truncated={ds.live_coverage.missing_dates_truncated} />
        <DatasetUsage groups={ds.backtest_groups} />
      </div>
    </section>
  );
}
