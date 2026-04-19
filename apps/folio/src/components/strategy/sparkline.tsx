"use client";

export interface SparklineProps {
  values: string[];
  width?: number;
  height?: number;
  ariaLabel?: string;
}

export function Sparkline({
  values,
  width = 200,
  height = 40,
  ariaLabel,
}: SparklineProps) {
  if (values.length < 2) {
    return (
      <span
        style={{
          display: "inline-block",
          width,
          height,
          lineHeight: `${height}px`,
          color: "var(--text-muted)",
          textAlign: "center",
          fontSize: 12,
        }}
        aria-label={ariaLabel ?? "insufficient history"}
      >
        —
      </span>
    );
  }
  const nums = values.map((v) => parseFloat(v));
  const first = nums[0];
  const last = nums[nums.length - 1];
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = max - min || 1;
  const dx = width / (nums.length - 1);
  const points = nums
    .map((v, i) => {
      const x = i * dx;
      const y = height - ((v - min) / span) * height;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
  const stroke = last >= first ? "var(--positive)" : "var(--negative)";
  return (
    <svg
      width={width}
      height={height}
      role="img"
      aria-label={ariaLabel ?? "sparkline"}
      style={{ display: "block" }}
    >
      <polyline fill="none" stroke={stroke} strokeWidth={1.25} points={points} />
    </svg>
  );
}
