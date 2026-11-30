import type { Metadata } from "next";
import { TutorProfilePage } from "@/components/tuition/tutor-profile-page";

export const metadata: Metadata = {
  title: "Tutor Profile | CrackNCode Academy",
  description: "View verified CrackNCode Academy tutor profile and credentials.",
};

export default async function TutorProfileRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TutorProfilePage id={id} />;
}
