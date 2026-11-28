import type { Metadata } from "next";
import { TasksManagementPage } from "@/components/admin/rbac/tasks-page";

export const metadata: Metadata = { title: "Task Management" };

export default function Page() {
  return <TasksManagementPage />;
}
