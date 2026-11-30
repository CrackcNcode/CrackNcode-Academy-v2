import type { Metadata } from "next";
import { AdminTuitionPage } from "@/components/admin/tuition/tuition-admin-page";

export const metadata: Metadata = { title: "Tuition Marketplace" };

export default function Page() {
  return <AdminTuitionPage />;
}
