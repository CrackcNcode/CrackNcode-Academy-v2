import type { Metadata } from "next";
import { DepartmentsManagementPage } from "@/components/admin/rbac/departments-page";

export const metadata: Metadata = { title: "Department Management" };

export default function Page() {
  return <DepartmentsManagementPage />;
}
