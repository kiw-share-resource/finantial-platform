import { notFound, redirect } from "next/navigation";

import { getStrategy } from "@/components/strategy/strategyRegistry";

export default async function StrategyIndexPage({
  params,
}: {
  params: Promise<{ strategyId: string }>;
}) {
  const { strategyId } = await params;
  const strategy = getStrategy(strategyId);
  if (!strategy) notFound();
  redirect(`/strategy/${strategy.id}/chart/${strategy.defaultSymbol}`);
}
