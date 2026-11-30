import type { Metadata } from "next";
import { MyTuitionPage } from "@/components/tuition/my-tuition-page";

export const metadata: Metadata = {
  title: "My Tuition | CrackNCode Academy",
  description: "Manage your tuition posts, applications, and tutor profile.",
};

export default function MyTuitionRoute() {
  return <MyTuitionPage />;
}
