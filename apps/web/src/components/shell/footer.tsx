"use client";

import Link from "next/link";
import { useAcademyMeta, useProductName } from "@/lib/meta";
import { Wordmark } from "@/components/common/wordmark";

export function Footer() {
  const name = useProductName();
  const meta = useAcademyMeta().data;
  const year = new Date().getFullYear();

  const columns = [
    {
      title: "Explore",
      links: [
        { href: "/courses", label: "All Courses" },
        { href: "/bundles", label: "Bundles & Paths" },
        ...(meta?.subscriptions ? [{ href: "/plans", label: "Membership Plans" }] : []),
        { href: "/courses?price=free", label: "Free Tutorials" },
      ],
    },
    {
      title: "Student Hub",
      links: [
        { href: "/my-learning", label: "My Learning" },
        { href: "/my-learning?tab=certificates", label: "Certificates" },
        { href: "/account/orders", label: "Purchase History" },
        { href: "/account", label: "Account Settings" },
      ],
    },
    {
      title: "Verification & Help",
      links: [
        { href: "/verify", label: "Verify a Certificate" },
        { href: "/admin", label: "Instructor & Admin Portal" },
        ...(meta?.supportEmail ? [{ href: `mailto:${meta.supportEmail}`, label: "support@crackncode.com" }] : []),
      ],
    },
  ];

  return (
    <footer className="mt-24 border-t border-border bg-card/60 backdrop-blur-sm">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-4 py-16 sm:px-6 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div className="space-y-4">
          <Wordmark />
          <p className="max-w-sm text-[14px] leading-relaxed text-muted-foreground">
            {meta?.tagline || "Learn Skills. Build Your Future."}
          </p>
          <p className="text-[13px] text-subtle-foreground">
            Practical technology education and digital skillsets designed to help students, developers, and professionals build real projects.
          </p>
          <div className="pt-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ground-2 px-3 py-1 text-[12px] font-medium text-muted-foreground border border-border">
              🇧🇩 Bangladesh Ready · BDT (৳) Accepted
            </span>
          </div>
        </div>

        {columns.map((c) => (
          <div key={c.title} className="space-y-3">
            <p className="font-display text-[13px] font-bold uppercase tracking-wider text-foreground">
              {c.title}
            </p>
            <ul className="space-y-2.5">
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="text-[14px] text-muted-foreground transition-colors hover:text-primary hover:underline"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-border/70 bg-ground-2/50">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-4 px-4 py-6 text-[13px] text-subtle-foreground sm:flex-row sm:px-6">
          <p>© {year} {name}. All rights reserved. Dhaka, Bangladesh.</p>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span>Accepted payments: bKash · Nagad · Rocket · Cards</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
