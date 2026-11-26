import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string;
    verified?: string;
    email?: string;
    error?: string;
  }>;
}) {
  const { next, verified, email, error } = await searchParams;
  return (
    <AuthForm
      mode="login"
      nextPath={next}
      verified={verified === "1"}
      initialEmail={email}
      initialError={error}
    />
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string;
    verified?: string;
    email?: string;
    error?: string;
  }>;
}) {
  return (
    <main className="min-h-screen bg-card">
      <Suspense fallback={<AuthForm mode="login" />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
