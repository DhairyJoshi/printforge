"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  CheckCircle2,
  Download,
  Lock,
  Play,
  Search,
  Unlock,
} from "lucide-react";
import {
  PIPELINE_STAGES,
  formatInrFromPaise,
  isProductionUnlocked,
} from "@printforge/domain";

export interface AdminJobRow {
  id: string;
  orderNumber: string;
  pipelineStatus: string;
  totalIncTaxPaise: number;
  paidAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  customerEmail: string;
  customerName: string | null;
  orgName: string;
  items: {
    id: string;
    productName: string;
    divisionSlug: string;
    divisionName: string;
    quantity: number;
    csvRowCount: number;
    proofs: { id: string; version: number; status: string }[];
    printJob: {
      id: string;
      status: string;
      outputDirName: string;
      manifestJson: Record<string, unknown> | null;
    } | null;
  }[];
}

export interface AdminUserRow {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
  createdAt: string;
}

export interface AdminProductRow {
  id: string;
  slug: string;
  name: string;
  summary: string;
  outputProfile: string;
  isActive: boolean;
  divisionName: string;
}

interface AdminConsoleClientProps {
  initialJobs: AdminJobRow[];
  initialUsers: AdminUserRow[];
  initialProducts: AdminProductRow[];
}

export function AdminConsoleClient({
  initialJobs,
  initialUsers,
  initialProducts,
}: AdminConsoleClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"pipeline" | "users" | "catalog">("pipeline");
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const analytics = useMemo(() => {
    let paidRevenuePaise = 0;
    let readyCount = 0;
    const divisionStats = new Map<string, { name: string; count: number }>();

    for (const job of initialJobs) {
      if (job.paidAt) paidRevenuePaise += job.totalIncTaxPaise;
      const item = job.items[0];
      if (item) {
        const cur = divisionStats.get(item.divisionSlug) ?? {
          name: item.divisionName,
          count: 0,
        };
        cur.count += 1;
        divisionStats.set(item.divisionSlug, cur);

        const gate = isProductionUnlocked(
          item.proofs.map((p) => ({
            id: p.id,
            version: p.version,
            status: p.status as "pending" | "approved" | "changes_requested" | "superseded",
          })),
        );
        if (gate.unlocked && job.pipelineStatus === "production") {
          readyCount += 1;
        }
      }
    }

    return {
      totalOrders: initialJobs.length,
      paidRevenuePaise,
      readyCount,
      divisions: Array.from(divisionStats.values()),
    };
  }, [initialJobs]);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialJobs.filter((job) => {
      if (showArchived ? !job.archivedAt : Boolean(job.archivedAt)) return false;
      if (stageFilter !== "all" && job.pipelineStatus !== stageFilter) return false;
      if (q) {
        const hay = [
          job.orderNumber,
          job.customerEmail,
          job.customerName ?? "",
          job.orgName,
          ...job.items.map((i) => i.productName),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [initialJobs, search, stageFilter, showArchived]);

  async function handleRunPrintJob(orderItemId: string) {
    setBusyKey(`run-${orderItemId}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/print-jobs/${orderItemId}/run`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", message: json.error ?? "Print job failed." });
        return;
      }
      setFeedback({
        type: "success",
        message: `Generated ${json.job.totalRows} row(s) into ${json.job.outputDirName}`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", message: "Network error running print job." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDownloadOutput(
    orderItemId: string,
    format: "pdf" | "png" | "zip",
  ) {
    setBusyKey(`dl-${orderItemId}-${format}`);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/v1/admin/print-jobs/${orderItemId}/download?format=${format}`,
      );
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", message: json.error ?? "Download failed." });
        return;
      }
      window.open(json.signedUrl, "_blank", "noopener,noreferrer");
    } catch {
      setFeedback({ type: "error", message: "Network error signing download." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAdvanceOrder(
    orderId: string,
    body: { targetStatus?: string; currentStatus?: string; archive?: boolean },
  ) {
    setBusyKey(`adv-${orderId}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/orders/${orderId}/advance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", message: json.error ?? "Update failed." });
        return;
      }
      setFeedback({
        type: "success",
        message: `Order ${json.order.orderNumber} updated.`,
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", message: "Network error updating order." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleUserRole(userId: string, currentRole: string) {
    const nextRole = currentRole === "admin" ? "customer" : "admin";
    setBusyKey(`user-${userId}`);
    try {
      const res = await fetch(`/api/v1/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      if (res.ok) router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleProduct(productId: string, isActive: boolean) {
    setBusyKey(`prod-${productId}`);
    try {
      const res = await fetch(`/api/v1/admin/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !isActive }),
      });
      if (res.ok) router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-primary">
            PrintForge Staff Console · Production Floor
          </span>
          <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight">
            Production Pipeline &amp; Analytics
          </h1>
        </div>

        <div className="flex gap-2">
          {(["pipeline", "users", "catalog"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md border px-3.5 py-2 font-mono text-xs capitalize transition-colors ${
                tab === t
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </header>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-card p-5">
          <span className="font-mono text-xs uppercase text-muted-foreground">
            Total Jobs
          </span>
          <p className="mt-2 font-mono text-2xl font-bold">{analytics.totalOrders}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-5">
          <span className="font-mono text-xs uppercase text-muted-foreground">
            Captured Revenue (INR)
          </span>
          <p className="mt-2 font-mono text-2xl font-bold">
            {formatInrFromPaise(analytics.paidRevenuePaise)}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-5">
          <span className="font-mono text-xs uppercase text-muted-foreground">
            Ready For Production
          </span>
          <p className="mt-2 font-mono text-2xl font-bold text-primary">
            {analytics.readyCount}
          </p>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`rounded-md border p-3 text-sm ${
            feedback.type === "success"
              ? "border-primary/40 bg-accent text-accent-foreground"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {tab === "pipeline" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order #, customer, or product..."
                className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm"
              />
            </div>

            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 font-mono text-xs uppercase"
            >
              <option value="all">All Stages</option>
              {PIPELINE_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowArchived((prev) => !prev)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-mono text-xs ${
                showArchived
                  ? "border-primary bg-accent text-accent-foreground"
                  : "border-border bg-card"
              }`}
            >
              <Archive className="h-3.5 w-3.5" />
              {showArchived ? "Viewing Archive" : "Active Queue"}
            </button>
          </div>

          <div className="space-y-3">
            {filteredJobs.length === 0 ? (
              <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                No matching jobs in {showArchived ? "archive" : "queue"}.
              </div>
            ) : (
              filteredJobs.map((job) => {
                const item = job.items[0];
                const gate = item
                  ? isProductionUnlocked(
                      item.proofs.map((p) => ({
                        id: p.id,
                        version: p.version,
                        status: p.status as
                          | "pending"
                          | "approved"
                          | "changes_requested"
                          | "superseded",
                      })),
                    )
                  : { unlocked: false, approvedProofId: null };

                const manifest = item?.printJob?.manifestJson as
                  | { zipPath?: string; files?: string[] }
                  | null
                  | undefined;

                return (
                  <article
                    key={job.id}
                    className="rounded-lg border border-border bg-card p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-base font-bold">
                            {job.orderNumber}
                          </span>
                          <span className="rounded bg-secondary px-2 py-0.5 font-mono text-xs uppercase">
                            {job.pipelineStatus}
                          </span>
                          {gate.unlocked ? (
                            <span className="inline-flex items-center gap-1 rounded bg-primary/15 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                              <Unlock className="h-3 w-3" />
                              Proof Approved
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                              <Lock className="h-3 w-3" />
                              Locked
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {job.customerName ?? job.customerEmail} ({job.orgName}) ·{" "}
                          {formatInrFromPaise(job.totalIncTaxPaise)}
                        </p>
                        {item && (
                          <p className="mt-1 font-mono text-xs text-foreground">
                            {item.divisionName} — {item.productName} · {item.quantity}{" "}
                            units
                            {item.csvRowCount > 0 && ` · ${item.csvRowCount} CSV rows`}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {item && (
                          <button
                            type="button"
                            disabled={!gate.unlocked || busyKey === `run-${item.id}`}
                            onClick={() => handleRunPrintJob(item.id)}
                            className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-40"
                          >
                            <Play className="h-3 w-3" />
                            Generate Print Files
                          </button>
                        )}

                        {item?.printJob?.status === "completed" && manifest?.zipPath && (
                          <button
                            type="button"
                            onClick={() => handleDownloadOutput(item.id, "zip")}
                            className="inline-flex h-8 items-center gap-1 rounded border border-border px-2.5 font-mono text-xs hover:border-primary"
                          >
                            <Download className="h-3 w-3" />
                            CSV ZIP
                          </button>
                        )}

                        {item?.printJob?.status === "completed" &&
                          !manifest?.zipPath && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDownloadOutput(item.id, "pdf")}
                                className="inline-flex h-8 items-center gap-1 rounded border border-border px-2.5 font-mono text-xs hover:border-primary"
                              >
                                <Download className="h-3 w-3" />
                                PDF
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadOutput(item.id, "png")}
                                className="inline-flex h-8 items-center gap-1 rounded border border-border px-2.5 font-mono text-xs hover:border-primary"
                              >
                                <Download className="h-3 w-3" />
                                PNG
                              </button>
                            </>
                          )}

                        {job.pipelineStatus === "production" && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAdvanceOrder(job.id, {
                                currentStatus: "production",
                                targetStatus: "completed",
                              })
                            }
                            className="inline-flex h-8 items-center gap-1 rounded border border-border px-2.5 text-xs font-medium hover:bg-secondary"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                            Mark Completed
                          </button>
                        )}

                        {job.pipelineStatus === "completed" && !job.archivedAt && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAdvanceOrder(job.id, { archive: true })
                            }
                            className="inline-flex h-8 items-center gap-1 rounded border border-border px-2.5 text-xs font-medium hover:bg-secondary"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            Archive
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}

      {tab === "users" && (
        <section className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-secondary/40 font-mono text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {initialUsers.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium">{u.fullName ?? "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs">{u.email}</td>
                  <td className="px-4 py-3 font-mono text-xs uppercase">{u.role}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={busyKey === `user-${u.id}`}
                      onClick={() => handleToggleUserRole(u.id, u.role)}
                      className="rounded border border-border px-2.5 py-1 font-mono text-xs hover:border-primary"
                    >
                      Make {u.role === "admin" ? "customer" : "admin"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === "catalog" && (
        <section className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-secondary/40 font-mono text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Division</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Output Profile</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {initialProducts.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono text-xs">{p.divisionName}</td>
                  <td className="px-4 py-3 font-medium">{p.name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{p.outputProfile}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {p.isActive ? "Active" : "Paused"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={busyKey === `prod-${p.id}`}
                      onClick={() => handleToggleProduct(p.id, p.isActive)}
                      className="rounded border border-border px-2.5 py-1 font-mono text-xs hover:border-primary"
                    >
                      {p.isActive ? "Pause" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
