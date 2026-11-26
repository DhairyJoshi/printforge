"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { SettingsShell } from "./SettingsShell";

interface UserSettingsClientProps {
  profile: {
    email: string;
    fullName: string | null;
    phone: string | null;
  };
  organization: {
    name: string;
    gstin: string | null;
  };
}

export function UserSettingsClient({
  profile,
  organization,
}: UserSettingsClientProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(profile.fullName ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [orgName, setOrgName] = useState(organization.name);
  const [gstin, setGstin] = useState(organization.gstin ?? "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          phone: phone || null,
          orgName,
          gstin: gstin || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: json.error ?? "Failed to update user settings.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: "User settings & GST billing details saved.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        message: "Network error saving user settings.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsShell
      activeTab="user"
      userEmail={profile.email}
      orgName={organization.name}
    >
      <div className="border-b border-border/70 pb-4">
        <h1 className="font-heading text-2xl font-bold tracking-tight">
          User settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your profile details, workspace company name, and GSTIN used on
          PrintForge tax invoices.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`mt-5 rounded-2xl border p-3.5 text-sm ${
            feedback.type === "success"
              ? "border-primary/40 bg-accent text-accent-foreground"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Email (Read-Only)
          </label>
          <input
            type="email"
            disabled
            value={profile.email}
            className="h-10 w-full rounded-xl border border-input bg-muted px-3.5 text-xs text-muted-foreground"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="prof-fullname"
            className="text-xs font-medium text-foreground"
          >
            Full Name
          </label>
          <input
            id="prof-fullname"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="h-10 w-full rounded-xl border border-input bg-muted/40 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="prof-phone"
            className="text-xs font-medium text-foreground"
          >
            Phone
          </label>
          <input
            id="prof-phone"
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98..."
            className="h-10 w-full rounded-xl border border-input bg-muted/40 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="prof-org"
            className="text-xs font-medium text-foreground"
          >
            Workspace / Company Name
          </label>
          <input
            id="prof-org"
            type="text"
            required
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            className="h-10 w-full rounded-xl border border-input bg-muted/40 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="prof-gstin"
            className="text-xs font-medium text-foreground"
          >
            GSTIN (for Tax Invoices)
          </label>
          <input
            id="prof-gstin"
            type="text"
            value={gstin}
            onChange={(e) => setGstin(e.target.value.toUpperCase())}
            placeholder="29ABCDE1234F1Z5"
            className="h-10 w-full rounded-xl border border-input bg-muted/40 px-3.5 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-primary px-6 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save User Settings
          </button>
        </div>
      </form>
    </SettingsShell>
  );
}
