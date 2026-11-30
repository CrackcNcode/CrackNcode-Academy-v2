import type { Metadata } from "next";
import { JoinTeamLanding } from "@/components/join-team/join-team-landing";

export const metadata: Metadata = {
  title: "Join Our Team | CrackNCode Academy",
  description:
    "Join CrackNCode Academy as a Tutor, Instructor, Affiliate Partner, or Campus Ambassador.",
};

export default function JoinOurTeamRoute() {
  return <JoinTeamLanding />;
}
