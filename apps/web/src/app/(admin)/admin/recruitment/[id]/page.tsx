import type { Metadata } from "next";
import { AdminApplicationDetailPage } from "@/components/admin/recruitment/application-detail-page";

export const metadata: Metadata = { title: "Application Review" };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AdminApplicationDetailPage id={id} />;
}
