"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TuitionTeachingMode } from "@open-lms/types";
import {
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Lock,
  Plus,
  Save,
  Trash2,
  UserCheck,
  XCircle,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Field,
  Input,
  NativeSelect,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from "@open-lms/ui";
import { Page } from "@/components/shell/layouts";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";
import {
  APP_STATUS_META,
  DIVISIONS,
  MODE_META,
  POST_STATUS_META,
  appStatusLabel,
  formatBdt,
  modeLabel,
  postStatusLabel,
} from "./tuition-i18n";

export function MyTuitionPage() {
  const { locale } = useLocale();
  const { user, status } = useAuth();
  const qc = useQueryClient();

  const myPostsQ = useQuery({
    queryKey: qk.tuition.myPosts,
    queryFn: () => api().tuition.myPosts(),
    enabled: Boolean(user),
  });

  const myAppsQ = useQuery({
    queryKey: qk.tuition.myApplications,
    queryFn: () => api().tuition.myApplications(),
    enabled: Boolean(user),
  });

  const myTutorQ = useQuery({
    queryKey: qk.tuition.myTutorProfile,
    queryFn: () => api().tuition.myTutorProfile(),
    enabled: Boolean(user),
  });

  // Tutor profile editor state
  const [qualification, setQualification] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [teachingMode, setTeachingMode] = useState<TuitionTeachingMode>("HYBRID");
  const [division, setDivision] = useState("Dhaka");
  const [district, setDistrict] = useState("");
  const [locationsText, setLocationsText] = useState("");
  const [subjectsText, setSubjectsText] = useState("");
  const [classesText, setClassesText] = useState("");
  const [expectedFeeMin, setExpectedFeeMin] = useState("");
  const [expectedFeeMax, setExpectedFeeMax] = useState("");
  const [bio, setBio] = useState("");

  useEffect(() => {
    const tp = myTutorQ.data;
    if (tp) {
      setQualification(tp.qualification ?? "");
      setExperienceYears(tp.experienceYears ?? "");
      setTeachingMode(tp.teachingMode);
      setDivision(tp.division ?? "Dhaka");
      setDistrict(tp.district ?? "");
      setLocationsText(tp.locations.join(", "));
      setSubjectsText(tp.subjects.join(", "));
      setClassesText(tp.classes.join(", "));
      setExpectedFeeMin(tp.expectedFeeMin ? String(tp.expectedFeeMin) : "");
      setExpectedFeeMax(tp.expectedFeeMax ? String(tp.expectedFeeMax) : "");
      setBio(tp.bio ?? "");
    }
  }, [myTutorQ.data]);

  function refresh() {
    void qc.invalidateQueries({ queryKey: ["tuition"] });
  }

  const postStatusMut = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: "OPEN" | "CLOSED" | "CANCELLED" }) =>
      api().tuition.updateMyPostStatus(id, nextStatus),
    onSuccess: () => {
      toast.success(pick(locale, "টিউশন স্ট্যাটাস আপডেট হয়েছে", "Post status updated"));
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err, locale)),
  });

  const appDecisionMut = useMutation({
    mutationFn: ({
      postId,
      appId,
      decision,
    }: {
      postId: string;
      appId: string;
      decision: "SHORTLISTED" | "ACCEPTED" | "REJECTED";
    }) => api().tuition.updateGuardianApp(postId, appId, decision),
    onSuccess: () => {
      toast.success(pick(locale, "আবেদন আপডেট করা হয়েছে", "Application updated"));
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err, locale)),
  });

  const withdrawMut = useMutation({
    mutationFn: (appId: string) => api().tuition.withdrawApplication(appId),
    onSuccess: () => {
      toast.success(pick(locale, "আবেদন প্রত্যাহার করা হয়েছে", "Application withdrawn"));
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err, locale)),
  });

  const saveTutorMut = useMutation({
    mutationFn: () =>
      api().tuition.updateMyTutorProfile({
        qualification: qualification.trim() || null,
        experienceYears: experienceYears.trim() || null,
        teachingMode,
        division: division || null,
        district: district.trim() || null,
        locations: locationsText.split(",").map((s) => s.trim()).filter(Boolean),
        subjects: subjectsText.split(",").map((s) => s.trim()).filter(Boolean),
        classes: classesText.split(",").map((s) => s.trim()).filter(Boolean),
        expectedFeeMin: expectedFeeMin ? Number(expectedFeeMin) : null,
        expectedFeeMax: expectedFeeMax ? Number(expectedFeeMax) : null,
        bio: bio.trim() || null,
      }),
    onSuccess: () => {
      toast.success(pick(locale, "টিউটর প্রোফাইল সংরক্ষিত হয়েছে", "Tutor profile updated"));
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err, locale)),
  });

  function handleSaveTutor(e: FormEvent) {
    e.preventDefault();
    saveTutorMut.mutate();
  }

  if (status === "loading") {
    return (
      <Page className="py-16 text-center text-sm text-muted-foreground">
        {pick(locale, "লোড হচ্ছে...", "Loading...")}
      </Page>
    );
  }

  if (!user) {
    return (
      <Page className="py-14">
        <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#F20D18]/10 text-[#F20D18]">
            <Lock className="size-6" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold">
            {pick(locale, "সাইন ইন প্রয়োজন", "Sign in required")}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {pick(
              locale,
              "আপনার পোস্ট করা টিউশন ও আবেদন দেখতে সাইন ইন করুন।",
              "Sign in to manage your tuition posts and tutor applications.",
            )}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button asChild className="bg-[#F20D18] text-white hover:bg-[#d80b15]">
              <Link href="/login?next=/tuition/my-tuition">
                {pick(locale, "সাইন ইন করুন", "Sign In")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/tuition">{pick(locale, "টিউশন পেজ", "Tuition Page")}</Link>
            </Button>
          </div>
        </div>
      </Page>
    );
  }

  const posts = myPostsQ.data ?? [];
  const apps = myAppsQ.data ?? [];
  const tutorProfile = myTutorQ.data;

  return (
    <Page className="space-y-8 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground sm:text-3xl">
            {pick(locale, "আমার টিউশন ড্যাশবোর্ড", "My Tuition Dashboard")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {pick(
              locale,
              "আপনার টিউশন অনুরোধ, প্রাপ্ত আবেদন এবং টিউটর প্রোফাইল পরিচালনা করুন।",
              "Manage your posted tuition requests, tutor applications, and tutor profile.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/tuition">{pick(locale, "মার্কেটপ্লেস", "Marketplace")}</Link>
          </Button>
          <Button asChild className="bg-[#F20D18] text-white hover:bg-[#d80b15]">
            <Link href="/tuition/post">
              <Plus className="mr-1.5 size-4" />
              {pick(locale, "টিউশন পোস্ট করুন", "Post a Tuition")}
            </Link>
          </Button>
        </div>
      </div>

      <Tabs defaultValue="guardian" className="space-y-6">
        <TabsList>
          <TabsTrigger value="guardian">
            {pick(locale, "আমার পোস্ট করা টিউশন", "My Posted Tuitions")} ({posts.length})
          </TabsTrigger>
          <TabsTrigger value="tutor-apps">
            {pick(locale, "আমার আবেদনসমূহ", "My Applications")} ({apps.length})
          </TabsTrigger>
          {tutorProfile && (
            <TabsTrigger value="tutor-profile">
              {pick(locale, "টিউটর প্রোফাইল", "My Tutor Profile")}
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="guardian" className="space-y-5">
          {myPostsQ.isLoading ? (
            <Skeleton className="h-44 w-full rounded-2xl" />
          ) : posts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
              <Briefcase className="mx-auto size-10 text-muted-foreground" />
              <h2 className="mt-3 font-semibold">
                {pick(locale, "এখনও কোনো টিউশন পোস্ট করেননি", "No tuition requests posted yet")}
              </h2>
              <Button asChild className="mt-4 bg-[#F20D18] text-white hover:bg-[#d80b15]">
                <Link href="/tuition/post">
                  {pick(locale, "টিউশন পোস্ট করুন", "Post a Tuition")}
                </Link>
              </Button>
            </div>
          ) : (
            posts.map((post) => (
              <div key={post.id} className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">{post.postCode}</span>
                      <Badge tone={POST_STATUS_META[post.status].tone}>
                        {postStatusLabel(post.status, locale)}
                      </Badge>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${MODE_META[post.teachingMode].badgeCls}`}
                      >
                        {modeLabel(post.teachingMode, locale)}
                      </span>
                    </div>
                    <h2 className="mt-1.5 font-display text-lg font-bold">{post.title}</h2>
                    <p className="text-xs text-muted-foreground">
                      {post.academicLevel} · {post.subjects.join(", ")} ·{" "}
                      {post.monthlyBudget
                        ? formatBdt(post.monthlyBudget, locale)
                        : pick(locale, "আলোচনা সাপেক্ষ", "Negotiable")}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {post.status === "OPEN" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={postStatusMut.isPending}
                        onClick={() => postStatusMut.mutate({ id: post.id, nextStatus: "CLOSED" })}
                      >
                        {pick(locale, "বন্ধ করুন", "Close")}
                      </Button>
                    )}
                    {post.status === "CLOSED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={postStatusMut.isPending}
                        onClick={() => postStatusMut.mutate({ id: post.id, nextStatus: "OPEN" })}
                      >
                        {pick(locale, "পুনরায় খুলুন", "Reopen")}
                      </Button>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {pick(locale, "প্রাপ্ত আবেদনসমূহ", "Applications Received")} ({post.applications.length})
                  </h3>
                  {post.applications.length === 0 ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {pick(locale, "এখনও কোনো টিউটর আবেদন করেননি।", "No tutor applications received yet.")}
                    </p>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {post.applications.map((app) => (
                        <div
                          key={app.id}
                          className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-muted/20 p-4"
                        >
                          <div className="flex items-start gap-3">
                            <Avatar
                              src={app.tutorUser.avatarUrl}
                              name={app.tutorUser.displayName}
                              size="md"
                            />
                            <div className="space-y-1 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-foreground">
                                  {app.tutorUser.displayName}
                                </span>
                                {app.tutor?.isVerified && (
                                  <BadgeCheck className="size-4 text-[#0865EE]" />
                                )}
                                <Badge tone={APP_STATUS_META[app.status].tone}>
                                  {appStatusLabel(app.status, locale)}
                                </Badge>
                              </div>
                              {app.tutor?.qualification && (
                                <div className="text-muted-foreground">{app.tutor.qualification}</div>
                              )}
                              <p className="text-foreground">{app.message}</p>
                              <div className="text-muted-foreground">
                                {pick(locale, "অভিজ্ঞতা:", "Exp:")} {app.experience} ·{" "}
                                {pick(locale, "সময়সূচি:", "Availability:")} {app.availability}
                                {app.expectedFee
                                  ? ` · ${pick(locale, "প্রত্যাশিত ফি:", "Fee:")} ${formatBdt(app.expectedFee, locale)}`
                                  : ""}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {app.tutor && (
                              <Button asChild size="sm" variant="ghost">
                                <Link href={`/tuition/tutors/${app.tutor.id}`}>
                                  {pick(locale, "প্রোফাইল", "Profile")}
                                </Link>
                              </Button>
                            )}
                            {app.status !== "WITHDRAWN" && app.status !== "ACCEPTED" && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={appDecisionMut.isPending}
                                  onClick={() =>
                                    appDecisionMut.mutate({
                                      postId: post.id,
                                      appId: app.id,
                                      decision: "SHORTLISTED",
                                    })
                                  }
                                >
                                  <UserCheck className="mr-1 size-3.5" />
                                  {pick(locale, "শর্টলিস্ট", "Shortlist")}
                                </Button>
                                <Button
                                  size="sm"
                                  disabled={appDecisionMut.isPending}
                                  onClick={() =>
                                    appDecisionMut.mutate({
                                      postId: post.id,
                                      appId: app.id,
                                      decision: "ACCEPTED",
                                    })
                                  }
                                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="mr-1 size-3.5" />
                                  {pick(locale, "গ্রহণ", "Accept")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  disabled={appDecisionMut.isPending}
                                  onClick={() =>
                                    appDecisionMut.mutate({
                                      postId: post.id,
                                      appId: app.id,
                                      decision: "REJECTED",
                                    })
                                  }
                                >
                                  <XCircle className="mr-1 size-3.5" />
                                  {pick(locale, "প্রত্যাখ্যান", "Reject")}
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="tutor-apps" className="space-y-4">
          {myAppsQ.isLoading ? (
            <Skeleton className="h-36 w-full rounded-2xl" />
          ) : apps.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
              <p className="text-sm text-muted-foreground">
                {pick(locale, "আপনি এখনও কোনো টিউশন জবে আবেদন করেননি।", "You have not applied to any tuition jobs yet.")}
              </p>
              <Button asChild variant="outline" className="mt-4">
                <Link href="/tuition#jobs">
                  {pick(locale, "উপলব্ধ টিউশন দেখুন", "Browse Tuition Jobs")}
                </Link>
              </Button>
            </div>
          ) : (
            apps.map((app) => (
              <div
                key={app.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {app.post.postCode}
                    </span>
                    <Badge tone={APP_STATUS_META[app.status].tone}>
                      {appStatusLabel(app.status, locale)}
                    </Badge>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${MODE_META[app.post.teachingMode].badgeCls}`}
                    >
                      {modeLabel(app.post.teachingMode, locale)}
                    </span>
                  </div>
                  <h3 className="font-semibold text-foreground">{app.post.title}</h3>
                  <p className="text-xs text-muted-foreground">
                    {app.post.academicLevel} · {app.post.subjects.join(", ")}
                  </p>
                  <p className="text-xs text-foreground">{app.message}</p>
                </div>
                {app.status === "PENDING" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={withdrawMut.isPending}
                    onClick={() => withdrawMut.mutate(app.id)}
                  >
                    <Trash2 className="mr-1.5 size-3.5" />
                    {pick(locale, "প্রত্যাহার", "Withdraw")}
                  </Button>
                )}
              </div>
            ))
          )}
        </TabsContent>

        {tutorProfile && (
          <TabsContent value="tutor-profile">
            <form
              onSubmit={handleSaveTutor}
              className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="font-display text-lg font-bold">
                    {pick(locale, "টিউটর মার্কেটপ্লেস প্রোফাইল", "Tutor Marketplace Profile")}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {pick(
                      locale,
                      "অভিভাবক ও শিক্ষার্থীরা টিউটর ডিরেক্টরিতে এই তথ্যগুলো দেখবেন।",
                      "Visible to guardians and students browsing the tutor directory.",
                    )}
                  </p>
                </div>
                {tutorProfile.isVerified ? (
                  <Badge tone="primary">
                    <BadgeCheck className="mr-1 size-3.5" />
                    {pick(locale, "যাচাইকৃত টিউটর", "Verified Tutor")}
                  </Badge>
                ) : (
                  <Badge tone="neutral">{pick(locale, "যাচাইকরণ অপেক্ষমাণ", "Verification Pending")}</Badge>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field htmlFor="tutor-qual" label={pick(locale, "শিক্ষাগত যোগ্যতা", "Academic Qualification")}>
                  <Input
                    id="tutor-qual"
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    placeholder="e.g. BSc in CSE, BUET"
                  />
                </Field>
                <Field htmlFor="tutor-exp" label={pick(locale, "শিক্ষাদানের অভিজ্ঞতা", "Teaching Experience")}>
                  <Input
                    id="tutor-exp"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                    placeholder="e.g. 3+ years"
                  />
                </Field>
                <Field htmlFor="tutor-mode" label={pick(locale, "শিক্ষাদান মাধ্যম", "Preferred Teaching Mode")}>
                  <NativeSelect
                    id="tutor-mode"
                    value={teachingMode}
                    onChange={(e) => setTeachingMode(e.target.value as TuitionTeachingMode)}
                  >
                    <option value="ONLINE">{modeLabel("ONLINE", locale)}</option>
                    <option value="OFFLINE">{modeLabel("OFFLINE", locale)}</option>
                    <option value="HYBRID">{modeLabel("HYBRID", locale)}</option>
                  </NativeSelect>
                </Field>
                <Field htmlFor="tutor-div" label={pick(locale, "বিভাগ", "Division")}>
                  <NativeSelect id="tutor-div" value={division} onChange={(e) => setDivision(e.target.value)}>
                    {DIVISIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field htmlFor="tutor-dist" label={pick(locale, "জেলা", "District")}>
                  <Input id="tutor-dist" value={district} onChange={(e) => setDistrict(e.target.value)} />
                </Field>
                <Field htmlFor="tutor-locs" label={pick(locale, "পছন্দের এলাকাসমূহ (কমা-বিভক্ত)", "Preferred Areas (comma-separated)")}>
                  <Input id="tutor-locs" value={locationsText} onChange={(e) => setLocationsText(e.target.value)} />
                </Field>
                <Field htmlFor="tutor-subjs" label={pick(locale, "বিষয়সমূহ (কমা-বিভক্ত)", "Subjects (comma-separated)")}>
                  <Input id="tutor-subjs" value={subjectsText} onChange={(e) => setSubjectsText(e.target.value)} />
                </Field>
                <Field htmlFor="tutor-classes" label={pick(locale, "শ্রেণি / স্তর (কমা-বিভক্ত)", "Classes / Levels (comma-separated)")}>
                  <Input id="tutor-classes" value={classesText} onChange={(e) => setClassesText(e.target.value)} />
                </Field>
                <Field htmlFor="tutor-min" label={pick(locale, "সর্বনিম্ন প্রত্যাশিত ফি (BDT)", "Min Expected Fee (BDT)")}>
                  <Input
                    id="tutor-min"
                    type="number"
                    min={0}
                    value={expectedFeeMin}
                    onChange={(e) => setExpectedFeeMin(e.target.value)}
                  />
                </Field>
                <Field htmlFor="tutor-max" label={pick(locale, "সর্বোচ্চ প্রত্যাশিত ফি (BDT)", "Max Expected Fee (BDT)")}>
                  <Input
                    id="tutor-max"
                    type="number"
                    min={0}
                    value={expectedFeeMax}
                    onChange={(e) => setExpectedFeeMax(e.target.value)}
                  />
                </Field>
              </div>

              <Field htmlFor="tutor-bio" label={pick(locale, "সংক্ষিপ্ত পরিচিতি", "Bio")}>
                <Textarea id="tutor-bio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
              </Field>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={saveTutorMut.isPending}
                  className="bg-[#F20D18] text-white hover:bg-[#d80b15]"
                >
                  <Save className="mr-1.5 size-4" />
                  {saveTutorMut.isPending
                    ? pick(locale, "সংরক্ষণ হচ্ছে...", "Saving...")
                    : pick(locale, "প্রোফাইল সংরক্ষণ", "Save Tutor Profile")}
                </Button>
              </div>
            </form>
          </TabsContent>
        )}
      </Tabs>
    </Page>
  );
}
