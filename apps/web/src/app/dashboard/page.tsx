import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  createSupabaseServiceClient,
  getCustomerDashboardData,
} from "@printforge/db";
import { CustomerDashboardClient } from "@/components/dashboard/CustomerDashboardClient";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";
import { getCatalogSnapshot } from "@/server/catalog";

async function DashboardContent() {
  await connection();
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    redirect("/login?next=/dashboard");
  }

  const [data, catalog] = await Promise.all([
    getCustomerDashboardData(workspace.orgId, workspace.userId),
    getCatalogSnapshot(),
  ]);

  const previewPaths = data.savedDesigns
    .map((d) => d.previewImagePath)
    .filter((p): p is string => Boolean(p));
  const previewUrlByPath = new Map<string, string>();
  if (previewPaths.length > 0) {
    try {
      const supabaseAdmin = createSupabaseServiceClient();
      const { data: signed } = await supabaseAdmin.storage
        .from("proof-previews")
        .createSignedUrls(previewPaths, 3600);
      for (const entry of signed ?? []) {
        if (entry.path && entry.signedUrl) {
          previewUrlByPath.set(entry.path, entry.signedUrl);
        }
      }
    } catch {
    }
  }

  return (
    <CustomerDashboardClient
      profile={{
        email: data.profile?.email ?? workspace.email,
        fullName: data.profile?.fullName ?? workspace.fullName,
        phone: data.profile?.phone ?? null,
        role: workspace.role,
      }}
      organization={{
        name: data.organization?.name ?? workspace.orgName,
        billingEmail: data.organization?.billingEmail ?? workspace.email,
        gstin: data.organization?.gstin ?? null,
      }}
      orders={data.orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        pipelineStatus: o.pipelineStatus,
        currency: o.currency,
        taxLabel: o.taxLabel,
        totalIncTaxPaise: o.totalIncTaxPaise,
        createdAt: o.createdAt.toISOString(),
        items: o.items.map((i) => ({
          id: i.id,
          productSlug: i.productSlug,
          productName: i.productName,
          quantity: i.quantity,
          configSnapshotJson: i.configSnapshotJson,
          proofs: i.proofs.map((p) => ({
            id: p.id,
            version: p.version,
            status: p.status,
            customerNotes: p.customerNotes,
            approvedAt: p.approvedAt ? p.approvedAt.toISOString() : null,
          })),
        })),
      }))}
      savedDesigns={data.savedDesigns.map((d) => ({
        id: d.id,
        name: d.name,
        productSlug: d.productSlug,
        productName: d.productName,
        configJson: d.configJson,
        preflightStatus: d.preflightStatus,
        previewUrl: d.previewImagePath
          ? previewUrlByPath.get(d.previewImagePath) ?? null
          : null,
        updatedAt: d.updatedAt.toISOString(),
      }))}
      divisions={catalog.divisions.map((div) => ({
        slug: div.slug,
        name: div.name,
        heroImageUrl: div.heroImageUrl,
      }))}
      products={catalog.products.map((prod) => ({
        slug: prod.slug,
        name: prod.name,
        summary: prod.summary,
        divisionSlug: prod.divisionSlug,
        divisionName: prod.divisionName,
        defaultWidthMm: prod.printSpec.defaultWidthMm,
        defaultHeightMm: prod.printSpec.defaultHeightMm,
        dpi: prod.printSpec.dpi,
      }))}
    />
  );
}

export default function CustomerDashboardPage() {
  return (
    <main className="min-h-screen bg-background">
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center gap-2.5 text-sm font-medium text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span>Loading workspace...</span>
          </div>
        }
      >
        <DashboardContent />
      </Suspense>
    </main>
  );
}
