import type { ReactNode } from "react";
import { Nav } from "@/components/ui/nav";

const ADMIN_LINKS = [
  { href: "/strategy", label: "Strategies" },
  { href: "/admin/datasets", label: "Datasets" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Nav currentApp="strategy" links={ADMIN_LINKS} maxWidth={1100} />
      <main style={{ maxWidth: 1100, width: "100%", margin: "0 auto", padding: "24px 20px" }}>
        {children}
      </main>
    </>
  );
}
