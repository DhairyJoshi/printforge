"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calculator,
  Grid2X2,
  Layers,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  Printer,
  Settings,
  UserCog,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";

function getInitials(fullName: string | null, email: string): string {
  const source = fullName?.trim() || email.split("@")[0] || "U";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function Navbar() {
  const router = useRouter();
  const toast = useToast();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    try {
      const supabase = createSupabaseBrowserClient();
      supabase.auth.getUser().then(({ data }) => {
        if (!mounted) return;
        setUserEmail(data.user?.email ?? null);
        const fullName = data.user?.user_metadata?.full_name;
        setUserName(typeof fullName === "string" ? fullName : null);
      });

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!mounted) return;
        setUserEmail(session?.user?.email ?? null);
        const fullName = session?.user?.user_metadata?.full_name;
        setUserName(typeof fullName === "string" ? fullName : null);
      });

      return () => {
        mounted = false;
        subscription.unsubscribe();
      };
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (!userMenuOpen) return;

    function handleOutsideClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setUserMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [userMenuOpen]);

  async function handleSignOut() {
    setUserMenuOpen(false);
    setMobileOpen(false);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      setUserEmail(null);
      setUserName(null);
      toast.info("Signed out of your workspace.");
      router.refresh();
    } catch {
    }
  }

  const navLinks = [
    { href: "/#divisions", label: "6 Divisions", icon: Grid2X2 },
    { href: "/#calculator", label: "Price Calculator", icon: Calculator },
    { href: "/gallery", label: "Work Gallery", icon: Layers },
  ];

  const initials = useMemo(
    () => (userEmail ? getInitials(userName, userEmail) : ""),
    [userEmail, userName],
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-card/90 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex cursor-pointer items-center">
          <Image
            src="/PrintForgeLogoFull.svg"
            alt="PrintForge"
            width={190}
            height={76}
            priority
            className="h-12 w-auto"
          />
        </Link>

        <nav className="hidden items-center gap-1.5 md:flex" aria-label="Main navigation">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex h-9 cursor-pointer items-center rounded-full px-3.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          {userEmail ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                aria-label="Open user menu"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-primary/25 bg-accent font-heading text-sm font-bold text-primary shadow-2xs transition-transform hover:scale-105"
              >
                {initials}
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  aria-label="User menu"
                  className="absolute right-0 top-14 z-50 w-60 rounded-2xl border border-border bg-card p-2 text-foreground shadow-xl"
                >
                  <div className="border-b border-border/70 px-3 py-2.5">
                    {userName && (
                      <p className="truncate text-sm font-semibold">{userName}</p>
                    )}
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      {userEmail}
                    </p>
                  </div>

                  <div className="py-1.5">
                    <Link
                      href="/dashboard"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                    >
                      <LayoutGrid className="h-4 w-4 text-primary" />
                      Dashboard
                    </Link>

                    <Link
                      href="/settings/user"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                    >
                      <UserCog className="h-4 w-4 text-primary" />
                      User settings
                    </Link>

                    <Link
                      href="/settings/app"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                    >
                      <Settings className="h-4 w-4 text-primary" />
                      App settings
                    </Link>

                    <Link
                      href="/admin"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                    >
                      <Printer className="h-4 w-4 text-primary" />
                      Admin Console
                    </Link>
                  </div>

                  <div className="border-t border-border/70 pt-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10"
                    >
                      <LogOut className="h-4 w-4" />
                      Log out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              className="hidden h-9 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 md:inline-flex"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground md:hidden"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-border bg-card px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-2" aria-label="Mobile navigation">
            {navLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground hover:bg-secondary"
                >
                  <Icon className="h-4 w-4 text-primary" />
                  {item.label}
                </Link>
              );
            })}
            {!userEmail && (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="mt-1 inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
              >
                <LogIn className="h-4 w-4" />
                Sign In
              </Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
