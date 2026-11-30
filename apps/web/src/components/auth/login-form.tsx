"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { isApiError } from "@open-lms/api-client";
import { Button, Field, Input, toast } from "@open-lms/ui";
import { AnimatedForm } from "@/components/blocks/modern-animated-sign-in";
import { LocaleToggle } from "@/components/shell/locale-toggle";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { api } from "@/lib/api";
import { useAuth, type SecondFactor } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { getActiveLocale, pick, useLocale, type Locale } from "@/lib/i18n";
import { safeNext } from "@/lib/navigation";
import { AuthHeading, FormAlert } from "./auth-shell";
import { Wordmark } from "@/components/common/wordmark";
import { LoginBrandShowcase } from "./login-brand-showcase";

type Values = { login: string; password: string };

/** Shortest recovery code worth sending (the API decides what is valid). */
const RECOVERY_MIN = 6;

/** Login-specific copy: throttling is about attempts, not a locked account. */
export function loginErrorMessage(e: unknown, locale?: Locale): string {
  const activeLocale = locale ?? getActiveLocale();
  if (isApiError(e) && e.code === "RATE_LIMITED") {
    return pick(
      activeLocale,
      "অনেকবার চেষ্টা করা হয়েছে। কয়েক মিনিট পর আবার চেষ্টা করুন।",
      "Too many attempts. Try again in a few minutes.",
    );
  }
  if (isApiError(e) && e.code === "INVALID_RECOVERY_CODE") {
    return pick(
      activeLocale,
      "রিকভারি কোডটি কাজ করেনি। পরীক্ষা করে আবার দিন, অথবা অথেন্টিকেটর অ্যাপ ব্যবহার করুন।",
      "That recovery code did not work. Check it and try again, or use your authenticator app.",
    );
  }
  return errorMessage(e, activeLocale);
}

export function LoginForm() {
  const { login, status } = useAuth();
  const { locale } = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const schema = useMemo(
    () =>
      z.object({
        login: z.string().trim().min(3, pick(locale, "আপনার ইমেইল বা ইউজারনেম দিন", "Enter your email or username")),
        password: z.string().min(1, pick(locale, "আপনার পাসওয়ার্ড দিন", "Enter your password")),
      }),
    [locale],
  );
  const [step, setStep] = useState<"password" | "totp">("password");
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { login: "", password: "" } });

  useEffect(() => {
    if (status === "signed-in") router.replace(next);
  }, [status, next, router]);

  const attempt = async (values: Values, second?: SecondFactor) => {
    setBusy(true);
    setError(null);
    try {
      const r = await login(values.login, values.password, second);
      if (!r.ok) {
        setStep("totp");
        return;
      }
      router.replace(next);
    } catch (e) {
      setError({ code: isApiError(e) ? e.code : "ERROR", message: loginErrorMessage(e, locale) });
      if (isApiError(e) && (e.code === "INVALID_TOTP" || e.code === "INVALID_RECOVERY_CODE")) setCode("");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    const value = form.getValues("login");
    if (!value.includes("@")) {
      toast.info({ title: pick(locale, "লিঙ্কটি আবার পাঠাতে উপরে আপনার ইমেইল দিন।", "Enter your email address above to resend the link.") });
      return;
    }
    try {
      await api().auth.resendVerification(value.trim().toLowerCase());
    } catch {
      /* the endpoint answers 202 either way; stay quiet */
    }
    setResent(true);
  };

  const loginValue = form.watch("login");
  const passwordValue = form.watch("password");
  const errs = form.formState.errors;

  const rightPanel =
    step === "totp" ? (
      <form
        className="mx-auto w-96 max-w-full"
        onSubmit={(e) => {
          e.preventDefault();
          const ready = useRecovery ? code.trim().length >= RECOVERY_MIN : code.length >= 6;
          if (ready) void attempt(form.getValues(), useRecovery ? { recoveryCode: code.trim() } : code);
        }}
        noValidate
      >
        <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
          <ShieldCheck className="size-5" />
        </div>
        <AuthHeading
          title={pick(locale, "টু-ফ্যাক্টর যাচাইকরণ", "Two-factor authentication")}
          description={
            useRecovery
              ? pick(locale, "আপনার সংরক্ষিত রিকভারি কোডগুলোর একটি দিন। প্রতিটি কোড একবারই কাজ করে।", "Enter one of the recovery codes you saved. Each code works once.")
              : pick(locale, "আপনার অথেন্টিকেটর অ্যাপ থেকে ৬ সংখ্যার কোডটি দিন।", "Enter the 6 digit code from your authenticator app.")
          }
        />
        {error ? <FormAlert>{error.message}</FormAlert> : null}
        {useRecovery ? (
          <Field label={pick(locale, "রিকভারি কোড", "Recovery code")} htmlFor="recovery-code">
            <Input
              id="recovery-code"
              data-testid="recovery-code-input"
              autoComplete="one-time-code"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              maxLength={64}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="text-center font-mono tracking-wider"
              aria-invalid={error?.code === "INVALID_RECOVERY_CODE" || error?.code === "INVALID_TOTP" || undefined}
            />
          </Field>
        ) : (
          <Field label={pick(locale, "অথেন্টিকেশন কোড", "Authentication code")} htmlFor="totp">
            <Input
              id="totp"
              data-testid="totp-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="text-center text-lg tracking-[0.4em]"
              aria-invalid={error?.code === "INVALID_TOTP" || undefined}
            />
          </Field>
        )}
        <button
          type="button"
          className="mt-2 text-sm font-medium text-link hover:underline"
          data-testid="recovery-toggle"
          onClick={() => {
            setUseRecovery((v) => !v);
            setCode("");
            setError(null);
          }}
        >
          {useRecovery ? pick(locale, "অথেন্টিকেটর অ্যাপ ব্যবহার করুন", "Use your authenticator app") : pick(locale, "রিকভারি কোড ব্যবহার করুন", "Use a recovery code")}
        </button>
        <Button
          type="submit"
          block
          size="lg"
          className="mt-5"
          loading={busy}
          disabled={useRecovery ? code.trim().length < RECOVERY_MIN : code.length < 6}
          data-testid="login-submit"
        >
          {pick(locale, "যাচাই করুন", "Verify")}
        </Button>
        <Button
          variant="ghost"
          block
          className="mt-2"
          onClick={() => {
            setStep("password");
            setUseRecovery(false);
            setCode("");
            setError(null);
          }}
        >
          <ArrowLeft /> {pick(locale, "পেছনে যান", "Back")}
        </Button>
      </form>
    ) : (
      <AnimatedForm
        header={pick(locale, "স্বাগতম", "Welcome back")}
        subHeader={pick(locale, "যেখান থেকে শেষ করেছিলেন সেখান থেকে কোর্স শুরু করতে সাইন ইন করুন।", "Sign in to pick up your courses where you left off.")}
        googleLogin={pick(locale, "Google দিয়ে লগইন করুন", "Login with Google")}
        onGoogleLogin={() =>
          toast.info({
            title: pick(locale, "Google সাইন-ইন শীঘ্রই আসছে। অনুগ্রহ করে ইমেইল ও পাসওয়ার্ড দিয়ে সাইন ইন করুন।", "Google sign-in is coming soon. Please sign in with your email and password."),
          })
        }
        fields={[
          {
            id: "login",
            label: pick(locale, "ইমেইল বা ইউজারনেম", "Email or username"),
            required: true,
            type: "text",
            placeholder: pick(locale, "আপনার ইমেইল বা ইউজারনেম দিন", "Enter your email or username"),
            value: loginValue,
            autoComplete: "username",
            autoFocus: true,
            error: errs.login?.message,
            onChange: (e) => form.setValue("login", e.target.value, { shouldValidate: form.formState.isSubmitted }),
          },
          {
            id: "password",
            label: pick(locale, "পাসওয়ার্ড", "Password"),
            required: true,
            type: "password",
            placeholder: pick(locale, "আপনার পাসওয়ার্ড দিন", "Enter your password"),
            value: passwordValue,
            autoComplete: "current-password",
            error: errs.password?.message,
            onChange: (e) => form.setValue("password", e.target.value, { shouldValidate: form.formState.isSubmitted }),
          },
        ]}
        submitButton={pick(locale, "সাইন ইন", "Sign in")}
        submitTestId="login-submit"
        isSubmitting={busy}
        onSubmit={form.handleSubmit((v) => attempt(v))}
        errorField={
          error ? (
            <FormAlert>
              {error.message}
              {error.code === "EMAIL_NOT_VERIFIED" ? (
                <span className="mt-1 block">
                  {resent ? (
                    pick(locale, "এই ঠিকানায় অ্যাকাউন্ট থাকলে নতুন লিঙ্ক পাঠানো হয়েছে।", "If that address has an account, a new link is on its way.")
                  ) : (
                    <button type="button" onClick={() => void resend()} className="font-semibold underline">
                      {pick(locale, "যাচাইকরণ ইমেইল আবার পাঠান", "Resend the verification email")}
                    </button>
                  )}
                </span>
              ) : null}
            </FormAlert>
          ) : null
        }
        extraLink={
          <Link href="/forgot-password" className="text-sm font-medium text-link hover:underline">
            {pick(locale, "পাসওয়ার্ড ভুলে গেছেন?", "Forgot password?")}
          </Link>
        }
        footerSlot={
          <p className="mt-5 text-center text-sm text-muted-foreground">
            {pick(locale, "নতুন ব্যবহারকারী?", "New here?")}{" "}
            <Link
              href={next !== "/" ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}
              className="font-semibold text-link hover:underline"
            >
              {pick(locale, "অ্যাকাউন্ট তৈরি করুন", "Create an account")}
            </Link>
          </p>
        }
      />
    );

  return (
    <section className="flex min-h-dvh w-full bg-background max-lg:justify-center">
      {/* Left Side */}
      <LoginBrandShowcase />

      {/* Right Side */}
      <div className="flex min-h-dvh w-1/2 flex-col px-6 py-6 max-lg:w-full max-lg:px-[8%]">
        <div className="flex items-center justify-between gap-3">
          <Wordmark className="lg:hidden" />
          <div className="ml-auto flex items-center gap-3">
            <Link href="/courses" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
              {pick(locale, "কোর্স দেখুন →", "Browse courses →")}
            </Link>
            <LocaleToggle />
            <ThemeToggle />
          </div>
        </div>
        <div className="my-auto py-8">{rightPanel}</div>
      </div>
    </section>
  );
}
