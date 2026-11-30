import type { Metadata } from "next";
import { AdminRecruitmentSettingsPage } from "@/components/admin/recruitment/recruitment-settings-page";

export const metadata: Metadata = { title: "Recruitment Settings" };

export default function Page() {
  return <AdminRecruitmentSettingsPage />;
}
