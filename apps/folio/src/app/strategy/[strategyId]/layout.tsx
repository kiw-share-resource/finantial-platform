import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { StrategySidebar } from "@/components/strategy/StrategySidebar";
import { getStrategy } from "@/components/strategy/strategyRegistry";

export default async function StrategyDeepDiveLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ strategyId: string }>;
}) {
  const { strategyId } = await params;
  const strategy = getStrategy(strategyId);
  if (!strategy) notFound();

  return (
    <div style={{ display: "flex", minHeight: "calc(100vh - 64px)" }}>
      <StrategySidebar
        strategyId={strategy.id}
        strategyName={strategy.name}
        defaultSymbol={strategy.defaultSymbol}
      />
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}
