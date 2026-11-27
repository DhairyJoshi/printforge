"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, RefreshCw } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AUTH_BROADCAST_CHANNEL,
  buildLoginRoute,
  buildSignupCallbackUrl,
  buildSignupRoute,
} from "@/lib/auth/redirects";

interface VerifyEmailPanelProps {
  email?: string;
  nextPath?: string;
}

export function VerifyEmailPanel({ email, nextPath }: VerifyEmailPanelProps) {
  const router = useRouter();
  const toast = useToast();
  const trimmedEmail = email?.trim() ?? "";

  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;

    const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    channel.onmessage = (event: MessageEvent<{ type?: string; email?: string }>) => {
      if (event.data?.type !== "email-verified") return;
      router.replace(
        buildLoginRoute({
          nextPath,
          verified: true,
          email: event.data.email || trimmedEmail,
        }),
      );
    };

    return () => {
      channel.close();
    };
  }, [nextPath, router, trimmedEmail]);

  async function handleResend() {
    if (!trimmedEmail) {
      setError("No email address found. Return to sign up and submit your email again.");
      return;
    }

    setResending(true);
    setError(null);
    setNotice(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: trimmedEmail,
        options: {
          emailRedirectTo: buildSignupCallbackUrl(window.location.origin, nextPath),
        },
      });
      if (resendError) {
        setError(resendError.message);
        return;
      }
      setNotice(`A fresh verification link has been sent to ${trimmedEmail}.`);
      toast.success(`Fresh verification link sent to ${trimmedEmail}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not resend verification email.",
      );
    } finally {
      setResending(false);
    }
  }

  const loginHref = buildLoginRoute({ nextPath, email: trimmedEmail });
  const signupHref = buildSignupRoute(nextPath);

  return (
    <div className="auth-panel-gradient flex min-h-screen w-full items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-md rounded-2xl border border-border/70 bg-card p-8 shadow-xl sm:p-10">
        <div className="mb-6 flex justify-center">
          <Link href="/" className="inline-flex cursor-pointer items-center">
            <Image
              src="/PrintForgeLogoFull.svg"
              alt="PrintForge"
              width={220}
              height={88}
              priority
              className="h-12 w-auto sm:h-14"
            />
          </Link>
        </div>

        <div className="text-center">
          <span className="inline-flex items-center rounded-full bg-accent px-3 py-1 text-[11px] font-medium text-accent-foreground">
            Email Verification Required
          </span>
          <h1 className="mt-3 font-heading text-2xl font-bold tracking-tight text-foreground">
            Check your inbox
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            We sent a verification link to{" "}
            <span className="font-medium text-foreground">
              {trimmedEmail || "your email address"}
            </span>
            . Click the link inside the email to activate your account and
            continue to sign in.
          </p>
        </div>

        <ol className="mt-6 space-y-2.5 rounded-xl border border-border bg-muted/40 p-4 text-xs text-muted-foreground">
          <li className="flex items-start gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
              1
            </span>
            <span>Open the verification email from PrintForge (check Spam if needed).</span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
              2
            </span>
            <span>Confirm your email — you will be redirected automatically to Sign In.</span>
          </li>
        </ol>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {error}
          </div>
        )}

        {notice && (
          <div className="mt-4 rounded-lg border border-primary/30 bg-accent px-3 py-2 text-xs text-accent-foreground">
            {notice}
          </div>
        )}

        <div className="mt-6 space-y-3">
          <Link
            href={loginHref}
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
          >
            Continue to Sign In
            <ArrowRight className="h-4 w-4" />
          </Link>

          <button
            type="button"
            disabled={resending || !trimmedEmail}
            onClick={handleResend}
            className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-border bg-background px-4 text-xs font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-60"
          >
            {resending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 text-primary" />
            )}
            Resend verification link
          </button>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Entered the wrong email?{" "}
          <Link
            href={signupHref}
            className="cursor-pointer font-medium text-foreground underline underline-offset-4 hover:text-primary"
          >
            Use a different address
          </Link>
        </p>
      </div>
    </div>
  );
}
