"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2 } from "lucide-react";
import { Button, Field } from "@open-lms/ui";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { pick, useLocale } from "@/lib/i18n";
import { AuthHeading, FormAlert } from "./auth-shell";
import { PasswordInput, StrengthMeter } from "./password-input";

export function ResetPassword() {
  const { locale } = useLocale();
  const token = useSearchParams().get("token") ?? "";
  const schema = useMemo(
    () =>
      z
        .object({
          password: z
            .string()
            .min(10, pick(locale, "কমপক্ষে ১০ অক্ষর ব্যবহার করুন", "Use at least 10 characters"))
            .max(128),
          confirm: z.string(),
        })
        .refine((v) => v.password === v.confirm, {
          path: ["confirm"],
          message: pick(locale, "পাসওয়ার্ড দুটি মিলছে না", "The passwords do not match"),
        }),
    [locale],
  );
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(
    token ? null : pick(locale, "এই লিঙ্কে টোকেন নেই। নতুন একটি অনুরোধ করুন।", "This link is missing its token. Request a new one."),
  );
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { password: "", confirm: "" } });
  const pw = form.watch("password");

  if (done) {
    return (
      <div className="text-center" data-testid="reset-done">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-success-soft text-success-soft-foreground">
          <CheckCircle2 className="size-6" />
        </div>
        <AuthHeading
          title={pick(locale, "পাসওয়ার্ড আপডেট হয়েছে", "Password updated")}
          description={pick(
            locale,
            "আপনি এখন নতুন পাসওয়ার্ড দিয়ে সাইন ইন করতে পারবেন। অন্য সেশনগুলো সাইন আউট করা হয়েছে।",
            "You can now sign in with your new password. Other sessions were signed out.",
          )}
        />
        <Button asChild block size="lg">
          <Link href="/login">{pick(locale, "সাইন ইন", "Sign in")}</Link>
        </Button>
      </div>
    );
  }
  const errs = form.formState.errors;
  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(async (v) => {
        setError(null);
        try {
          await api().auth.resetPassword(token, v.password);
          setDone(true);
        } catch (e) {
          setError(errorMessage(e, locale));
        }
      })}
    >
      <AuthHeading title={pick(locale, "নতুন পাসওয়ার্ড বেছে নিন", "Choose a new password")} />
      {error ? (
        <FormAlert>
          {error}{" "}
          <Link href="/forgot-password" className="font-semibold underline">
            {pick(locale, "নতুন লিঙ্কের অনুরোধ করুন", "Request a new link")}
          </Link>
        </FormAlert>
      ) : null}
      <div className="space-y-4">
        <Field label={pick(locale, "নতুন পাসওয়ার্ড", "New password")} htmlFor="password" error={errs.password?.message}>
          <PasswordInput id="password" autoComplete="new-password" autoFocus {...form.register("password")} />
          {!errs.password ? <StrengthMeter value={pw} /> : null}
        </Field>
        <Field label={pick(locale, "পাসওয়ার্ড নিশ্চিত করুন", "Confirm password")} htmlFor="confirm" error={errs.confirm?.message}>
          <PasswordInput id="confirm" autoComplete="new-password" {...form.register("confirm")} />
        </Field>
      </div>
      <Button type="submit" block size="lg" className="mt-6" disabled={!token} loading={form.formState.isSubmitting} data-testid="reset-submit">
        {pick(locale, "পাসওয়ার্ড আপডেট করুন", "Update password")}
      </Button>
    </form>
  );
}
