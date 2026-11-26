import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { formatInrFromPaise } from "@printforge/domain";
import { getOrderByStripeSessionForOrg } from "@printforge/db";
import { Footer } from "@/components/storefront/Footer";
import { Navbar } from "@/components/storefront/Navbar";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

async function CheckoutSuccessContent({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  await connection();

  const [{ session_id: sessionId }, workspace] = await Promise.all([
    searchParams,
    getAuthenticatedWorkspace().catch(() => null),
  ]);

  const orderData =
    sessionId && workspace
      ? await getOrderByStripeSessionForOrg(sessionId, workspace.orgId).catch(
          () => null,
        )
      : null;

  return (
    <div className="mx-auto max-w-xl rounded-3xl border border-border/80 bg-card p-7 shadow-md sm:p-9">
      <div className="flex items-center gap-3.5">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-primary">
          <CheckCircle2 className="h-6 w-6" />
        </span>
        <div>
          <span className="inline-flex rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground">
            Payment Captured
          </span>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight">
            {orderData
              ? `Order ${orderData.order.orderNumber} Confirmed`
              : "Checkout Completed"}
          </h1>
        </div>
      </div>

      {orderData ? (
        <div className="mt-6 space-y-4">
          <dl className="space-y-2 rounded-2xl border border-border/70 bg-secondary/40 p-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Pipeline Stage</dt>
              <dd className="font-mono font-semibold uppercase text-primary">
                {orderData.order.pipelineStatus}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Total Paid (incl. GST)</dt>
              <dd className="font-mono font-bold">
                {formatInrFromPaise(orderData.order.totalIncTaxPaise)}
              </dd>
            </div>
            {orderData.items[0] && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Line Item</dt>
                <dd className="font-mono text-xs">
                  {orderData.items[0].productName} × {orderData.items[0].quantity}
                </dd>
              </div>
            )}
          </dl>
          <p className="text-xs text-muted-foreground">
            Your v1 proof has been queued. Production files stay locked until
            you approve the proof.
          </p>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          Thank you for your order. Your payment confirmation and proof v1
          notification will arrive shortly by email.
        </p>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/dashboard"
          className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-2xs transition-opacity hover:opacity-90"
        >
          View in Dashboard
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          href="/gallery"
          className="inline-flex h-10 cursor-pointer items-center rounded-full border border-border px-5 text-sm font-medium transition-colors hover:bg-secondary"
        >
          Browse Gallery
        </Link>
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Suspense
          fallback={
            <div className="font-mono text-sm text-muted-foreground">
              Verifying Stripe order capture...
            </div>
          }
        >
          <CheckoutSuccessContent searchParams={searchParams} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
