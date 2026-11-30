import type { Metadata } from "next";
import { AdminRecruitmentPage } from "@/components/admin/recruitment/recruitment-page";

export const metadata: Metadata = { title: "Recruitment & Applications" };

export default function Page() {
  return <AdminRecruitmentPage />;
}
