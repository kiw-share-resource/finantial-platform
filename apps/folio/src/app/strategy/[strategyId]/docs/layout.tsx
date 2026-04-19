import type { ReactNode } from "react";

import { DocsSidebar } from "@/components/strategy/DocsSidebar";

export default async function DocsLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ strategyId: string }>;
}) {
  const { strategyId } = await params;
  return (
    <div style={{ display: "flex", alignItems: "stretch" }}>
      <DocsSidebar strategyId={strategyId} />
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}
