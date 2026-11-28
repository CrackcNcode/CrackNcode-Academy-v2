import type { Metadata } from "next";
import { RolesManagementPage } from "@/components/admin/rbac/roles-page";

export const metadata: Metadata = { title: "Role Management" };

export default function Page() {
  return <RolesManagementPage />;
}
