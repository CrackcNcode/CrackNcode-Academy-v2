import type { Metadata } from "next";
import { MyApplicationsPage } from "@/components/join-team/my-applications";

export const metadata: Metadata = {
  title: "My Applications | CrackNCode Academy",
  description: "Track your CrackNCode Academy team applications and onboarding status.",
};

export default function MyApplicationsRoute() {
  return <MyApplicationsPage />;
}
