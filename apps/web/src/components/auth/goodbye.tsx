"use client";

import Link from "next/link";
import { HeartHandshake } from "lucide-react";
import { Button } from "@open-lms/ui";
import { pick, useLocale } from "@/lib/i18n";
import { useProductName } from "@/lib/meta";
import { AuthHeading } from "./auth-shell";

export function Goodbye() {
  const name = useProductName();
  const { locale } = useLocale();
  return (
    <div className="text-center" data-testid="goodbye">
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
        <HeartHandshake className="size-6" />
      </div>
      <AuthHeading
        title={pick(locale, "আপনার অ্যাকাউন্ট মুছে ফেলা হবে", "Your account will be deleted")}
        description={pick(
          locale,
          `আপনি সব ডিভাইস থেকে সাইন আউট হয়েছেন। ${name} ১৪ দিনের মধ্যে আপনার ডেটা মুছে ফেলবে; মত পরিবর্তন করলে এর আগে আবার সাইন ইন করুন।`,
          `You are signed out everywhere. ${name} erases your data in 14 days; sign in before then if you change your mind.`,
        )}
      />
      <Button asChild variant="outline" block>
        <Link href="/courses">{pick(locale, "কোর্স দেখুন", "Browse courses")}</Link>
      </Button>
    </div>
  );
}
