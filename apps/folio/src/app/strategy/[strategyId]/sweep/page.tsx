"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { SweepForm, type SweepFormValues } from "@/components/strategy/sweep/SweepForm";
import { SweepHistoryList, type SweepListItem } from "@/components/strategy/sweep/SweepHistoryList";
import { runSweep, type SweepCell } from "@/lib/sweep-runner";

export default function SweepIndexPage(props: { params: Promise<{ strategyId: string }> }) {
  const { strategyId } = use(props.params);
  const router = useRouter();
  const [sweeps, setSweeps] = useState<SweepListItem[] | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    fetch("/api/strategy/sweep").then((r) => r.ok ? r.json() : []).then(setSweeps).catch(() => setSweeps([]));
  }, []);

  async function submit(v: SweepFormValues) {
    setPending(true);
    try {
      const r = await fetch("/api/strategy/sweep", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(v),
      });
      if (!r.ok) { setPending(false); return; }
      const body = (await r.json()) as { id: string; runs: SweepCell[] };
      router.push(`/strategy/${strategyId}/sweep/${body.id}`);
      void runSweep(body.id, body.runs, {
        symbol: v.symbol, start: v.start, end: v.end, strategy: v.strategy, starting_capital: v.starting_capital,
      }, () => {});
    } finally {
      setPending(false);
    }
  }

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <nav style={{ display: "flex", justifyContent: "space-between", padding: "8px 0" }}>
        <Link href={`/strategy/${strategyId}`} style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>← strategy</Link>
      </nav>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
        <div className="label">Strategy · Sweeps</div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>Parameter sweeps</h1>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>
          Launch an N-axis grid of backtests; compare all cells; refine from the best.
        </p>
      </header>

      <h2 className="label" style={{ margin: "0 0 12px" }}>Past sweeps</h2>
      {sweeps === null ? (
        <div style={{ color: "var(--text-muted)" }}>Loading…</div>
      ) : (
        <SweepHistoryList sweeps={sweeps} strategyId={strategyId} />
      )}

      <div style={{ marginTop: 32 }}>
        <SweepForm onSubmit={submit} pending={pending} />
      </div>
    </section>
  );
}
