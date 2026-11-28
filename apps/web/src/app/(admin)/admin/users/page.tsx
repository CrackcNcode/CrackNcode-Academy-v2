import type { Metadata } from "next";
import { UsersManagementPage } from "@/components/admin/rbac/users-page";

export const metadata: Metadata = { title: "User Management" };

export default function Page() {
  return <UsersManagementPage />;
}
