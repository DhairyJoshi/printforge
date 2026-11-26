import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";

async function SignupContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return <AuthForm mode="signup" nextPath={next} />;
}

export default function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <main className="min-h-screen bg-card">
      <Suspense fallback={<AuthForm mode="signup" />}>
        <SignupContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
