"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DatasetForm, type DatasetFormValues } from "@/components/admin/datasets/DatasetForm";

export default function DatasetEditPage(props: { params: Promise<{ id: string }> }) {
  const { id } = use(props.params);
  const router = useRouter();
  const [initial, setInitial] = useState<Partial<DatasetFormValues> | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/datasets/${id}`)
      .then((r) => r.ok ? r.json() : null)
      .then((body) => {
        if (!body) { setError("Load failed."); return; }
        setInitial({
          label: body.label,
          description: body.description ?? "",
          symbol: body.symbol,
          start: body.start.slice(0, 16),
          end: body.end.slice(0, 16),
        });
      })
      .catch(() => setError("Load failed."));
  }, [id]);

  async function submit(v: DatasetFormValues) {
    setPending(true);
    setError(null);
    try {
      const r = await fetch(`/api/datasets/${id}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          label: v.label,
          description: v.description || null,
          symbol: v.symbol,
          start: v.start,
          end: v.end,
        }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(body.error ?? `Save failed (HTTP ${r.status}).`);
        return;
      }
      router.push(`/admin/datasets/${id}`);
    } finally {
      setPending(false);
    }
  }

  return (
    <section style={{ color: "var(--text)" }}>
      <nav style={{ padding: "8px 0" }}>
        <Link href={`/admin/datasets/${id}`} style={{ fontSize: 12, color: "var(--text-muted)", textDecoration: "none" }}>← dataset</Link>
      </nav>
      <header style={{ padding: "20px 0 24px", borderBottom: "1px solid var(--border)", marginBottom: 24 }}>
        <div className="label">Admin · Dataset · edit</div>
        <h1 style={{ fontSize: 28, fontWeight: 300, letterSpacing: "-0.02em", margin: "8px 0 0" }}>Edit dataset</h1>
        <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "10px 0 0" }}>
          Changing symbol, start, or end will clear verification — re-verify afterwards.
        </p>
      </header>

      {error && <div style={{ marginBottom: 12, color: "var(--negative)", fontSize: 13 }}>{error}</div>}
      {initial === null ? (
        <p style={{ color: "var(--text-muted)" }}>Loading…</p>
      ) : (
        <DatasetForm initial={initial} onSubmit={submit} pending={pending} submitLabel="Save" />
      )}
    </section>
  );
}
