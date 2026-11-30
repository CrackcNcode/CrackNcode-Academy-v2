import type { Metadata } from "next";
import { PostTuitionForm } from "@/components/tuition/post-tuition-form";

export const metadata: Metadata = {
  title: "Post a Tuition | CrackNCode Academy",
  description: "Post an online or offline tuition request for CrackNCode Academy tutors.",
};

export default function PostTuitionRoute() {
  return <PostTuitionForm />;
}
