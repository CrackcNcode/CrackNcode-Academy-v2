import type { Metadata } from "next";
import { PermissionsManagementPage } from "@/components/admin/rbac/permissions-page";

export const metadata: Metadata = { title: "Permission Management" };

export default function Page() {
  return <PermissionsManagementPage />;
}
