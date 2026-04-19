import { redirect } from "next/navigation";

export default async function DocsIndexPage({
  params,
}: {
  params: Promise<{ strategyId: string }>;
}) {
  const { strategyId } = await params;
  redirect(`/strategy/${strategyId}/docs/reference`);
}
