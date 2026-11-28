import type { Metadata } from "next";
import { EmployeesManagementPage } from "@/components/admin/rbac/employees-page";

export const metadata: Metadata = { title: "Employee Management" };

export default function Page() {
  return <EmployeesManagementPage />;
}
