import { Suspense } from "react";
import { VerifyEmailPanel } from "@/components/auth/VerifyEmailPanel";

async function VerifyEmailContent({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; next?: string }>;
}) {
  const { email, next } = await searchParams;
  return <VerifyEmailPanel email={email} nextPath={next} />;
}

export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; next?: string }>;
}) {
  return (
    <main className="min-h-screen bg-card">
      <Suspense fallback={<VerifyEmailPanel />}>
        <VerifyEmailContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
