export const AUTH_BROADCAST_CHANNEL = "printforge-auth";

const DEFAULT_AUTH_NEXT = "/dashboard";

export function resolveOptionalNextPath(
  nextPath?: string | null,
): string | undefined {
  const trimmed = nextPath?.trim();
  if (!trimmed) return undefined;
  return trimmed.startsWith("/") && !trimmed.startsWith("//") ? trimmed : "/";
}

export function normalizeAuthNextPath(nextPath?: string | null): string {
  return resolveOptionalNextPath(nextPath) ?? DEFAULT_AUTH_NEXT;
}

export function buildSignupCallbackUrl(
  origin: string,
  nextPath?: string | null,
): string {
  const params = new URLSearchParams({ flow: "signup" });
  const optionalNext = resolveOptionalNextPath(nextPath);
  if (optionalNext) params.set("next", optionalNext);
  return `${origin}/auth/callback?${params.toString()}`;
}

export function buildVerifyEmailRoute(
  email: string,
  nextPath?: string | null,
): string {
  const params = new URLSearchParams();
  if (email.trim()) params.set("email", email.trim());
  const optionalNext = resolveOptionalNextPath(nextPath);
  if (optionalNext) params.set("next", optionalNext);
  const query = params.toString();
  return query ? `/verify-email?${query}` : "/verify-email";
}

export function buildLoginRoute(options: {
  nextPath?: string | null;
  verified?: boolean;
  email?: string | null;
  error?: string | null;
}): string {
  const params = new URLSearchParams();
  if (options.verified) params.set("verified", "1");
  if (options.email?.trim()) params.set("email", options.email.trim());
  if (options.error) params.set("error", options.error);
  const optionalNext = resolveOptionalNextPath(options.nextPath);
  if (optionalNext) params.set("next", optionalNext);
  const query = params.toString();
  return query ? `/login?${query}` : "/login";
}

export function buildSignupRoute(nextPath?: string | null): string {
  const optionalNext = resolveOptionalNextPath(nextPath);
  return optionalNext
    ? `/signup?next=${encodeURIComponent(optionalNext)}`
    : "/signup";
}
