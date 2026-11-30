import { BookOpen, Compass, GraduationCap, Sparkles, Users } from "lucide-react";

/** The header's primary destinations. */
export const PRIMARY_NAV = [
  { href: "/courses", label: "Courses", icon: Compass, match: (p: string) => p.startsWith("/courses") && !p.startsWith("/bundles"), signedInOnly: false, plans: false },
  { href: "/bundles", label: "Bundles & Programs", icon: Sparkles, match: (p: string) => p.startsWith("/bundles"), signedInOnly: false, plans: false },
  { href: "/plans", label: "Subscription Plans", icon: Sparkles, match: (p: string) => p.startsWith("/plans"), signedInOnly: false, plans: true },
  { href: "/tuition", label: "Tuition", icon: BookOpen, match: (p: string) => p.startsWith("/tuition"), signedInOnly: false, plans: false },
  { href: "/join-our-team", label: "Join Our Team", icon: Users, match: (p: string) => p.startsWith("/join-our-team"), signedInOnly: false, plans: false },
  { href: "/my-learning", label: "My Learning", icon: GraduationCap, match: (p: string) => p.startsWith("/my-learning"), signedInOnly: true, plans: false },
] as const;

export const HOME_NAV = { href: "/", label: "Home", icon: BookOpen, match: (p: string) => p === "/" } as const;
