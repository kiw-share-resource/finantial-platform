"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { DatasetForm, type DatasetFormValues } from "@/components/admin/datasets/DatasetForm";

export default function DatasetsNewPage() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(v: DatasetFormValues) {
    setPending(true);
    setError(null);
    try {
      const r = await fetch("/api/datasets", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          label: v.label,
          description: v.description || undefined,
          symbol: v.symbol,
          start: v.start,
          end: v.end,
        }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(body.error ?? `Create failed (HTTP ${r.status}).`);
        return;
      }
      router.push(`/admin/datasets/${body.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Create failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section style={{ color: "var(--text)" }}>
      <nav style={{ padding: "8px 0" }}>
        <Link href="/admin/datasets" style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>← datasets</Link>
      </nav>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
        <div className="label">Admin · Datasets</div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>New dataset</h1>
      </header>

      {error && <div style={{ marginBottom: 12, color: "var(--negative)", fontSize: 13 }}>{error}</div>}
      <DatasetForm onSubmit={submit} pending={pending} submitLabel="Create" />
    </section>
  );
}
