"use client";

import { useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Camera, X } from "lucide-react";
import { isApiError } from "@open-lms/api-client";
import { Avatar, Button, Field, Input, NativeSelect, Spinner, Textarea, toast } from "@open-lms/ui";
import { api } from "@/lib/api";
import { useAuth, useMe } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { useUploads } from "@/lib/hooks/use-uploads";
import { intlLocale, pick, useLocale, type Locale } from "@/lib/i18n";
import { useAcademyMeta } from "@/lib/meta";
import { AccountSection, SectionTitle } from "./section";

type Values = {
  displayName: string;
  certificateName: string;
  headline: string;
  bio: string;
  website: string;
  preferredCurrency: string;
};

const nullable = (v: string) => (v.trim() ? v.trim() : null);

/** What a certificate prints: the certificate name, else the display name. */
export const certificateNameFor = (v: { certificateName: string; displayName: string }) => v.certificateName.trim() || v.displayName.trim();

function currencyName(code: string, locale: Locale): string {
  try {
    return new Intl.DisplayNames(intlLocale(locale), { type: "currency" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function ProfileSection() {
  const me = useMe();
  const { setUser } = useAuth();
  const { locale } = useLocale();
  const meta = useAcademyMeta();
  const optionalText = (max: number) =>
    z.string().trim().max(max, pick(locale, `সর্বোচ্চ ${max} অক্ষর ব্যবহার করুন`, `Use at most ${max} characters`));
  const schema = z.object({
    displayName: z
      .string()
      .trim()
      .min(1, pick(locale, "আপনার নাম দিন", "Enter your name"))
      .max(80, pick(locale, "সর্বোচ্চ ৮০ অক্ষর ব্যবহার করুন", "Use at most 80 characters")),
    certificateName: optionalText(120),
    headline: optionalText(120),
    bio: optionalText(2000),
    website: z
      .string()
      .trim()
      .max(300)
      .refine((v) => !v || /^https?:\/\/[^\s]+\.[^\s]+$/i.test(v), pick(locale, "https:// দিয়ে শুরু হওয়া সম্পূর্ণ লিঙ্ক দিন", "Enter a full link starting with https://")),
    preferredCurrency: z.string(),
  });
  const avatar = useUploads("AVATAR", { max: 1, accept: (m) => m.startsWith("image/") });
  const avatarRef = useRef<HTMLInputElement>(null);
  const values: Values = {
    displayName: me.displayName,
    certificateName: me.certificateName ?? "",
    headline: me.headline ?? "",
    bio: me.bio ?? "",
    website: me.website ?? "",
    preferredCurrency: me.preferredCurrency ?? "",
  };
  const form = useForm<Values>({ resolver: zodResolver(schema), values, resetOptions: { keepDirtyValues: true } });
  const errs = form.formState.errors;
  const watched = form.watch();
  const preview = certificateNameFor(watched);

  const onSubmit = async (v: Values) => {
    try {
      const updated = await api().users.updateMe({
        displayName: v.displayName.trim(),
        certificateName: nullable(v.certificateName),
        headline: nullable(v.headline),
        bio: nullable(v.bio),
        website: nullable(v.website),
        preferredCurrency: v.preferredCurrency || null,
        ...(avatar.mediaIds[0] ? { avatarUploadId: avatar.mediaIds[0] } : {}),
      });
      setUser(updated);
      avatar.reset();
      form.reset(v);
      toast.success({ title: pick(locale, "প্রোফাইল সংরক্ষিত হয়েছে", "Profile saved") });
    } catch (e) {
      if (isApiError(e) && e.code === "VALIDATION_FAILED") {
        for (const [path, msg] of Object.entries(e.fieldErrors)) if (path in v) form.setError(path as keyof Values, { message: msg });
      } else if (isApiError(e) && e.code === "CERTIFICATE_NAME_INVALID") {
        form.setError("certificateName", { message: errorMessage(e, locale) });
        return;
      } else if (isApiError(e) && e.code === "URL_INVALID") {
        form.setError("website", { message: errorMessage(e, locale) });
        return;
      }
      toast.error({ title: pick(locale, "সংরক্ষণ করা যায়নি", "Could not save"), description: errorMessage(e, locale) });
    }
  };

  const avatarPreview = avatar.items[0]?.previewUrl ?? me.avatarUrl;
  const dirty = form.formState.isDirty || avatar.mediaIds.length > 0;
  const currencies = meta.data?.currencies ?? [];

  return (
    <div>
      <SectionTitle
        title={pick(locale, "প্রোফাইল", "Profile")}
        lead={pick(locale, "ইন্সট্রাক্টর ও অন্যান্য শিক্ষার্থীদের কাছে আপনি কীভাবে দেখাবেন এবং আপনার সার্টিফিকেটে যে নাম থাকবে।", "How you appear to instructors and other learners, and the name on your certificates.")}
      />
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <AccountSection title={pick(locale, "ছবি ও নাম", "Photo and name")}>
          <div className="flex items-start gap-5">
            <div className="relative shrink-0">
              <Avatar name={me.displayName} seed={me.id} src={avatarPreview} size="xl" />
              {avatar.busy ? (
                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-overlay/40">
                  <Spinner className="text-white" />
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => avatarRef.current?.click()}
                aria-label={pick(locale, "প্রোফাইল ছবি পরিবর্তন করুন", "Change profile photo")}
                data-testid="avatar-upload"
                className="absolute -bottom-1 -right-1 flex size-8 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-card hover:bg-muted"
              >
                <Camera className="size-4" />
              </button>
              <input
                ref={avatarRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) => {
                  if (e.target.files?.length) {
                    avatar.items.forEach((i) => avatar.remove(i.localId));
                    avatar.add(e.target.files);
                  }
                  e.target.value = "";
                }}
              />
            </div>
            <div className="min-w-0 flex-1 space-y-4">
              <Field label={pick(locale, "প্রদর্শিত নাম", "Display name")} htmlFor="displayName" error={errs.displayName?.message}>
                <Input id="displayName" autoComplete="name" {...form.register("displayName")} aria-invalid={!!errs.displayName || undefined} data-testid="profile-display-name" />
              </Field>
              {avatar.items.length ? (
                <Button size="sm" variant="ghost" onClick={() => avatar.remove(avatar.items[0]!.localId)}>
                  <X /> {pick(locale, "ছবি পরিবর্তন বাতিল করুন", "Undo photo change")}
                </Button>
              ) : null}
              {avatar.failed ? (
                <p className="text-sm text-danger">{pick(locale, "আপলোড ব্যর্থ হয়েছে। অন্য একটি ছবি বেছে নিন।", "The upload failed. Pick another image.")}</p>
              ) : null}
            </div>
          </div>
        </AccountSection>

        <AccountSection
          title={pick(locale, "সার্টিফিকেটের নাম", "Certificate name")}
          description={pick(locale, "সার্টিফিকেটে যেভাবে আপনার পূর্ণ নাম ছাপা হবে। প্রদর্শিত নাম ব্যবহার করতে চাইলে এটি খালি রাখুন।", "Your full name as it should be printed. Leave it empty to use your display name.")}
        >
          <div className="max-w-[460px] space-y-3">
            <Field label={pick(locale, "সার্টিফিকেটে নাম", "Name on certificates")} htmlFor="certificateName" error={errs.certificateName?.message} optional>
              <Input id="certificateName" {...form.register("certificateName")} aria-invalid={!!errs.certificateName || undefined} data-testid="profile-certificate-name" />
            </Field>
            <div className="border-l-2 border-border pl-4" data-testid="certificate-preview">
              <p className="text-[12.5px] text-muted-foreground">
                {pick(locale, "সার্টিফিকেটে আপনার নাম যেভাবে দেখাবে", "This is how your name appears on certificates")}
              </p>
              <p className="mt-1 font-display text-[22px] font-semibold tracking-[-0.01em]">{preview || pick(locale, "আপনার নাম", "Your name")}</p>
            </div>
          </div>
        </AccountSection>

        <AccountSection title={pick(locale, "আপনার সম্পর্কে", "About you")} description={pick(locale, "আপনার রিভিউ ও প্রশ্নের পাশে দেখানো হবে।", "Shown next to your reviews and questions.")}>
          <div className="max-w-[560px] space-y-4">
            <Field
              label={pick(locale, "পরিচিতি (হেডলাইন)", "Headline")}
              htmlFor="headline"
              hint={pick(locale, "এক লাইনে, যেমন: ফুল-স্ট্যাক ডেভেলপার ও শিক্ষার্থী", "One line, for example: Data analyst learning machine learning")}
              error={errs.headline?.message}
              optional
            >
              <Input id="headline" {...form.register("headline")} data-testid="profile-headline" />
            </Field>
            <Field label={pick(locale, "বায়ো", "Bio")} htmlFor="bio" error={errs.bio?.message} optional>
              <Textarea id="bio" rows={4} {...form.register("bio")} data-testid="profile-bio" />
            </Field>
            <Field label={pick(locale, "ওয়েবসাইট", "Website")} htmlFor="website" error={errs.website?.message} optional>
              <Input id="website" type="url" inputMode="url" placeholder="https://" {...form.register("website")} data-testid="profile-website" />
            </Field>
          </div>
        </AccountSection>

        {currencies.length > 1 ? (
          <AccountSection
            title={pick(locale, "প্রদর্শিত মুদ্রা", "Display currency")}
            description={pick(locale, "ক্যাটালগে মূল্য এই মুদ্রায় দেখানো হবে (যখন ওই মুদ্রায় বিক্রি হয়)।", "Prices across the catalog are shown in this currency when it is on sale in it.")}
          >
            <div className="max-w-[320px]">
              <Field label={pick(locale, "পছন্দের মুদ্রা", "Preferred currency")} htmlFor="preferredCurrency">
                <NativeSelect id="preferredCurrency" {...form.register("preferredCurrency")} data-testid="profile-currency">
                  <option value="">{pick(locale, `একাডেমির ডিফল্ট (${meta.data?.defaultCurrency})`, `Academy default (${meta.data?.defaultCurrency})`)}</option>
                  {currencies.map((c) => (
                    <option key={c} value={c}>
                      {c} · {currencyName(c, locale)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
          </AccountSection>
        ) : null}

        <div className="pt-2">
          <Button type="submit" loading={form.formState.isSubmitting} disabled={!dirty || avatar.busy || avatar.failed} data-testid="profile-save">
            {avatar.busy ? pick(locale, "আপলোড হচ্ছে...", "Uploading...") : pick(locale, "পরিবর্তন সংরক্ষণ করুন", "Save changes")}
          </Button>
        </div>
      </form>
    </div>
  );
}
