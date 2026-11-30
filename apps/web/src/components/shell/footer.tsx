"use client";

import Link from "next/link";
import { pick, useLocale } from "@/lib/i18n";
import { useAcademyMeta, useProductName } from "@/lib/meta";
import { BrandLogo } from "@/components/common/wordmark";

export function Footer() {
  const name = useProductName();
  const meta = useAcademyMeta().data;
  const { locale } = useLocale();
  const year = new Date().getFullYear();

  const columns = [
    {
      title: pick(locale, "লার্নিং", "Learning"),
      links: [
        { href: "/courses", label: pick(locale, "সব কোর্স", "All Courses") },
        { href: "/bundles", label: pick(locale, "বান্ডেল ও পাথ", "Bundles & Paths") },
        ...(meta?.subscriptions
          ? [{ href: "/plans", label: pick(locale, "মেম্বারশিপ প্ল্যান", "Membership Plans") }]
          : []),
        { href: "/courses?price=free", label: pick(locale, "ফ্রি টিউটোরিয়াল", "Free Tutorials") },
      ],
    },
    {
      title: pick(locale, "স্টুডেন্ট হাব", "Student Hub"),
      links: [
        { href: "/my-learning", label: pick(locale, "আমার লার্নিং", "My Learning") },
        { href: "/my-learning?tab=certificates", label: pick(locale, "সার্টিফিকেট", "Certificates") },
        { href: "/account/orders", label: pick(locale, "অর্ডার হিস্ট্রি", "Purchase History") },
        { href: "/account", label: pick(locale, "অ্যাকাউন্ট সেটিংস", "Account Settings") },
      ],
    },
    {
      title: pick(locale, "সাপোর্ট ও ভেরিফিকেশন", "Support & Verify"),
      links: [
        { href: "/verify", label: pick(locale, "সার্টিফিকেট যাচাই", "Verify a Certificate") },
        { href: "/admin", label: pick(locale, "অ্যাডমিন ও ইনস্ট্রাক্টর", "Instructor & Admin Portal") },
        { href: "mailto:support@crackncode.example", label: "support@crackncode.example" },
      ],
    },
  ];

  return (
    <footer className="mt-24 border-t border-ink/20 bg-[#090E16] text-[#FFF5F5]">
      <div className="mx-auto grid max-w-[1280px] gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="space-y-4">
          <div>
            <BrandLogo variant="dark" imgClassName="w-[210px] sm:w-[240px]" />
          </div>
          <p className="max-w-sm text-[14px] leading-relaxed text-[#FFF5F5]/75">
            {pick(
              locale,
              "সহজ বাংলায় কোডিং ও টেক স্কিল শেখার প্ল্যাটফর্ম। প্রজেক্ট-বেসড কোর্স, লাইভ ওয়ার্কশপ আর ক্যারিয়ার সাপোর্ট — সব এক জায়গায়।",
              meta?.tagline ||
                "A platform for learning coding and tech skills in plain Bangla & English. Project-based courses, live mentorship, and verified certificates.",
            )}
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ED002B]/50 bg-[#ED002B]/15 px-3 py-1 text-[12px] font-semibold text-[#FFF5F5]">
              🇧🇩 {pick(locale, "বাংলাদেশ রেডি · BDT (৳)", "Bangladesh Ready · BDT (৳)")}
            </span>
          </div>
        </div>

        {columns.map((c) => (
          <div key={c.title} className="space-y-3">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#FFF5F5]/55">
              {c.title}
            </p>
            <ul className="space-y-2.5">
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="text-[14px] text-[#FFF5F5]/80 transition-colors hover:text-[#ED002B]"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-white/10 bg-black/25">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-4 px-4 py-6 text-[13px] text-[#FFF5F5]/60 sm:flex-row sm:px-6">
          <p>
            © {year} {name}. {pick(locale, "সর্বস্বত্ব সংরক্ষিত · ঢাকা, বাংলাদেশ।", "All rights reserved · Dhaka, Bangladesh.")}
          </p>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span>{pick(locale, "পেমেন্ট মাধ্যম: bKash · Nagad · Rocket · Cards", "Accepted payments: bKash · Nagad · Rocket · Cards")}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
