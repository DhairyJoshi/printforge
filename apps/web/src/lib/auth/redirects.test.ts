import { describe, expect, it } from "vitest";
import {
  buildLoginRoute,
  buildSignupCallbackUrl,
  buildSignupRoute,
  buildVerifyEmailRoute,
  normalizeAuthNextPath,
  resolveOptionalNextPath,
} from "./redirects";

describe("auth redirect helpers", () => {
  it("normalizes internal redirect paths and defaults cleanly without sticky product URLs", () => {
    expect(resolveOptionalNextPath(undefined)).toBeUndefined();
    expect(normalizeAuthNextPath(undefined)).toBe("/dashboard");
    expect(normalizeAuthNextPath("/design/custom-vinyl-sticker")).toBe(
      "/design/custom-vinyl-sticker",
    );
    expect(normalizeAuthNextPath("https://evil.example")).toBe("/");
    expect(normalizeAuthNextPath("//evil.example")).toBe("/");
  });

  it("omits next from auth URLs when no explicit nextPath was requested", () => {
    expect(buildSignupCallbackUrl("https://printforge.test")).toBe(
      "https://printforge.test/auth/callback?flow=signup",
    );
    expect(buildVerifyEmailRoute(" aarav@company.in ")).toBe(
      "/verify-email?email=aarav%40company.in",
    );
    expect(
      buildLoginRoute({
        verified: true,
        email: "aarav@company.in",
      }),
    ).toBe("/login?verified=1&email=aarav%40company.in");
    expect(buildSignupRoute()).toBe("/signup");
  });

  it("preserves explicit nextPath across auth URLs when provided", () => {
    expect(
      buildSignupCallbackUrl("https://printforge.test", "/dashboard?tab=proofs"),
    ).toBe(
      "https://printforge.test/auth/callback?flow=signup&next=%2Fdashboard%3Ftab%3Dproofs",
    );
    expect(buildVerifyEmailRoute("aarav@company.in", "/admin")).toBe(
      "/verify-email?email=aarav%40company.in&next=%2Fadmin",
    );
    expect(
      buildLoginRoute({
        verified: true,
        email: "aarav@company.in",
        nextPath: "/admin",
      }),
    ).toBe("/login?verified=1&email=aarav%40company.in&next=%2Fadmin");
    expect(buildSignupRoute("/admin")).toBe("/signup?next=%2Fadmin");
  });
});
