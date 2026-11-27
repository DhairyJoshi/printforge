"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Mail } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AUTH_BROADCAST_CHANNEL,
  buildLoginRoute,
  buildSignupCallbackUrl,
  buildSignupRoute,
  buildVerifyEmailRoute,
  normalizeAuthNextPath,
} from "@/lib/auth/redirects";

interface AuthFormProps {
  mode: "login" | "signup";
  nextPath?: string;
  verified?: boolean;
  initialEmail?: string;
  initialError?: string;
}

const INITIAL_ERROR_MESSAGES: Record<string, string> = {
  verification_failed:
    "That verification link is invalid or expired. Sign in or request a new link.",
  auth_callback_failed:
    "Authentication link could not be verified. Please try signing in again.",
};

interface TestimonialItem {
  quote: string;
  author: string;
  role: string;
  avatarSrc: string;
}

const TESTIMONIAL_INTERVAL_MS = 5000;

const TESTIMONIALS: TestimonialItem[] = [
  {
    quote:
      "Switched our entire marathon bib and vinyl signage workflow here. 300 DPI proofs and variable-data runs just work.",
    author: "Rohan Mehta",
    role: "Race Director, Mumbai Trail Series",
    avatarSrc: "/testimonials/rohan.jpg",
  },
  {
    quote:
      "Cut proof turnaround from three days to fifteen minutes. Our team approves dielines and reorders packaging in two clicks.",
    author: "Ananya Iyer",
    role: "Head of Operations, KraftHaus Goods",
    avatarSrc: "/testimonials/ananya.jpg",
  },
  {
    quote:
      "Live INR pricing with GST breakdown plus print-ready PDF exports saved our print studio hours every single week.",
    author: "Vikram Kulkarni",
    role: "Founder, PixelPress Studio",
    avatarSrc: "/testimonials/vikram.jpg",
  },
];

const INPUT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-muted/40 px-3.5 text-sm transition-colors placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-ring/40";

function getPasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3;
  label: string;
  barClass: string;
  labelClass: string;
} {
  if (!password) {
    return {
      score: 0,
      label: "Minimum 6 characters",
      barClass: "bg-border",
      labelClass: "text-muted-foreground",
    };
  }

  let points = 0;
  if (password.length >= 6) points += 1;
  if (/[A-Z]/.test(password) && /[0-9]/.test(password)) points += 1;
  if (password.length >= 10 || /[^A-Za-z0-9]/.test(password)) points += 1;

  if (points <= 1) {
    return {
      score: 1,
      label: "Weak",
      barClass: "bg-amber-500",
      labelClass: "text-amber-600",
    };
  }
  if (points === 2) {
    return {
      score: 2,
      label: "Medium",
      barClass: "bg-primary",
      labelClass: "text-primary",
    };
  }
  return {
    score: 3,
    label: "Strong",
    barClass: "bg-emerald-600",
    labelClass: "text-emerald-600",
  };
}

function TestimonialShowcasePanel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = TESTIMONIALS[activeIndex] ?? TESTIMONIALS[0];

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % TESTIMONIALS.length);
    }, TESTIMONIAL_INTERVAL_MS);

    return () => window.clearTimeout(timer);
  }, [activeIndex]);

  return (
    <aside className="auth-panel-gradient relative hidden overflow-hidden rounded-2xl border border-border/60 p-12 lg:flex lg:flex-col lg:items-center lg:justify-center">
      {/* Soft theme-matched ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-112 w-md -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/12 blur-3xl"
      />

      <div className="relative z-10 flex max-w-md flex-col items-center text-center">
        <div
          key={current.author}
          className="flex flex-col items-center animate-in fade-in duration-300"
        >
          <div className="relative h-16 w-16 overflow-hidden rounded-full bg-background shadow-md ring-4 ring-card">
            <Image
              src={current.avatarSrc}
              alt={`${current.author} portrait`}
              fill
              sizes="64px"
              priority
              className="object-cover"
            />
          </div>

          <span
            aria-hidden="true"
            className="mt-6 select-none font-heading text-5xl leading-none text-primary"
          >
            &ldquo;
          </span>

          <blockquote className="mt-1 font-heading text-2xl font-medium leading-snug tracking-tight text-foreground">
            {current.quote}
          </blockquote>

          <p className="mt-5 text-sm text-muted-foreground">
            {current.author}, {current.role}
          </p>
        </div>

        <div
          className="mt-7 flex items-center justify-center gap-2"
          role="tablist"
          aria-label="Customer testimonials"
        >
          {TESTIMONIALS.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={item.author}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Show testimonial from ${item.author}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-2 cursor-pointer rounded-full transition-all ${
                  isActive
                    ? "w-5 bg-primary"
                    : "w-2 bg-primary/25 hover:bg-primary/45"
                }`}
              />
            );
          })}
        </div>
      </div>
    </aside>
  );
}

export function AuthForm({
  mode,
  nextPath,
  verified = false,
  initialEmail,
  initialError,
}: AuthFormProps) {
  const router = useRouter();
  const toast = useToast();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(initialEmail ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    initialError
      ? (INITIAL_ERROR_MESSAGES[initialError] ??
          "Authentication request failed. Please try again.")
      : null,
  );
  const [notice, setNotice] = useState<string | null>(
    mode === "login" && verified
      ? "Email verified! Sign in with your email and password to continue."
      : null,
  );

  const safeNext = normalizeAuthNextPath(nextPath);

  useEffect(() => {
    if (mode !== "login" || !verified) return;
    if (typeof BroadcastChannel === "undefined") return;

    const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    channel.postMessage({
      type: "email-verified",
      email: initialEmail ?? "",
    });
    return () => {
      channel.close();
    };
  }, [initialEmail, mode, verified]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const normalizedEmail = email.trim();

      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: { full_name: fullName.trim() || undefined },
            emailRedirectTo: buildSignupCallbackUrl(
              window.location.origin,
              nextPath,
            ),
          },
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        if (data.user?.identities && data.user.identities.length === 0) {
          setError(
            "An account with this email already exists. Please sign in instead.",
          );
          return;
        }
        if (data.session) {
          router.push(safeNext);
          router.refresh();
        } else {
          router.replace(buildVerifyEmailRoute(normalizedEmail, nextPath));
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        router.push(safeNext);
        router.refresh();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Authentication request failed.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword() {
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError("Enter your email address above first to receive a reset link.");
      return;
    }

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      );
      if (resetError) {
        setError(resetError.message);
        return;
      }
      setNotice(`Password reset link sent to ${email.trim()}.`);
      toast.success(`Password reset link sent to ${email.trim()}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send password reset email.",
      );
    }
  }

  async function handleGoogleAuth() {
    setOauthLoading(true);
    setError(null);
    setNotice(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const optionalCallback = nextPath
        ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`
        : `${window.location.origin}/auth/callback`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: optionalCallback,
        },
      });
      if (oauthError) {
        setError(oauthError.message);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Google sign-in is unavailable.",
      );
    } finally {
      setOauthLoading(false);
    }
  }

  async function handleMagicLink() {
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError("Enter your email address above to receive a one-click login link.");
      return;
    }
    setOauthLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const optionalCallback = nextPath
        ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`
        : `${window.location.origin}/auth/callback`;
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: optionalCallback,
        },
      });
      if (otpError) {
        setError(otpError.message);
        return;
      }
      setNotice(`Magic sign-in link sent to ${email.trim()}.`);
      toast.success(`Magic sign-in link sent to ${email.trim()}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send magic link.",
      );
    } finally {
      setOauthLoading(false);
    }
  }

  const strength = getPasswordStrength(password);

  return (
    <div className="grid min-h-screen w-full grid-cols-1 bg-card p-3 sm:p-5 lg:grid-cols-2 lg:gap-4">
      {/* Left Social Proof / Testimonial Column */}
      <TestimonialShowcasePanel />

      {/* Right Transaction / Auth Form Column */}
      <div className="flex flex-col items-center justify-center px-4 py-8 sm:px-10">
        <div className="w-full max-w-95">
          <div className="mb-6 flex justify-center">
            <Link href="/" className="inline-flex cursor-pointer items-center">
              <Image
                src="/PrintForgeLogoFull.svg"
                alt="PrintForge"
                width={220}
                height={88}
                priority
                className="h-14 w-auto sm:h-16"
              />
            </Link>
          </div>

          <div className="mb-6 text-center">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {mode === "login" ? "Welcome Back" : "Create Account"}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {mode === "login"
                ? "Sign in to access your print workspace & proofs"
                : "Create an account to design, proof & order in 300 DPI"}
            </p>
          </div>

          {/* Quick Pill Auth Row */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={loading || oauthLoading}
              onClick={handleGoogleAuth}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full border border-border bg-background px-4 text-xs font-medium text-foreground shadow-2xs transition-colors hover:bg-secondary disabled:opacity-60"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                />
                <path
                  fill="#34A853"
                  d="M3.5 7.4l3.2 2.3C7.5 7.5 9.6 6 12 6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 8.3 2.4 5.1 4.5 3.5 7.4z"
                />
                <path
                  fill="#FBBC05"
                  d="M12 21.6c2.6 0 4.8-.9 6.4-2.4l-3-2.5c-.8.6-1.9 1.1-3.4 1.1-3.9 0-5.3-2.6-5.5-3.9l-3.2 2.4C4.9 19.3 8.2 21.6 12 21.6z"
                />
                <path
                  fill="#4285F4"
                  d="M21.2 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.2-1 2.2-2.1 2.8l3 2.5c1.8-1.6 2.8-4.1 2.8-7.6z"
                />
              </svg>
              Google
            </button>

            <button
              type="button"
              disabled={loading || oauthLoading}
              onClick={handleMagicLink}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full border border-border bg-background px-4 text-xs font-medium text-foreground shadow-2xs transition-colors hover:bg-secondary disabled:opacity-60"
            >
              <Mail className="h-3.5 w-3.5 text-primary" />
              Email Link
            </button>
          </div>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">or</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-full-name"
                  className="block text-xs font-medium text-foreground"
                >
                  Name
                </label>
                <input
                  id="auth-full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className={INPUT_CLASS}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-foreground"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.in"
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-foreground"
                >
                  Password
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="cursor-pointer text-xs font-medium text-primary underline-offset-4 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className={`${INPUT_CLASS} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              {mode === "signup" && (
                <div className="space-y-1 pt-1">
                  <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
                    {[1, 2, 3].map((segment) => (
                      <span
                        key={segment}
                        className={`h-1 rounded-full transition-colors ${
                          strength.score >= segment
                            ? strength.barClass
                            : "bg-border"
                        }`}
                      />
                    ))}
                  </div>
                  <p className={`text-[11px] font-medium ${strength.labelClass}`}>
                    {strength.label}
                  </p>
                </div>
              )}
            </div>

            {mode === "login" && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-3.5 w-3.5 cursor-pointer rounded border-input accent-primary"
                />
                Remember me
              </label>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </div>
            )}

            {notice && (
              <div className="rounded-lg border border-primary/30 bg-accent px-3 py-2 text-xs text-accent-foreground">
                {notice}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || oauthLoading}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "login" ? "Sign In" : "Start Creating"}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-muted-foreground">
            {mode === "login" ? (
              <>
                Don&apos;t have an account?{" "}
                <Link
                  href={buildSignupRoute(nextPath)}
                  className="cursor-pointer font-medium text-foreground underline underline-offset-4 hover:text-primary"
                >
                  Sign up
                </Link>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <Link
                  href={buildLoginRoute({ nextPath })}
                  className="cursor-pointer font-medium text-foreground underline underline-offset-4 hover:text-primary"
                >
                  Sign in
                </Link>
              </>
            )}
          </p>

          <div className="mt-6 flex items-center justify-center gap-3 text-[11px] text-muted-foreground">
            <span>&copy; 2026 PrintForge</span>
            <span aria-hidden="true">&middot;</span>
            <Link href="/" className="cursor-pointer hover:text-foreground">
              Back to Storefront
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
