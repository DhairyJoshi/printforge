import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCustomerDashboardData } from "@printforge/db";
import { UserSettingsClient } from "@/components/settings/UserSettingsClient";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

async function UserSettingsContent() {
  await connection();
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    redirect("/login?next=/settings/user");
  }

  const data = await getCustomerDashboardData(workspace.orgId, workspace.userId);

  return (
    <UserSettingsClient
      profile={{
        email: data.profile?.email ?? workspace.email,
        fullName: data.profile?.fullName ?? workspace.fullName,
        phone: data.profile?.phone ?? null,
      }}
      organization={{
        name: data.organization?.name ?? workspace.orgName,
        gstin: data.organization?.gstin ?? null,
      }}
    />
  );
}

export default function UserSettingsPage() {
  return (
    <main className="min-h-screen bg-background">
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center gap-2.5 text-sm font-medium text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span>Loading settings...</span>
          </div>
        }
      >
        <UserSettingsContent />
      </Suspense>
    </main>
  );
}
