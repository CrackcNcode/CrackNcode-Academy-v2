/** Course and lesson lengths: "6 h 20 min", "45 min", "3:05" for players. */
import { formatNumber, pick, type Locale } from "./i18n";

export function formatDuration(
  seconds: number,
  opts: { short?: boolean; locale?: Locale } = {},
): string {
  const locale = opts.locale ?? "en";
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  if (h === 0) {
    const mins = m === 0 ? (s > 0 ? 1 : 0) : m;
    return locale === "bn"
      ? `${formatNumber(mins, "bn")} মিনিট`
      : `${mins} min`;
  }
  if (opts.short) {
    if (locale === "bn") {
      return m
        ? `${formatNumber(h, "bn")}ঘ ${formatNumber(m, "bn")}মি`
        : `${formatNumber(h, "bn")}ঘ`;
    }
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  if (locale === "bn") {
    return m
      ? `${formatNumber(h, "bn")} ঘণ্টা ${formatNumber(m, "bn")} মিনিট`
      : `${formatNumber(h, "bn")} ঘণ্টা`;
  }
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Player clock: "3:05", "1:02:09". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

const LEVEL_BN: Record<string, string> = {
  BEGINNER: "শুরু",
  INTERMEDIATE: "মধ্যম",
  ADVANCED: "উন্নত",
  ALL_LEVELS: "সব স্তর",
};

/** "BEGINNER" -> "Beginner" / "শুরু", "ALL_LEVELS" -> "All levels" / "সব স্তর". */
export function levelLabel(level: string, locale: Locale = "en"): string {
  if (locale === "bn" && LEVEL_BN[level]) return LEVEL_BN[level];
  const t = level.toLowerCase().replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** "en" -> "English" / "ইংরেজি" in the viewer's language, falling back to the code. */
export function languageName(code: string, locale: Locale = "en"): string {
  const normalized = code.toLowerCase();
  if (normalized === "bn") return pick(locale, "বাংলা", "Bengali");
  if (normalized === "en") return pick(locale, "ইংরেজি", "English");
  try {
    return (
      new Intl.DisplayNames(locale === "bn" ? "bn-BD" : "en", { type: "language" }).of(code) ?? code
    );
  } catch {
    return code;
  }
}
