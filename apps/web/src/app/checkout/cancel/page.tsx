import { Suspense } from "react";
import Link from "next/link";
import { XCircle } from "lucide-react";
import { Footer } from "@/components/storefront/Footer";
import { Navbar } from "@/components/storefront/Navbar";

async function CancelContent({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order } = await searchParams;

  return (
    <div className="mx-auto max-w-lg rounded-3xl border border-border/80 bg-card p-7 shadow-md sm:p-9">
      <div className="flex items-center gap-3">
        <XCircle className="h-7 w-7 text-muted-foreground" />
        <div>
          <h1 className="font-heading text-xl font-bold tracking-tight">
            Checkout Cancelled
          </h1>
          {order && (
            <p className="font-mono text-xs text-muted-foreground">
              Draft Quote: {order}
            </p>
          )}
        </div>
      </div>

      <p className="mt-4 text-sm text-muted-foreground">
        No payment was taken. You can return to the designer or adjust your
        product dimensions and quantity anytime.
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/design/custom-vinyl-sticker"
          className="inline-flex h-10 cursor-pointer items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-2xs transition-opacity hover:opacity-90"
        >
          Return to Designer
        </Link>
        <Link
          href="/"
          className="inline-flex h-10 cursor-pointer items-center rounded-full border border-border px-5 text-sm font-medium transition-colors hover:bg-secondary"
        >
          Storefront Home
        </Link>
      </div>
    </div>
  );
}

export default function CheckoutCancelPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Suspense fallback={<div className="font-mono text-sm">Loading...</div>}>
          <CancelContent searchParams={searchParams} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
