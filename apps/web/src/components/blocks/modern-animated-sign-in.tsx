"use client";

import {
  memo,
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  motion,
  useAnimation,
  useInView,
  useMotionTemplate,
  useMotionValue,
} from "motion/react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

// ==================== Input Component ====================

const Input = memo(
  forwardRef(function Input(
    { className, type, ...props }: React.InputHTMLAttributes<HTMLInputElement>,
    ref: React.ForwardedRef<HTMLInputElement>
  ) {
    const radius = 100;
    const [visible, setVisible] = useState(false);

    const mouseX = useMotionValue(0);
    const mouseY = useMotionValue(0);

    function handleMouseMove({
      currentTarget,
      clientX,
      clientY,
    }: React.MouseEvent<HTMLDivElement>) {
      const { left, top } = currentTarget.getBoundingClientRect();
      mouseX.set(clientX - left);
      mouseY.set(clientY - top);
    }

    return (
      <motion.div
        style={{
          background: useMotionTemplate`
            radial-gradient(
              ${visible ? radius + "px" : "0px"} circle at ${mouseX}px ${mouseY}px,
              hsl(var(--primary) / 0.35),
              transparent 80%
            )
          `,
        }}
        onMouseMove={handleMouseMove}
        onMouseEnter={() => setVisible(true)}
        onMouseLeave={() => setVisible(false)}
        className="group/input rounded-lg p-[2px] transition duration-300"
      >
        <input
          type={type}
          className={cn(
            "flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-sm transition duration-200 file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-subtle-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:ring-danger disabled:cursor-not-allowed disabled:opacity-50",
            className
          )}
          ref={ref}
          {...props}
        />
      </motion.div>
    );
  })
);

Input.displayName = "Input";

// ==================== BoxReveal Component ====================

type BoxRevealProps = {
  children: ReactNode;
  width?: string;
  boxColor?: string;
  duration?: number;
  overflow?: string;
  position?: string;
  className?: string;
};

const BoxReveal = memo(function BoxReveal({
  children,
  width = "fit-content",
  boxColor,
  duration,
  overflow = "hidden",
  position = "relative",
  className,
}: BoxRevealProps) {
  const mainControls = useAnimation();
  const slideControls = useAnimation();
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true });

  useEffect(() => {
    if (isInView) {
      void slideControls.start("visible");
      void mainControls.start("visible");
    } else {
      void slideControls.start("hidden");
      void mainControls.start("hidden");
    }
  }, [isInView, mainControls, slideControls]);

  return (
    <section
      ref={ref}
      style={{
        position: position as "relative" | "absolute" | "fixed" | "sticky" | "static",
        width,
        overflow,
      }}
      className={className}
    >
      <motion.div
        variants={{
          hidden: { opacity: 0, y: 75 },
          visible: { opacity: 1, y: 0 },
        }}
        initial="hidden"
        animate={mainControls}
        transition={{ duration: duration ?? 0.5, delay: 0.25 }}
      >
        {children}
      </motion.div>
      <motion.div
        variants={{ hidden: { left: 0 }, visible: { left: "100%" } }}
        initial="hidden"
        animate={slideControls}
        transition={{ duration: duration ?? 0.5, ease: "easeIn" }}
        style={{
          position: "absolute",
          top: 4,
          bottom: 4,
          left: 0,
          right: 0,
          zIndex: 20,
          background: boxColor ?? "hsl(var(--primary))",
          borderRadius: 4,
        }}
      />
    </section>
  );
});

// ==================== Ripple Component ====================

type RippleProps = {
  mainCircleSize?: number;
  mainCircleOpacity?: number;
  numCircles?: number;
  className?: string;
};

const Ripple = memo(function Ripple({
  mainCircleSize = 210,
  mainCircleOpacity = 0.24,
  numCircles = 11,
  className = "",
}: RippleProps) {
  return (
    <section
      className={cn(
        "pointer-events-none absolute inset-0 flex items-center justify-center bg-ground-2/60 [mask-image:linear-gradient(to_bottom,black,transparent)]",
        className
      )}
    >
      {Array.from({ length: numCircles }, (_, i) => {
        const size = mainCircleSize + i * 70;
        const opacity = Math.max(0.03, mainCircleOpacity - i * 0.02);
        const animationDelay = `${i * 0.06}s`;
        const borderStyle = i === numCircles - 1 ? "dashed" : "solid";

        return (
          <span
            key={i}
            className="animate-ripple absolute rounded-full border border-foreground/20 bg-foreground/10"
            style={{
              width: `${size}px`,
              height: `${size}px`,
              opacity,
              animationDelay,
              borderStyle,
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
            }}
          />
        );
      })}
    </section>
  );
});

// ==================== OrbitingCircles Component ====================

type OrbitingCirclesProps = {
  className?: string;
  children: ReactNode;
  reverse?: boolean;
  duration?: number;
  delay?: number;
  radius?: number;
  path?: boolean;
};

const OrbitingCircles = memo(function OrbitingCircles({
  className,
  children,
  reverse = false,
  duration = 20,
  delay = 10,
  radius = 50,
  path = true,
}: OrbitingCirclesProps) {
  return (
    <>
      {path && (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          version="1.1"
          className="pointer-events-none absolute inset-0 size-full"
        >
          <circle
            className="stroke-border stroke-1"
            cx="50%"
            cy="50%"
            r={radius}
            fill="none"
          />
        </svg>
      )}
      <section
        style={
          {
            "--duration": duration,
            "--radius": radius,
            "--delay": -delay,
          } as React.CSSProperties
        }
        className={cn(
          "animate-orbit absolute flex size-full transform-gpu items-center justify-center rounded-full border border-border bg-card/80 shadow-sm [animation-delay:calc(var(--delay)*1000ms)]",
          { "[animation-direction:reverse]": reverse },
          className
        )}
      >
        {children}
      </section>
    </>
  );
});

// ==================== TechOrbitDisplay Component ====================

export type OrbitIconConfig = {
  className?: string;
  duration?: number;
  delay?: number;
  radius?: number;
  path?: boolean;
  reverse?: boolean;
  component: () => ReactNode;
};

type TechnologyOrbitDisplayProps = {
  iconsArray: OrbitIconConfig[];
  text?: string;
};

const TechOrbitDisplay = memo(function TechOrbitDisplay({
  iconsArray,
  text = "CrackNCode",
}: TechnologyOrbitDisplayProps) {
  return (
    <section className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-lg">
      <span className="pointer-events-none whitespace-pre-wrap bg-gradient-to-b from-foreground to-muted-foreground/60 bg-clip-text text-center text-6xl font-semibold leading-none text-transparent xl:text-7xl">
        {text}
      </span>

      {iconsArray.map((icon, index) => (
        <OrbitingCircles
          key={index}
          className={icon.className}
          duration={icon.duration}
          delay={icon.delay}
          radius={icon.radius}
          path={icon.path}
          reverse={icon.reverse}
        >
          {icon.component()}
        </OrbitingCircles>
      ))}
    </section>
  );
});

// ==================== AnimatedForm Component ====================

export type AnimatedField = {
  id?: string;
  label: string;
  required?: boolean;
  type: "text" | "email" | "password";
  placeholder?: string;
  value?: string;
  autoComplete?: string;
  autoFocus?: boolean;
  error?: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

type AnimatedFormProps = {
  header: string;
  subHeader?: string;
  fields: AnimatedField[];
  submitButton: string;
  submitTestId?: string;
  isSubmitting?: boolean;
  textVariantButton?: string;
  errorField?: ReactNode;
  fieldPerRow?: number;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  googleLogin?: string;
  onGoogleLogin?: () => void;
  goTo?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  extraLink?: ReactNode;
  footerSlot?: ReactNode;
};

function GoogleIcon() {
  return (
    <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.2-1.5 3.6-5.4 3.6-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.8 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.5 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12S6.6 21.8 12 21.8c6.9 0 9.5-4.8 9.5-7.3 0-.5-.1-.9-.1-1.3H12z"
      />
      <path
        fill="#34A853"
        d="M3.3 7.3l3.2 2.3C7.4 7.5 9.5 6.1 12 6.1c1.8 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.5 2.2 12 2.2 8.2 2.2 4.9 4.4 3.3 7.3z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.8c2.4 0 4.5-.8 6-2.2l-2.9-2.4c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8l-3.2 2.5c1.6 3 4.8 5 8.3 5z"
      />
      <path
        fill="#4285F4"
        d="M21.5 14.5c.1-.5.1-1 .1-1.5s0-.9-.1-1.3H12v3.9h5.4c-.3 1.4-1.1 2.4-2.3 3.1l2.9 2.4c1.7-1.6 2.7-3.9 3.5-6.6z"
      />
    </svg>
  );
}

const AnimatedForm = memo(function AnimatedForm({
  header,
  subHeader,
  fields,
  submitButton,
  submitTestId,
  isSubmitting = false,
  textVariantButton,
  errorField,
  fieldPerRow = 1,
  onSubmit,
  googleLogin,
  onGoogleLogin,
  goTo,
  extraLink,
  footerSlot,
}: AnimatedFormProps) {
  const [visible, setVisible] = useState(false);

  return (
    <section className="mx-auto flex w-96 max-w-full flex-col gap-4 max-md:w-full">
      <BoxReveal boxColor="var(--skeleton)" duration={0.3}>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
          {header}
        </h1>
      </BoxReveal>

      {subHeader && (
        <BoxReveal boxColor="var(--skeleton)" duration={0.3} className="pb-1">
          <p className="max-w-sm text-sm text-muted-foreground">
            {subHeader}
          </p>
        </BoxReveal>
      )}

      {googleLogin && (
        <>
          <BoxReveal
            boxColor="var(--skeleton)"
            duration={0.3}
            overflow="visible"
            width="100%"
          >
            <button
              className="group/btn relative h-10 w-full rounded-md border border-border bg-card font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              type="button"
              onClick={onGoogleLogin}
            >
              <span className="flex h-full w-full items-center justify-center gap-3 text-sm">
                <GoogleIcon />
                {googleLogin}
              </span>
              <BottomGradient />
            </button>
          </BoxReveal>

          <BoxReveal boxColor="var(--skeleton)" duration={0.3} width="100%">
            <section className="flex items-center gap-4">
              <hr className="flex-1 border-0 border-t border-dashed border-border" />
              <p className="text-sm text-muted-foreground">or</p>
              <hr className="flex-1 border-0 border-t border-dashed border-border" />
            </section>
          </BoxReveal>
        </>
      )}

      {errorField && (
        <BoxReveal width="100%" boxColor="var(--skeleton)" duration={0.3}>
          {errorField}
        </BoxReveal>
      )}

      <form onSubmit={onSubmit} noValidate>
        <section
          className={cn(
            "mb-2 grid grid-cols-1 gap-2",
            fieldPerRow === 2 && "md:grid-cols-2",
            fieldPerRow === 3 && "md:grid-cols-3",
          )}
        >
          {fields.map((field) => {
            const fieldId = field.id ?? field.label;
            return (
              <section key={fieldId} className="flex flex-col gap-1.5">
                <BoxReveal boxColor="var(--skeleton)" duration={0.3}>
                  <div className="flex items-center gap-1">
                    <Label htmlFor={fieldId}>{field.label}</Label>
                    {field.required !== false && (
                      <span className="text-sm font-medium text-danger" aria-hidden="true">*</span>
                    )}
                  </div>
                </BoxReveal>

                <BoxReveal
                  width="100%"
                  boxColor="var(--skeleton)"
                  duration={0.3}
                  className="flex w-full flex-col space-y-1"
                >
                  <section className="relative">
                    <Input
                      type={
                        field.type === "password"
                          ? visible
                            ? "text"
                            : "password"
                          : field.type
                      }
                      id={fieldId}
                      value={field.value}
                      placeholder={field.placeholder}
                      autoComplete={field.autoComplete}
                      autoFocus={field.autoFocus}
                      aria-invalid={!!field.error || undefined}
                      className={field.type === "password" ? "pr-10" : undefined}
                      onChange={field.onChange}
                    />

                    {field.type === "password" && (
                      <button
                        type="button"
                        aria-label={visible ? "Hide password" : "Show password"}
                        onClick={() => setVisible((v) => !v)}
                        className="absolute inset-y-0 right-0 flex items-center pr-3 text-sm text-subtle-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:text-foreground"
                      >
                        {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      </button>
                    )}
                  </section>

                  <section className="min-h-4">
                    {field.error && (
                      <p role="alert" className="text-xs text-danger">{field.error}</p>
                    )}
                  </section>
                </BoxReveal>
              </section>
            );
          })}
        </section>

        {extraLink && <div className="mb-4 text-right">{extraLink}</div>}

        <BoxReveal
          width="100%"
          boxColor="var(--skeleton)"
          duration={0.3}
          overflow="visible"
        >
          <button
            className="group/btn relative block h-10 w-full rounded-md bg-primary font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60"
            type="submit"
            disabled={isSubmitting}
            data-testid={submitTestId}
          >
            {isSubmitting ? "Signing in..." : `${submitButton} →`}
            <BottomGradient />
          </button>
        </BoxReveal>

        {textVariantButton && goTo && (
          <BoxReveal boxColor="var(--skeleton)" duration={0.3}>
            <section className="mt-4 text-center">
              <button
                type="button"
                className="rounded-sm text-sm font-medium text-link transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={goTo}
              >
                {textVariantButton}
              </button>
            </section>
          </BoxReveal>
        )}

        {footerSlot}
      </form>
    </section>
  );
});

const BottomGradient = () => {
  return (
    <>
      <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-gradient-to-r from-transparent via-primary to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
      <span className="absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-gradient-to-r from-transparent via-primary/70 to-transparent opacity-0 blur-sm transition duration-500 group-hover/btn:opacity-100" />
    </>
  );
};

// ==================== Label Component ====================

interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  htmlFor?: string;
}

const Label = memo(function Label({ className, ...props }: LabelProps) {
  return (
    <label
      className={cn(
        "text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70",
        className
      )}
      {...props}
    />
  );
});

export {
  Input,
  BoxReveal,
  Ripple,
  OrbitingCircles,
  TechOrbitDisplay,
  AnimatedForm,
  Label,
  BottomGradient,
};
