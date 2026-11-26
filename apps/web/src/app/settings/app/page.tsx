import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppSettingsClient } from "@/components/settings/AppSettingsClient";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

async function AppSettingsContent() {
  await connection();
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    redirect("/login?next=/settings/app");
  }

  return (
    <AppSettingsClient
      profile={{
        email: workspace.email,
        role: workspace.role,
      }}
      organization={{
        name: workspace.orgName,
      }}
    />
  );
}

export default function AppSettingsPage() {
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
        <AppSettingsContent />
      </Suspense>
    </main>
  );
}
