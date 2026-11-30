"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronDown, Search, SearchX, SlidersHorizontal, X } from "lucide-react";
import { flattenPages, nextCursor } from "@open-lms/api-client";
import { CATALOG_MIN_RATINGS, COURSE_LENGTHS, COURSE_LEVELS, type CatalogFacets, type CatalogMinRating, type CatalogSort, type CourseLength, type CourseLevel } from "@open-lms/types";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  EmptyState,
  Input,
  NativeSelect,
  Sheet,
  SheetContent,
  Spinner,
  cn,
} from "@open-lms/ui";
import { CourseCard, CourseCardSkeleton, CourseGrid } from "@/components/course/course-card";
import { UnderlineTabs } from "@/components/common/underline-tabs";
import { ErrorState } from "@/components/common/states";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  CATALOG_SORTS,
  activeFilterCount,
  catalogHref,
  clearFilters,
  defaultSort,
  minRatingFromParam,
  parseCatalogParams,
  resultTotal,
  toCatalogQuery,
  withFilter,
  type CatalogUrlState,
  type PriceFilter,
} from "@/lib/catalog-filters";
import { useDisplayCurrency } from "@/lib/currency";
import { languageName, levelLabel } from "@/lib/duration";
import { useDebounced } from "@/lib/hooks/use-debounced";
import { useInfiniteScroll } from "@/lib/hooks/use-infinite-scroll";
import { useSaveCourse } from "@/lib/hooks/use-save-course";
import { formatNumber, pick, useLocale, type Locale } from "@/lib/i18n";
import { useAcademyMeta } from "@/lib/meta";
import { qk } from "@/lib/query-keys";
import { CurrencyMenu } from "./currency-menu";

const PRICE_LABELS_EN: Record<PriceFilter, string> = { free: "Free", paid: "Paid", subscription: "In plans" };
const PRICE_LABELS_BN: Record<PriceFilter, string> = { free: "ফ্রি", paid: "পেইড", subscription: "প্ল্যানে অন্তর্ভুক্ত" };
const LENGTH_LABELS_EN: Record<CourseLength, string> = { short: "Under 2 hours", medium: "2 to 6 hours", long: "Over 6 hours" };
const LENGTH_LABELS_BN: Record<CourseLength, string> = { short: "২ ঘণ্টার কম", medium: "২ থেকে ৬ ঘণ্টা", long: "৬ ঘণ্টার বেশি" };
const SORT_LABELS_BN: Record<CatalogSort, string> = {
  relevance: "সবচেয়ে প্রাসঙ্গিক",
  popular: "সবচেয়ে জনপ্রিয়",
  newest: "নতুনতম",
  rating: "সর্বোচ্চ রেটিং",
  price_asc: "মূল্য: কম থেকে বেশি",
  price_desc: "মূল্য: বেশি থেকে কম",
};
const ratingLabel = (r: CatalogMinRating, locale: Locale) =>
  locale === "bn" ? `${formatNumber(r, "bn", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}+ রেটিং` : `${r.toFixed(1)} and up`;

type FilterKey = "level" | "language" | "price" | "minRating" | "length";

/** /courses: search, URL filters, facet counts and a keyset grid. */
export function CatalogPage() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { locale } = useLocale();
  const state = useMemo(() => parseCatalogParams(params), [params]);
  const { status } = useAuth();
  const { currency, ready } = useDisplayCurrency();
  const { data: meta } = useAcademyMeta();
  const { toggle } = useSaveCourse();
  const [sheetOpen, setSheetOpen] = useState(false);

  const go = (next: CatalogUrlState) => router.replace(catalogHref(next), { scroll: false });
  const set = <K extends keyof CatalogUrlState>(key: K, value: CatalogUrlState[K] | undefined) => go(withFilter(state, key, value));

  // Search box: local text, debounced into the URL.
  const [text, setText] = useState(state.q ?? "");
  useEffect(() => setText(state.q ?? ""), [state.q]);
  const debounced = useDebounced(text, 350);
  useEffect(() => {
    if (pathname !== "/courses") return;
    if ((debounced.trim() || undefined) !== state.q) go(withFilter(state, "q", debounced.trim() || undefined));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const filters = { q: state.q, category: state.category, level: state.level, language: state.language, price: state.price, minRating: state.minRating, length: state.length };
  const facets = useQuery({
    queryKey: qk.facets(filters),
    queryFn: ({ signal }) => api().catalog.facets(filters, signal),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    meta: { silent: true },
  });

  const listKey = { ...state, sort: state.sort ?? defaultSort(state.q), currency: currency ?? "" };
  const list = useInfiniteQuery({
    queryKey: qk.catalog(listKey),
    queryFn: ({ pageParam, signal }) => api().catalog.courses({ ...toCatalogQuery(state, currency), cursor: pageParam, limit: 24 }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    placeholderData: keepPreviousData,
    enabled: ready && status !== "loading",
  });
  const courses = flattenPages(list.data?.pages);
  const [autoLoad, setAutoLoad] = useState(false);
  const sentinel = useInfiniteScroll<HTMLDivElement>(
    () => {
      if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
    },
    { enabled: autoLoad && !!list.hasNextPage },
  );
  useEffect(() => setAutoLoad(false), [params]);

  const total = resultTotal(facets.data, state);
  const nFilters = activeFilterCount(state);
  const sort = state.sort ?? defaultSort(state.q);
  const sorts = CATALOG_SORTS.filter((s) => s.value !== "relevance" || state.q);
  const showSubscription = !!meta?.subscriptions || (facets.data?.price.subscription ?? 0) > 0;

  const categoryTabs = [
    { value: "", label: pick(locale, "সব", "All"), href: catalogHref(withFilter(state, "category", undefined)) },
    ...(facets.data?.categories ?? []).map((c) => ({ value: c.slug, label: c.name, count: c.count, href: catalogHref(withFilter(state, "category", c.slug)) })),
  ];
  // Keep a selected category visible even if its facet count dropped to zero.
  if (state.category && !categoryTabs.some((t) => t.value === state.category)) categoryTabs.push({ value: state.category, label: state.category.replace(/-/g, " "), href: catalogHref(state) });

  return (
    <main id="main" className="min-w-0 pb-16">
      <div className="mx-auto w-full max-w-[1200px] px-4 pt-8 sm:px-6">
        <h1 className="font-display text-[32px] font-semibold leading-[1.1] tracking-[-0.02em] sm:text-[40px]">
          {state.q ? (
            pick(locale, <>&ldquo;{state.q}&rdquo; এর ফলাফল</>, <>Results for &ldquo;{state.q}&rdquo;</>)
          ) : (
            pick(locale, "সব কোর্স", "Courses")
          )}
        </h1>
        <form
          role="search"
          className="relative mt-5 max-w-2xl"
          onSubmit={(e) => {
            e.preventDefault();
            go(withFilter(state, "q", text.trim() || undefined));
          }}
        >
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-subtle-foreground" aria-hidden />
          <Input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={pick(locale, "বিষয়, দক্ষতা বা ইন্সট্রাক্টর দিয়ে খুঁজুন", "Search by topic, skill or instructor")}
            aria-label={pick(locale, "কোর্স খুঁজুন", "Search courses")}
            className="h-12 pl-11 text-[15px]"
            data-testid="catalog-search"
          />
        </form>
      </div>

      {/* Sticky filter bar */}
      <div className="sticky top-header z-30 mt-6 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1200px] items-end gap-4 px-4 pt-3 sm:px-6">
          <UnderlineTabs label={pick(locale, "ক্যাটাগরি", "Category")} tabs={categoryTabs} value={state.category ?? ""} className="min-w-0 flex-1 border-b-0" size="sm" />
          <div className="hidden shrink-0 items-center gap-1 pb-1.5 md:flex">
            <FilterMenu<CourseLevel>
              label={pick(locale, "স্তর", "Level")}
              anyLabel={pick(locale, "যেকোনো স্তর", "Any level")}
              value={state.level}
              options={COURSE_LEVELS.map((l) => ({ value: l, label: levelLabel(l, locale), count: facets.data?.levels[l] ?? null }))}
              onChange={(v) => set("level", v)}
              testId="filter-level"
            />
            <FilterMenu<string>
              label={pick(locale, "ভাষা", "Language")}
              anyLabel={pick(locale, "যেকোনো ভাষা", "Any language")}
              value={state.language}
              options={(facets.data?.languages ?? []).map((l) => ({ value: l.code, label: languageName(l.code, locale), count: l.count }))}
              onChange={(v) => set("language", v)}
              testId="filter-language"
            />
            <FilterMenu<PriceFilter>
              label={pick(locale, "মূল্য", "Price")}
              anyLabel={pick(locale, "যেকোনো মূল্য", "Any price")}
              value={state.price}
              options={priceOptions(facets.data, showSubscription, locale)}
              onChange={(v) => set("price", v)}
              testId="filter-price"
            />
            <FilterMenu<`${CatalogMinRating}`>
              label={pick(locale, "রেটিং", "Rating")}
              anyLabel={pick(locale, "যেকোনো রেটিং", "Any rating")}
              value={state.minRating ? `${state.minRating}` : undefined}
              options={ratingOptions(facets.data, locale)}
              onChange={(v) => set("minRating", minRatingFromParam(v))}
              testId="filter-rating"
            />
            <FilterMenu<CourseLength>
              label={pick(locale, "সময়কাল", "Length")}
              anyLabel={pick(locale, "যেকোনো সময়কাল", "Any length")}
              value={state.length}
              options={lengthOptions(facets.data, locale)}
              onChange={(v) => set("length", v)}
              testId="filter-length"
            />
          </div>
          <Button variant="ghost" size="sm" className="mb-1.5 shrink-0 md:hidden" onClick={() => setSheetOpen(true)} data-testid="filters-open">
            <SlidersHorizontal /> {pick(locale, "ফিল্টার", "Filters")}{nFilters - (state.category ? 1 : 0) > 0 ? <span className="tabular-nums text-muted-foreground">{formatNumber(nFilters - (state.category ? 1 : 0), locale)}</span> : null}
          </Button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 py-5">
          <p className="text-[13.5px] text-muted-foreground" aria-live="polite" data-testid="catalog-count">
            {total == null
              ? "\u00a0"
              : locale === "bn"
                ? `${formatNumber(total, "bn")}টি কোর্স`
                : total === 1
                  ? "1 course"
                  : `${total.toLocaleString()} courses`}
            {nFilters > 0 ? (
              <>
                {" · "}
                <button type="button" className="font-semibold text-link hover:underline" onClick={() => go(clearFilters(state))} data-testid="filters-clear">
                  {pick(locale, "ফিল্টার মুছুন", "Clear filters")}
                </button>
              </>
            ) : null}
          </p>
          <div className="flex items-center gap-2">
            <label htmlFor="catalog-sort" className="text-[13px] text-muted-foreground">
              {pick(locale, "সাজান", "Sort")}
            </label>
            <NativeSelect id="catalog-sort" value={sort} onChange={(e) => set("sort", e.target.value as CatalogSort)} className="h-9 w-auto min-w-[170px] text-[13.5px]" data-testid="catalog-sort">
              {sorts.map((s) => (
                <option key={s.value} value={s.value}>
                  {locale === "bn" ? SORT_LABELS_BN[s.value] : s.label}
                </option>
              ))}
            </NativeSelect>
            <CurrencyMenu />
          </div>
        </div>

        <ActiveFilters state={state} locale={locale} onClear={(k) => set(k, undefined)} />

        {list.isError && !courses.length ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.isPending ? (
          <CourseGrid>
            {Array.from({ length: 8 }, (_, i) => (
              <CourseCardSkeleton key={i} />
            ))}
          </CourseGrid>
        ) : courses.length === 0 ? (
          <EmptyState
            icon={<SearchX />}
            title={
              state.q
                ? pick(locale, `"${state.q}" এর সাথে কোনো কোর্স মেলেনি`, `No courses match "${state.q}"`)
                : pick(locale, "এই ফিল্টারগুলোর সাথে কোনো কোর্স মেলেনি", "No courses match these filters")
            }
            description={
              nFilters
                ? pick(locale, "এক বা দুটি ফিল্টার সরিয়ে দেখুন।", "Try clearing a filter or two.")
                : pick(locale, "অন্য শব্দ দিয়ে খুঁজুন, অথবা সব কোর্স দেখুন।", "Try a different word, or browse every course.")
            }
            action={
              nFilters ? (
                <Button variant="outline" onClick={() => go(clearFilters(state))}>
                  {pick(locale, "ফিল্টার মুছুন", "Clear filters")}
                </Button>
              ) : state.q ? (
                <Button variant="outline" onClick={() => go({})}>
                  {pick(locale, "সব কোর্স দেখুন", "Browse all courses")}
                </Button>
              ) : undefined
            }
            className="py-20"
          />
        ) : (
          <>
            <CourseGrid className={cn("transition-opacity", list.isPlaceholderData && "opacity-60")}>
              {courses.map((c) => (
                <CourseCard key={c.id} course={c} onToggleSave={toggle} />
              ))}
            </CourseGrid>
            <div ref={sentinel} className="flex min-h-16 items-center justify-center pt-10">
              {list.isFetchingNextPage ? (
                <Spinner />
              ) : list.hasNextPage ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setAutoLoad(true);
                    void list.fetchNextPage();
                  }}
                  data-testid="catalog-more"
                >
                  {pick(locale, "আরও কোর্স দেখুন", "Load more courses")}
                </Button>
              ) : courses.length > 12 ? (
                <p className="text-[13px] text-subtle-foreground">
                  {pick(locale, "মিল থাকা সব কোর্স দেখানো হয়েছে।", "That is every course that matches.")}
                </p>
              ) : null}
            </div>
          </>
        )}
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" width="max-w-sm" aria-describedby={undefined}>
          <FiltersSheet state={state} facets={facets.data} showSubscription={showSubscription} locale={locale} onPick={(k, v) => set(k, v)} onDone={() => setSheetOpen(false)} onClear={() => go(clearFilters(state))} />
        </SheetContent>
      </Sheet>
    </main>
  );
}

function priceOptions(f: CatalogFacets | undefined, showSubscription: boolean, locale: Locale) {
  const labels = locale === "bn" ? PRICE_LABELS_BN : PRICE_LABELS_EN;
  const opts: { value: PriceFilter; label: string; count: number | null }[] = [
    { value: "free", label: labels.free, count: f?.price.free ?? null },
    { value: "paid", label: labels.paid, count: f?.price.paid ?? null },
  ];
  if (showSubscription) opts.push({ value: "subscription", label: labels.subscription, count: f?.price.subscription ?? null });
  return opts;
}

/** Highest threshold first ("4.5 and up" before "3.0 and up"). */
function ratingOptions(f: CatalogFacets | undefined, locale: Locale) {
  return [...CATALOG_MIN_RATINGS].reverse().map((r) => ({ value: `${r}` as const, label: ratingLabel(r, locale), count: f?.rating[`${r}`] ?? null }));
}

function lengthOptions(f: CatalogFacets | undefined, locale: Locale) {
  const labels = locale === "bn" ? LENGTH_LABELS_BN : LENGTH_LABELS_EN;
  return COURSE_LENGTHS.map((l) => ({ value: l, label: labels[l], count: f?.length[l] ?? null }));
}

interface Opt<V extends string> {
  value: V;
  label: string;
  count: number | null;
}

/** A filter as a word with a menu ("Level" / "Beginner"), counts as quiet numbers. */
function FilterMenu<V extends string>({ label, anyLabel, value, options, onChange, testId }: { label: string; anyLabel: string; value: V | undefined; options: Opt<V>[]; onChange: (v: V | undefined) => void; testId: string }) {
  const current = options.find((o) => o.value === value);
  if (!options.length && !value) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn("inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-[13.5px] font-medium hover:bg-muted", value ? "text-foreground" : "text-muted-foreground")}
          aria-label={current ? `${label}: ${current.label}` : label}
          data-testid={testId}
        >
          {current ? current.label : label}
          <ChevronDown className="size-4" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={value ?? ""} onValueChange={(v) => onChange((v || undefined) as V | undefined)}>
          <DropdownMenuRadioItem value="">{anyLabel}</DropdownMenuRadioItem>
          {options.map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value} disabled={o.count === 0 && o.value !== value}>
              <span className="flex-1">{o.label}</span>
              {o.count != null ? <span className="tabular-nums text-subtle-foreground">{o.count}</span> : null}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The chosen filters (other than the category, which the tabs show) as words you can remove. */
function ActiveFilters({ state, locale, onClear }: { state: CatalogUrlState; locale: Locale; onClear: (k: FilterKey) => void }) {
  const priceLabels = locale === "bn" ? PRICE_LABELS_BN : PRICE_LABELS_EN;
  const lengthLabels = locale === "bn" ? LENGTH_LABELS_BN : LENGTH_LABELS_EN;
  const items: { key: FilterKey; label: string }[] = [];
  if (state.level) items.push({ key: "level", label: levelLabel(state.level, locale) });
  if (state.language) items.push({ key: "language", label: languageName(state.language, locale) });
  if (state.price) items.push({ key: "price", label: priceLabels[state.price] });
  if (state.minRating) items.push({ key: "minRating", label: ratingLabel(state.minRating, locale) });
  if (state.length) items.push({ key: "length", label: lengthLabels[state.length] });
  if (!items.length) return null;
  return (
    <ul className="-mt-2 mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px]" aria-label={pick(locale, "সক্রিয় ফিল্টার", "Active filters")}>
      {items.map((i) => (
        <li key={i.key}>
          <button type="button" onClick={() => onClear(i.key)} className="inline-flex items-center gap-1 font-medium text-foreground hover:text-primary" aria-label={pick(locale, `ফিল্টার সরান ${i.label}`, `Remove filter ${i.label}`)}>
            {i.label} <X className="size-3.5 text-subtle-foreground" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Phones: every filter in one sheet, as plain radio rows with counts. */
function FiltersSheet({
  state,
  facets,
  showSubscription,
  locale,
  onPick,
  onDone,
  onClear,
}: {
  state: CatalogUrlState;
  facets: CatalogFacets | undefined;
  showSubscription: boolean;
  locale: Locale;
  onPick: <K extends FilterKey>(k: K, v: CatalogUrlState[K] | undefined) => void;
  onDone: () => void;
  onClear: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border px-5 py-4 pr-12">
        <h2 className="font-display text-[20px] font-semibold">{pick(locale, "ফিল্টার", "Filters")}</h2>
      </div>
      <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-5 py-5">
        <RadioRows
          legend={pick(locale, "স্তর", "Level")}
          anyLabel={pick(locale, "যেকোনো স্তর", "Any level")}
          name="sheet-level"
          value={state.level ?? ""}
          options={COURSE_LEVELS.map((l) => ({ value: l, label: levelLabel(l, locale), count: facets?.levels[l] ?? null }))}
          onChange={(v) => onPick("level", (v || undefined) as CourseLevel | undefined)}
        />
        <RadioRows
          legend={pick(locale, "মূল্য", "Price")}
          anyLabel={pick(locale, "যেকোনো মূল্য", "Any price")}
          name="sheet-price"
          value={state.price ?? ""}
          options={priceOptions(facets, showSubscription, locale)}
          onChange={(v) => onPick("price", (v || undefined) as PriceFilter | undefined)}
        />
        <RadioRows legend={pick(locale, "রেটিং", "Rating")} anyLabel={pick(locale, "যেকোনো রেটিং", "Any rating")} name="sheet-rating" value={state.minRating ? `${state.minRating}` : ""} options={ratingOptions(facets, locale)} onChange={(v) => onPick("minRating", minRatingFromParam(v))} />
        <RadioRows
          legend={pick(locale, "সময়কাল", "Length")}
          anyLabel={pick(locale, "যেকোনো সময়কাল", "Any length")}
          name="sheet-length"
          value={state.length ?? ""}
          options={lengthOptions(facets, locale)}
          onChange={(v) => onPick("length", (v || undefined) as CourseLength | undefined)}
        />
        {facets?.languages.length ? (
          <RadioRows
            legend={pick(locale, "ভাষা", "Language")}
            anyLabel={pick(locale, "যেকোনো ভাষা", "Any language")}
            name="sheet-language"
            value={state.language ?? ""}
            options={facets.languages.map((l) => ({ value: l.code, label: languageName(l.code, locale), count: l.count }))}
            onChange={(v) => onPick("language", v || undefined)}
          />
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
        <Button variant="ghost" onClick={onClear}>
          {pick(locale, "সব মুছুন", "Clear all")}
        </Button>
        <Button onClick={onDone} data-testid="filters-done">
          {pick(locale, "কোর্স দেখান", "Show courses")}
        </Button>
      </div>
    </div>
  );
}

function RadioRows({ legend, anyLabel, name, value, options, onChange }: { legend: string; anyLabel: string; name: string; value: string; options: Opt<string>[]; onChange: (v: string) => void }) {
  const all = [{ value: "", label: anyLabel, count: null }, ...options];
  return (
    <fieldset>
      <legend className="mb-2 text-[12.5px] font-semibold uppercase tracking-[0.08em] text-subtle-foreground">{legend}</legend>
      <div className="divide-y divide-border">
        {all.map((o) => (
          <label key={o.value || "any"} className="flex cursor-pointer items-center gap-3 py-3 text-[15px]">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="size-4 accent-[hsl(var(--primary))]" />
            <span className={cn("flex-1", value === o.value ? "font-semibold text-foreground" : "text-foreground")}>{o.label}</span>
            {o.count != null ? <span className="text-[13px] tabular-nums text-subtle-foreground">{o.count}</span> : null}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

