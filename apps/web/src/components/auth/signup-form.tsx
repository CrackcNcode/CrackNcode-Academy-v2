"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MailCheck } from "lucide-react";
import { isApiError } from "@open-lms/api-client";
import { Button, Field, Input, toast } from "@open-lms/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { pick, useLocale } from "@/lib/i18n";
import { useAcademyMeta } from "@/lib/meta";
import { rememberAfterVerify, safeNext } from "@/lib/navigation";
import { AuthHeading, FormAlert } from "./auth-shell";
import { PasswordInput, StrengthMeter } from "./password-input";

type Values = {
  email: string;
  username: string;
  displayName: string;
  password: string;
};

const FIELD_FOR_CODE: Partial<Record<string, keyof Values>> = {
  EMAIL_TAKEN: "email",
  USERNAME_TAKEN: "username",
  WEAK_PASSWORD: "password",
};

export function SignupForm() {
  const { acceptSession, status } = useAuth();
  const { locale } = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const meta = useAcademyMeta();
  const closed = meta.data?.registration === "CLOSED";
  const schema = useMemo(
    () =>
      z.object({
        email: z
          .string()
          .trim()
          .email(pick(locale, "একটি বৈধ ইমেইল ঠিকানা দিন", "Enter a valid email address"))
          .max(254),
        username: z
          .string()
          .trim()
          // Mirrors the API's USERNAME_PATTERN.
          .regex(
            /^[a-zA-Z0-9][a-zA-Z0-9-]{1,38}[a-zA-Z0-9]$/,
            pick(
              locale,
              "৩ থেকে ৪০ অক্ষর, সংখ্যা বা হাইফেন (শুরু বা শেষে হাইফেন নয়)",
              "3 to 40 letters, digits or hyphens, not starting or ending with a hyphen",
            ),
          ),
        displayName: z
          .string()
          .trim()
          .min(1, pick(locale, "আপনার নাম দিন", "Enter your name"))
          .max(80),
        password: z
          .string()
          .min(10, pick(locale, "কমপক্ষে ১০ অক্ষর ব্যবহার করুন", "Use at least 10 characters"))
          .max(128),
      }),
    [locale],
  );
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "", username: "", displayName: "", password: "" } });
  const password = form.watch("password");

  useEffect(() => {
    if (status === "signed-in" && !sentTo) router.replace(next);
  }, [status, next, router, sentTo]);

  const onSubmit = async (v: Values) => {
    setError(null);
    try {
      const r = await api().auth.signup({
        email: v.email.toLowerCase(),
        username: v.username,
        displayName: v.displayName,
        password: v.password,
      });
      if ("verificationRequired" in r) {
        rememberAfterVerify(next);
        setSentTo(r.email);
        return;
      }
      acceptSession(r);
      const firstName = r.user.displayName.split(" ")[0];
      toast.success({ title: pick(locale, `স্বাগতম, ${firstName}`, `Welcome, ${firstName}`) });
      router.replace(next);
    } catch (e) {
      if (isApiError(e)) {
        const field = FIELD_FOR_CODE[e.code];
        if (field) {
          form.setError(field, { message: errorMessage(e, locale) });
          return;
        }
        if (e.code === "VALIDATION_FAILED") {
          let mapped = false;
          for (const [path, msg] of Object.entries(e.fieldErrors)) {
            if (path in v) {
              form.setError(path as keyof Values, { message: msg });
              mapped = true;
            }
          }
          if (mapped) return;
        }
      }
      setError(errorMessage(e, locale));
    }
  };

  if (sentTo) {
    return (
      <div className="text-center" data-testid="signup-check-email">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
          <MailCheck className="size-6" />
        </div>
        <AuthHeading
          title={pick(locale, "আপনার ইমেইল পরীক্ষা করুন", "Check your email")}
          description={
            locale === "bn" ? (
              <>
                আমরা <span className="font-semibold text-foreground">{sentTo}</span> ঠিকানায় একটি নিশ্চিতকরণ লিঙ্ক পাঠিয়েছি। অ্যাকাউন্ট তৈরি সম্পন্ন করতে সেটি খুলুন।
              </>
            ) : (
              <>
                We sent a confirmation link to <span className="font-semibold text-foreground">{sentTo}</span>. Open it to finish creating your account.
              </>
            )
          }
        />
        <Button
          variant="outline"
          block
          loading={resending}
          onClick={async () => {
            setResending(true);
            try {
              await api().auth.resendVerification(sentTo);
              toast.success({ title: pick(locale, "আরেকটি লিঙ্ক পাঠানো হয়েছে", "Sent another link") });
            } catch (e) {
              toast.error({ title: errorMessage(e, locale) });
            } finally {
              setResending(false);
            }
          }}
        >
          {pick(locale, "ইমেইল আবার পাঠান", "Resend email")}
        </Button>
        <p className="mt-4 text-sm text-muted-foreground">
          {pick(locale, "ভুল ঠিকানা?", "Wrong address?")}{" "}
          <button type="button" className="font-semibold text-link hover:underline" onClick={() => setSentTo(null)}>
            {pick(locale, "আবার শুরু করুন", "Start again")}
          </button>
        </p>
      </div>
    );
  }

  const errs = form.formState.errors;
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <AuthHeading
        title={pick(locale, "আপনার অ্যাকাউন্ট তৈরি করুন", "Create your account")}
        description={pick(locale, "আপনার অগ্রগতি, নোট এবং সার্টিফিকেট এক জায়গায় সংরক্ষণ করুন।", "Keep your progress, notes and certificates in one place.")}
      />
      {error ? <FormAlert>{error}</FormAlert> : null}
      {closed ? (
        <FormAlert tone="info">
          {pick(locale, "নতুন নিবন্ধন এখন বন্ধ রয়েছে।", "Sign-ups are closed right now.")}
        </FormAlert>
      ) : null}
      <div className="space-y-4">
        <Field label={pick(locale, "ইমেইল", "Email")} htmlFor="email" error={errs.email?.message}>
          <Input id="email" type="email" autoComplete="email" autoFocus aria-invalid={!!errs.email || undefined} {...form.register("email")} />
        </Field>
        <Field
          label={pick(locale, "নাম", "Name")}
          htmlFor="displayName"
          hint={pick(
            locale,
            "ইন্সট্রাক্টর এবং আপনার রিভিউতে দেখানো হবে। সার্টিফিকেটের জন্য পরে আলাদা নাম সেট করতে পারবেন।",
            "Shown to instructors and on your reviews. You can set a separate name for certificates later.",
          )}
          error={errs.displayName?.message}
        >
          <Input id="displayName" autoComplete="name" aria-invalid={!!errs.displayName || undefined} {...form.register("displayName")} />
        </Field>
        <Field
          label={pick(locale, "ইউজারনেম", "Username")}
          htmlFor="username"
          hint={pick(locale, "অক্ষর, সংখ্যা ও হাইফেন। সাইন ইন করতে ব্যবহৃত হবে।", "Letters, digits and hyphens. Used to sign in.")}
          error={errs.username?.message}
        >
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-subtle-foreground">@</span>
            <Input id="username" autoComplete="username" className="pl-7" aria-invalid={!!errs.username || undefined} {...form.register("username")} />
          </div>
        </Field>
        <Field label={pick(locale, "পাসওয়ার্ড", "Password")} htmlFor="password" error={errs.password?.message}>
          <PasswordInput id="password" autoComplete="new-password" aria-invalid={!!errs.password || undefined} {...form.register("password")} />
          {!errs.password ? <StrengthMeter value={password} /> : null}
        </Field>
      </div>
      <Button type="submit" block size="lg" className="mt-6" loading={form.formState.isSubmitting} data-testid="signup-submit">
        {pick(locale, "অ্যাকাউন্ট তৈরি করুন", "Create account")}
      </Button>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        {pick(locale, "ইতিমধ্যেই অ্যাকাউন্ট আছে?", "Already have an account?")}{" "}
        <Link href={next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-semibold text-link hover:underline">
          {pick(locale, "সাইন ইন", "Sign in")}
        </Link>
      </p>
    </form>
  );
}
