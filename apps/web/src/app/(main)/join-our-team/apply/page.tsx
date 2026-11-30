import type { Metadata } from "next";
import { ApplicationFormPage } from "@/components/join-team/application-form";

export const metadata: Metadata = {
  title: "Apply to Join Our Team | CrackNCode Academy",
  description:
    "Submit your application to become a Tutor, Instructor, Affiliate Partner, or Campus Ambassador.",
};

export default function JoinOurTeamApplyRoute() {
  return <ApplicationFormPage />;
}
