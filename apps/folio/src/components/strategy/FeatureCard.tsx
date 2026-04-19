"use client";

import Link from "next/link";
import { useState } from "react";

import {
  FEATURE_EXPLANATIONS,
  type FeatureKey,
} from "@/components/strategy/featureExplanations";
import { Sparkline } from "@/components/strategy/sparkline";

export interface FeatureCardProps {
  featureKey: FeatureKey;
  displayValue: string;
  history: string[];
  replay?: boolean;
}

export function FeatureCard({
  featureKey,
  displayValue,
  history,
  replay = false,
}: FeatureCardProps) {
  const [open, setOpen] = useState(false);
  const exp = FEATURE_EXPLANATIONS[featureKey];
  return (
    <article
      style={{
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 6,
        padding: "14px 16px",
        marginBottom: 10,
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          marginBottom: 6,
        }}
      >
        <span
          style={{
            fontSize: 12,
            fontWeight: 500,
            color: "var(--text-muted)",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          {exp.name}
        </span>
        <span
          style={{
            fontSize: 18,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontVariantNumeric: "tabular-nums",
            color: "var(--text)",
          }}
        >
          {displayValue}
        </span>
      </header>
      {!replay && history.length >= 2 ? (
        <Sparkline
          values={history}
          width={320}
          height={32}
          ariaLabel={`${exp.name} sparkline`}
        />
      ) : (
        <div
          style={{
            height: 32,
            display: "flex",
            alignItems: "center",
            color: "var(--text-muted)",
            fontSize: 12,
          }}
        >
          {replay
            ? "Live only in v1 — historical features coming in Spec #2.5"
            : "—"}
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        style={{
          marginTop: 8,
          padding: 0,
          border: "none",
          background: "transparent",
          color: "var(--text-subtle)",
          fontSize: 11,
          cursor: "pointer",
          letterSpacing: "0.08em",
          textTransform: "uppercase",
        }}
      >
        {open ? "−" : "+"} What is this?
      </button>
      {open && (
        <div
          style={{
            marginTop: 10,
            borderTop: "1px solid var(--border)",
            paddingTop: 10,
            fontSize: 12.5,
            lineHeight: 1.6,
            color: "var(--text-subtle)",
          }}
        >
          <pre
            style={{
              margin: "0 0 10px",
              padding: "8px 10px",
              background: "var(--section-bg)",
              border: "1px solid var(--border)",
              borderRadius: 4,
              fontSize: 11.5,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {exp.formula}
          </pre>
          <p style={{ margin: "0 0 8px" }}>
            <strong>Meaning:</strong> {exp.meaning}
          </p>
          <p style={{ margin: "0 0 8px" }}>
            <strong>How to read:</strong> {exp.howToRead}
          </p>
          <p style={{ margin: "0 0 4px", color: "var(--positive)" }}>
            + {exp.profit}
          </p>
          <p style={{ margin: "0 0 8px", color: "var(--negative)" }}>
            − {exp.loss}
          </p>
          <Link
            href={`/strategy/order-flow/docs/reference#${exp.guideAnchor}`}
            style={{
              fontSize: 11,
              color: "var(--positive)",
              textDecoration: "none",
            }}
          >
            Learn more →
          </Link>
        </div>
      )}
    </article>
  );
}
