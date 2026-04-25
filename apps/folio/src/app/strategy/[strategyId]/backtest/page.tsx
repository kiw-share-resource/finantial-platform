"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { GroupList, type GroupListItem } from "@/components/strategy/backtest-group/GroupList";
import { NewGroupModal, type NewGroupSubmit } from "@/components/strategy/backtest-group/NewGroupModal";

export default function BacktestIndexPage(props: { params: Promise<{ strategyId: string }> }) {
  const { strategyId } = use(props.params);
  const router = useRouter();
  const [groups, setGroups] = useState<GroupListItem[] | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    fetch("/api/strategy/backtest-group")
      .then((r) => (r.ok ? r.json() : []))
      .then(setGroups)
      .catch(() => setGroups([]));
  }, []);

  async function createGroup(v: NewGroupSubmit) {
    const r = await fetch("/api/strategy/backtest-group", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(v),
    });
    if (!r.ok) return;
    const body = (await r.json()) as { id: string };
    router.push(`/strategy/${strategyId}/backtest/${body.id}`);
  }

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 24px 48px", color: "var(--text)" }}>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24, display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <div>
          <div className="label">Strategy · Backtests</div>
          <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>Backtest groups</h1>
          <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--text-subtle)", margin: "10px 0 0" }}>
            One folder per strategy/data combo. Launches accumulate inside; runs roll up.
          </p>
        </div>
        <button onClick={() => setModalOpen(true)} className="pill"
          style={{ background: "var(--text)", color: "var(--bg)", border: "1px solid var(--border)", cursor: "pointer" }}>
          + New group
        </button>
      </header>

      {groups === null ? <div style={{ color: "var(--text-muted)" }}>Loading…</div> : <GroupList groups={groups} strategyId={strategyId} />}

      <NewGroupModal open={modalOpen} onClose={() => setModalOpen(false)} onSubmit={createGroup} />
    </section>
  );
}
