"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LogOut, Settings, UserCog } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface SettingsShellProps {
  activeTab: "user" | "app";
  userEmail: string;
  orgName: string;
  children: ReactNode;
}

export function SettingsShell({
  activeTab,
  userEmail,
  orgName,
  children,
}: SettingsShellProps) {
  const router = useRouter();

  async function handleSignOut() {
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.push("/");
      router.refresh();
    } catch {
    }
  }

  const tabs = [
    {
      id: "user" as const,
      href: "/settings/user",
      label: "User settings",
      description: "Profile, workspace name & GSTIN",
      icon: UserCog,
    },
    {
      id: "app" as const,
      href: "/settings/app",
      label: "App settings",
      description: "Theme appearance & workspace tools",
      icon: Settings,
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="inline-flex cursor-pointer items-center">
              <Image
                src="/PrintForgeLogoFull.svg"
                alt="PrintForge"
                width={175}
                height={70}
                priority
                className="h-11 w-auto"
              />
            </Link>
            <span className="hidden h-5 w-px bg-border sm:inline-block" />
            <Link
              href="/dashboard"
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dashboard
            </Link>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-4 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            Log out
          </button>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 px-4 py-8 sm:px-6 md:grid-cols-12">
        <aside className="space-y-4 md:col-span-4">
          <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
            <p className="truncate text-xs font-semibold text-primary">
              {orgName}
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
              {userEmail}
            </p>
          </div>

          <nav aria-label="Settings sections" className="space-y-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition-colors ${
                    isActive
                      ? "border-primary/40 bg-accent text-accent-foreground shadow-2xs"
                      : "border-border/80 bg-card text-foreground hover:bg-secondary/60"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-primary"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-sm font-semibold">
                      {tab.label}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {tab.description}
                    </span>
                  </div>
                </Link>
              );
            })}
          </nav>
        </aside>

        <section className="md:col-span-8">
          <div className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs sm:p-8">
            {children}
          </div>
        </section>
      </div>
    </div>
  );
}
