import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildLoginRoute, normalizeAuthNextPath } from "@/lib/auth/redirects";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const otpType = searchParams.get("type") as EmailOtpType | null;
  const flow = searchParams.get("flow");
  const rawNext = searchParams.get("next");
  const safeNext = normalizeAuthNextPath(rawNext);
  const isSignupVerification = flow === "signup" || otpType === "signup";

  const supabase = await createSupabaseServerClient();
  let verifiedEmail: string | undefined;
  let verified = false;

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      verified = true;
      verifiedEmail = data.user?.email;
    }
  } else if (tokenHash && otpType) {
    const { data, error } = await supabase.auth.verifyOtp({
      type: otpType,
      token_hash: tokenHash,
    });
    if (!error) {
      verified = true;
      verifiedEmail = data.user?.email;
    }
  }

  if (verified) {
    if (isSignupVerification) {
      await supabase.auth.signOut({ scope: "local" });
      return NextResponse.redirect(
        `${origin}${buildLoginRoute({
          nextPath: rawNext,
          verified: true,
          email: verifiedEmail,
        })}`,
      );
    }
    return NextResponse.redirect(`${origin}${safeNext}`);
  }

  return NextResponse.redirect(
    `${origin}${buildLoginRoute({
      nextPath: rawNext,
      error: isSignupVerification ? "verification_failed" : "auth_callback_failed",
    })}`,
  );
}
