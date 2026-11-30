import type { Metadata } from "next";
import { TuitionMarketplace } from "@/components/tuition/tuition-marketplace";

export const metadata: Metadata = {
  title: "Tuition Marketplace | CrackNCode Academy",
  description:
    "Find verified tutors or post online and offline tuition requests at CrackNCode Academy.",
};

export default function TuitionPage() {
  return <TuitionMarketplace />;
}
