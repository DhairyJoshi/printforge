import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { hasPlatformPermission } from "@printforge/domain";
import {
  listAdminJobs,
  listAdminProducts,
  listAdminUsers,
} from "@printforge/db";
import { AdminConsoleClient } from "@/components/admin/AdminConsoleClient";
import { Footer } from "@/components/storefront/Footer";
import { Navbar } from "@/components/storefront/Navbar";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

async function AdminContent() {
  await connection();
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    redirect("/login?next=/admin");
  }

  if (!hasPlatformPermission(workspace.role, "view_admin_pipeline")) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-lg border border-border bg-card p-8">
          <h1 className="font-heading text-xl font-bold">
            Administrator Access Required
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account ({workspace.email}) is a customer account. Staff-only
            production pipelines and print outputs are strictly restricted.
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            Go to Customer Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const [jobs, users, products] = await Promise.all([
    listAdminJobs(),
    listAdminUsers(),
    listAdminProducts(),
  ]);

  return (
    <AdminConsoleClient
      initialJobs={jobs.map((j) => ({
        id: j.id,
        orderNumber: j.orderNumber,
        pipelineStatus: j.pipelineStatus,
        totalIncTaxPaise: j.totalIncTaxPaise,
        paidAt: j.paidAt ? j.paidAt.toISOString() : null,
        archivedAt: j.archivedAt ? j.archivedAt.toISOString() : null,
        createdAt: j.createdAt.toISOString(),
        customerEmail: j.customerEmail,
        customerName: j.customerName,
        orgName: j.orgName,
        items: j.items.map((i) => ({
          id: i.id,
          productName: i.productName,
          divisionSlug: i.divisionSlug,
          divisionName: i.divisionName,
          quantity: i.quantity,
          csvRowCount: i.csvRowCount,
          proofs: i.proofs.map((p) => ({
            id: p.id,
            version: p.version,
            status: p.status,
          })),
          printJob: i.printJob
            ? {
                id: i.printJob.id,
                status: i.printJob.status,
                outputDirName: i.printJob.outputDirName,
                manifestJson: i.printJob.manifestJson,
              }
            : null,
        })),
      }))}
      initialUsers={users.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        createdAt: u.createdAt.toISOString(),
      }))}
      initialProducts={products.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        summary: p.summary,
        outputProfile: p.outputProfile,
        isActive: p.isActive,
        divisionName: p.divisionName,
      }))}
    />
  );
}

export default function AdminConsolePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl px-4 py-12 font-mono text-sm text-muted-foreground sm:px-6">
              Loading production console...
            </div>
          }
        >
          <AdminContent />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
