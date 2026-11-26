import { NextResponse } from "next/server";
import {
  PIPELINE_STAGES,
  hasPlatformPermission,
  isProductionUnlocked,
} from "@printforge/domain";
import { listAdminJobs } from "@printforge/db";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!hasPlatformPermission(workspace.role, "view_admin_pipeline")) {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status");
  const divisionFilter = searchParams.get("division");
  const search = searchParams.get("search")?.trim().toLowerCase() ?? "";
  const archivedParam = searchParams.get("archived");

  const allJobs = await listAdminJobs();

  const byStage: Record<string, number> = {};
  for (const st of PIPELINE_STAGES) {
    byStage[st] = 0;
  }
  const byDivision: Record<
    string,
    { divisionName: string; orderCount: number; revenueIncTaxPaise: number }
  > = {};

  let paidRevenueIncTaxPaise = 0;
  let paidOrdersCount = 0;
  let readyForProductionCount = 0;

  for (const job of allJobs) {
    byStage[job.pipelineStatus] = (byStage[job.pipelineStatus] ?? 0) + 1;
    if (job.paidAt) {
      paidOrdersCount += 1;
      paidRevenueIncTaxPaise += job.totalIncTaxPaise;
    }

    const firstItem = job.items[0];
    if (firstItem) {
      const unlocked = isProductionUnlocked(
        firstItem.proofs.map((p) => ({
          id: p.id,
          version: p.version,
          status: p.status,
        })),
      );
      if (unlocked.unlocked && job.pipelineStatus === "production") {
        readyForProductionCount += 1;
      }

      const divKey = firstItem.divisionSlug;
      if (!byDivision[divKey]) {
        byDivision[divKey] = {
          divisionName: firstItem.divisionName,
          orderCount: 0,
          revenueIncTaxPaise: 0,
        };
      }
      byDivision[divKey].orderCount += 1;
      if (job.paidAt) {
        byDivision[divKey].revenueIncTaxPaise += job.totalIncTaxPaise;
      }
    }
  }

  const filtered = allJobs.filter((job) => {
    if (archivedParam === "true" && !job.archivedAt) return false;
    if (archivedParam === "false" && job.archivedAt) return false;
    if (statusFilter && statusFilter !== "all" && job.pipelineStatus !== statusFilter) {
      return false;
    }
    if (
      divisionFilter &&
      divisionFilter !== "all" &&
      !job.items.some((i) => i.divisionSlug === divisionFilter)
    ) {
      return false;
    }
    if (search) {
      const hay = [
        job.orderNumber,
        job.customerEmail,
        job.customerName ?? "",
        job.orgName,
        ...job.items.map((i) => i.productName),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  return NextResponse.json({
    jobs: filtered,
    analytics: {
      totalOrders: allJobs.length,
      paidOrdersCount,
      paidRevenueIncTaxPaise,
      readyForProductionCount,
      byStage,
      byDivision,
    },
  });
}
