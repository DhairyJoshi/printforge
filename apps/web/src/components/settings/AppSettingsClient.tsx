"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ExternalLink,
  LayoutGrid,
  Moon,
  Printer,
  Sliders,
  Sun,
} from "lucide-react";
import { hasPlatformPermission, type UserRole } from "@printforge/domain";
import { useToast } from "@/components/ui/ToastProvider";
import { SettingsShell } from "./SettingsShell";

interface AppSettingsClientProps {
  profile: {
    email: string;
    role: string;
  };
  organization: {
    name: string;
  };
}

export function AppSettingsClient({
  profile,
  organization,
}: AppSettingsClientProps) {
  const toast = useToast();
  const [darkMode, setDarkMode] = useState<boolean>(() =>
    typeof document !== "undefined"
      ? document.documentElement.classList.contains("dark")
      : false,
  );

  const normalizedRole: UserRole =
    profile.role === "admin"
      ? "admin"
      : profile.role === "customer"
        ? "customer"
        : "public";
  const canAccessAdmin = hasPlatformPermission(
    normalizedRole,
    "view_admin_pipeline",
  );

  function handleToggleTheme(enableDark: boolean) {
    setDarkMode(enableDark);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", enableDark);
    }
    toast.info(`Switched theme to ${enableDark ? "Dark" : "Light"} mode.`);
  }

  return (
    <SettingsShell
      activeTab="app"
      userEmail={profile.email}
      orgName={organization.name}
    >
      <div className="border-b border-border/70 pb-4">
        <h1 className="font-heading text-2xl font-bold tracking-tight">
          App settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure workspace theme preferences and jump quickly between
          PrintForge surfaces.
        </p>
      </div>

      <div className="mt-6 space-y-6">
        <div className="space-y-2.5">
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Theme Appearance
          </span>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleToggleTheme(false)}
              className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 text-xs font-semibold transition-colors ${
                !darkMode
                  ? "border-primary bg-accent text-primary"
                  : "border-border bg-background text-foreground hover:bg-secondary"
              }`}
            >
              <Sun className="h-4 w-4" />
              Light mode
            </button>
            <button
              type="button"
              onClick={() => handleToggleTheme(true)}
              className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 text-xs font-semibold transition-colors ${
                darkMode
                  ? "border-primary bg-accent text-primary"
                  : "border-border bg-background text-foreground hover:bg-secondary"
              }`}
            >
              <Moon className="h-4 w-4" />
              Dark mode
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Application Destinations
          </span>
          <div className="space-y-2.5">
            <Link
              href="/dashboard"
              className="flex cursor-pointer items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-xs font-medium transition-colors hover:bg-secondary"
            >
              <span className="flex items-center gap-2.5">
                <LayoutGrid className="h-4 w-4 text-primary" />
                Workspace Dashboard
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>

            <Link
              href="/"
              className="flex cursor-pointer items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-xs font-medium transition-colors hover:bg-secondary"
            >
              <span className="flex items-center gap-2.5">
                <ExternalLink className="h-4 w-4 text-primary" />
                Marketing Storefront
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>

            <Link
              href="/#calculator"
              className="flex cursor-pointer items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-xs font-medium transition-colors hover:bg-secondary"
            >
              <span className="flex items-center gap-2.5">
                <Sliders className="h-4 w-4 text-primary" />
                Live Price Calculator
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>

            {canAccessAdmin && (
              <Link
                href="/admin"
                className="flex cursor-pointer items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-xs font-medium transition-colors hover:bg-secondary"
              >
                <span className="flex items-center gap-2.5">
                  <Printer className="h-4 w-4 text-primary" />
                  Production Admin Console
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </SettingsShell>
  );
}
