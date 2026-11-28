"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowLeft,
  Braces,
  Code2,
  Cpu,
  Database,
  GitBranch,
  Globe,
  Layers,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { isApiError } from "@open-lms/api-client";
import { Button, Field, Input, toast } from "@open-lms/ui";
import {
  AnimatedForm,
  Ripple,
  TechOrbitDisplay,
  type OrbitIconConfig,
} from "@/components/blocks/modern-animated-sign-in";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { api } from "@/lib/api";
import { useAuth, type SecondFactor } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { safeNext } from "@/lib/navigation";
import { AuthHeading, FormAlert } from "./auth-shell";

const schema = z.object({
  login: z.string().trim().min(3, "Enter your email or username"),
  password: z.string().min(1, "Enter your password"),
});
type Values = z.infer<typeof schema>;

/** Shortest recovery code worth sending (the API decides what is valid). */
const RECOVERY_MIN = 6;

/** Login-specific copy: throttling is about attempts, not a locked account. */
export function loginErrorMessage(e: unknown): string {
  if (isApiError(e) && e.code === "RATE_LIMITED") return "Too many attempts. Try again in a few minutes.";
  if (isApiError(e) && e.code === "INVALID_RECOVERY_CODE") return "That recovery code did not work. Check it and try again, or use your authenticator app.";
  return errorMessage(e);
}

const ORBIT_ICONS: OrbitIconConfig[] = [
  {
    component: () => <Code2 className="size-5 text-sky-500" />,
    className: "size-[34px] border-none bg-transparent",
    duration: 20,
    delay: 20,
    radius: 100,
    path: false,
    reverse: false,
  },
  {
    component: () => <Braces className="size-5 text-indigo-500" />,
    className: "size-[34px] border-none bg-transparent",
    duration: 20,
    delay: 10,
    radius: 100,
    path: false,
    reverse: false,
  },
  {
    component: () => <Terminal className="size-7 text-emerald-500" />,
    className: "size-[48px] border-none bg-transparent",
    radius: 155,
    duration: 22,
    delay: 20,
    path: false,
    reverse: true,
  },
  {
    component: () => <Layers className="size-7 text-cyan-500" />,
    className: "size-[48px] border-none bg-transparent",
    radius: 155,
    duration: 22,
    delay: 10,
    path: false,
    reverse: true,
  },
  {
    component: () => <Database className="size-7 text-amber-500" />,
    className: "size-[48px] border-none bg-transparent",
    radius: 215,
    duration: 24,
    path: false,
    reverse: false,
  },
  {
    component: () => <Cpu className="size-7 text-violet-500" />,
    className: "size-[48px] border-none bg-transparent",
    radius: 215,
    duration: 24,
    delay: 12,
    path: false,
    reverse: false,
  },
  {
    component: () => <Globe className="size-7 text-blue-500" />,
    className: "size-[50px] border-none bg-transparent",
    radius: 270,
    duration: 26,
    path: false,
    reverse: true,
  },
  {
    component: () => <GitBranch className="size-7 text-orange-500" />,
    className: "size-[50px] border-none bg-transparent",
    radius: 270,
    duration: 26,
    delay: 13,
    path: false,
    reverse: true,
  },
];

export function LoginForm() {
  const { login, status } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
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
      setError({ code: isApiError(e) ? e.code : "ERROR", message: loginErrorMessage(e) });
      if (isApiError(e) && (e.code === "INVALID_TOTP" || e.code === "INVALID_RECOVERY_CODE")) setCode("");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    const value = form.getValues("login");
    if (!value.includes("@")) {
      toast.info({ title: "Enter your email address above to resend the link." });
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
          title="Two-factor authentication"
          description={useRecovery ? "Enter one of the recovery codes you saved. Each code works once." : "Enter the 6 digit code from your authenticator app."}
        />
        {error ? <FormAlert>{error.message}</FormAlert> : null}
        {useRecovery ? (
          <Field label="Recovery code" htmlFor="recovery-code">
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
          <Field label="Authentication code" htmlFor="totp">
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
          {useRecovery ? "Use your authenticator app" : "Use a recovery code"}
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
          Verify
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
          <ArrowLeft /> Back
        </Button>
      </form>
    ) : (
      <AnimatedForm
        header="Welcome back"
        subHeader="Sign in to pick up your courses where you left off."
        googleLogin="Login with Google"
        onGoogleLogin={() =>
          toast.info({
            title: "Google sign-in is coming soon. Please sign in with your email and password.",
          })
        }
        fields={[
          {
            id: "login",
            label: "Email or username",
            required: true,
            type: "text",
            placeholder: "Enter your email or username",
            value: loginValue,
            autoComplete: "username",
            autoFocus: true,
            error: errs.login?.message,
            onChange: (e) => form.setValue("login", e.target.value, { shouldValidate: form.formState.isSubmitted }),
          },
          {
            id: "password",
            label: "Password",
            required: true,
            type: "password",
            placeholder: "Enter your password",
            value: passwordValue,
            autoComplete: "current-password",
            error: errs.password?.message,
            onChange: (e) => form.setValue("password", e.target.value, { shouldValidate: form.formState.isSubmitted }),
          },
        ]}
        submitButton="Sign in"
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
                    "If that address has an account, a new link is on its way."
                  ) : (
                    <button type="button" onClick={() => void resend()} className="font-semibold underline">
                      Resend the verification email
                    </button>
                  )}
                </span>
              ) : null}
            </FormAlert>
          ) : null
        }
        extraLink={
          <Link href="/forgot-password" className="text-sm font-medium text-link hover:underline">
            Forgot password?
          </Link>
        }
        footerSlot={
          <p className="mt-5 text-center text-sm text-muted-foreground">
            New here?{" "}
            <Link
              href={next !== "/" ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}
              className="font-semibold text-link hover:underline"
            >
              Create an account
            </Link>
          </p>
        }
      />
    );

  return (
    <section className="flex min-h-dvh w-full bg-background max-lg:justify-center">
      {/* Left Side */}
      <div className="relative flex w-1/2 flex-col justify-center overflow-hidden border-r border-border max-lg:hidden">
        <div className="absolute left-8 top-6 z-20">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-foreground hover:opacity-80">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/crackncode-logo.png"
              alt="CrackNCode Academy"
              className="h-9 w-auto object-contain dark:brightness-0 dark:invert"
            />
          </Link>
        </div>
        <Ripple mainCircleSize={100} />
        <TechOrbitDisplay iconsArray={ORBIT_ICONS} text="CrackNCode" />
      </div>

      {/* Right Side */}
      <div className="relative flex min-h-dvh w-1/2 flex-col justify-center px-6 py-10 max-lg:w-full max-lg:px-[8%]">
        <div className="absolute right-6 top-6 flex items-center gap-3">
          <ThemeToggle />
        </div>
        {rightPanel}
      </div>
    </section>
  );
}
