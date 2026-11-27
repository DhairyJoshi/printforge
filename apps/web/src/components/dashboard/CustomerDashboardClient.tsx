"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Award,
  Bike,
  Calculator,
  CheckCircle2,
  ExternalLink,
  FileDown,
  FolderKanban,
  Home,
  LayoutGrid,
  Loader2,
  LogOut,
  MessageSquareWarning,
  PackageCheck,
  PenTool,
  Plus,
  Printer,
  RefreshCw,
  Ruler,
  Scissors,
  Search,
  Settings,
  Stamp,
  Sticker,
  Tag,
  Trash2,
  UploadCloud,
  UserCog,
  X,
} from "lucide-react";
import {
  formatInrFromPaise,
  hasPlatformPermission,
  type UserRole,
} from "@printforge/domain";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useToast } from "@/components/ui/ToastProvider";

export interface DashboardOrder {
  id: string;
  orderNumber: string;
  pipelineStatus: string;
  currency: string;
  taxLabel: string;
  totalIncTaxPaise: number;
  createdAt: string;
  items: {
    id: string;
    productSlug: string;
    productName: string;
    quantity: number;
    configSnapshotJson: Record<string, unknown>;
    proofs: {
      id: string;
      version: number;
      status: string;
      customerNotes: string | null;
      approvedAt: string | null;
    }[];
  }[];
}

export interface DashboardSavedDesign {
  id: string;
  name: string;
  productSlug: string;
  productName: string;
  configJson: Record<string, unknown>;
  preflightStatus: string;
  previewUrl?: string | null;
  updatedAt: string;
}

export interface DashboardDivisionShortcut {
  slug: string;
  name: string;
  heroImageUrl: string | null;
}

export interface DashboardProductCard {
  slug: string;
  name: string;
  summary: string;
  divisionSlug: string;
  divisionName: string;
  defaultWidthMm: number;
  defaultHeightMm: number;
  dpi: number;
}

interface CustomerDashboardClientProps {
  profile: {
    email: string;
    fullName: string | null;
    phone: string | null;
    role: string;
  };
  organization: {
    name: string;
    billingEmail: string;
    gstin: string | null;
  };
  orders: DashboardOrder[];
  savedDesigns: DashboardSavedDesign[];
  divisions: DashboardDivisionShortcut[];
  products: DashboardProductCard[];
}

type DashboardSection = "home" | "projects" | "templates" | "orders";

const DIVISION_SHORTCUT_META: Record<
  string,
  { label: string; icon: typeof Sticker }
> = {
  "labels-stickers": {
    label: "Stickers",
    icon: Sticker,
  },
  "race-event-numbers": {
    label: "Race Bibs",
    icon: Tag,
  },
  "mtb-boards": {
    label: "MTB Boards",
    icon: Bike,
  },
  stamps: {
    label: "Stamps",
    icon: Stamp,
  },
  trophies: {
    label: "Trophies",
    icon: Award,
  },
  "laser-cut-work": {
    label: "Laser Cut",
    icon: Scissors,
  },
};

function DivisionFilterPills({
  divisions,
  activeSlug,
  onSelect,
}: {
  divisions: DashboardDivisionShortcut[];
  activeSlug: string;
  onSelect: (slug: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <button
        type="button"
        onClick={() => onSelect("all")}
        className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
          activeSlug === "all"
            ? "border-primary bg-primary text-primary-foreground"
            : "border-border bg-card text-muted-foreground hover:text-foreground"
        }`}
      >
        All
      </button>
      {divisions.map((div) => (
        <button
          key={div.slug}
          type="button"
          onClick={() => onSelect(div.slug)}
          className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            activeSlug === div.slug
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          {div.name}
        </button>
      ))}
    </div>
  );
}

function ProductTemplateCardGrid({
  products,
  onNavigate,
}: {
  products: DashboardProductCard[];
  onNavigate?: () => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {products.map((prod) => (
        <article
          key={prod.slug}
          className="group flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-4 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
        >
          <div>
            <div className="mb-3 overflow-hidden rounded-xl border border-border/60 bg-muted/40 p-1.5">
              <Image
                src={`/gallery/${prod.divisionSlug}.jpg`}
                alt={prod.name}
                width={420}
                height={220}
                className="h-32 w-full rounded-lg object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
            </div>
            <span className="inline-flex rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-medium text-accent-foreground">
              {prod.divisionName}
            </span>
            <h3 className="mt-1.5 font-heading text-base font-bold tracking-tight">
              {prod.name}
            </h3>
            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
              {prod.defaultWidthMm}×{prod.defaultHeightMm}mm · {prod.dpi} DPI
            </p>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <Link
              href={`/design/${prod.slug}`}
              onClick={onNavigate}
              className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              <PenTool className="h-3.5 w-3.5" />
              Design Now
            </Link>
            <Link
              href={`/configure/${prod.slug}`}
              onClick={onNavigate}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-full border border-border px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
            >
              Specs
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}

export function CustomerDashboardClient({
  profile,
  organization,
  orders,
  savedDesigns,
  divisions,
  products,
}: CustomerDashboardClientProps) {
  const router = useRouter();
  const toast = useToast();
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const [section, setSection] = useState<DashboardSection>("home");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeDivisionFilter, setActiveDivisionFilter] = useState<string>("all");

  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [modalDivisionFilter, setModalDivisionFilter] = useState<string>("all");

  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDeleteDesign, setPendingDeleteDesign] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [deletedDesignIds, setDeletedDesignIds] = useState<string[]>([]);
  const [revisionNotesByProof, setRevisionNotesByProof] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    if (!avatarMenuOpen) return;

    function handleOutsideClick(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setAvatarMenuOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAvatarMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [avatarMenuOpen]);

  useEffect(() => {
    if (!createModalOpen) return;

    function handleModalEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setCreateModalOpen(false);
      }
    }

    document.addEventListener("keydown", handleModalEscape);
    return () => {
      document.removeEventListener("keydown", handleModalEscape);
    };
  }, [createModalOpen]);

  const pendingProofCount = useMemo(
    () =>
      orders.reduce(
        (sum, o) =>
          sum +
          o.items.reduce(
            (iSum, item) =>
              iSum + item.proofs.filter((p) => p.status === "pending").length,
            0,
          ),
        0,
      ),
    [orders],
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesDivision =
        activeDivisionFilter === "all" || p.divisionSlug === activeDivisionFilter;
      const matchesSearch =
        !normalizedQuery ||
        p.name.toLowerCase().includes(normalizedQuery) ||
        p.divisionName.toLowerCase().includes(normalizedQuery);
      return matchesDivision && matchesSearch;
    });
  }, [activeDivisionFilter, normalizedQuery, products]);

  const modalFilteredProducts = useMemo(() => {
    if (modalDivisionFilter === "all") return products;
    return products.filter((p) => p.divisionSlug === modalDivisionFilter);
  }, [modalDivisionFilter, products]);

  const filteredDesigns = useMemo(() => {
    return savedDesigns.filter((d) => {
      if (deletedDesignIds.includes(d.id)) return false;
      const matchesSearch =
        !normalizedQuery ||
        d.name.toLowerCase().includes(normalizedQuery) ||
        d.productName.toLowerCase().includes(normalizedQuery);
      return matchesSearch;
    });
  }, [deletedDesignIds, normalizedQuery, savedDesigns]);

  const filteredOrders = useMemo(() => {
    if (!normalizedQuery) return orders;
    return orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(normalizedQuery) ||
        o.items.some((i) =>
          i.productName.toLowerCase().includes(normalizedQuery),
        ),
    );
  }, [normalizedQuery, orders]);

  const displayName =
    profile.fullName?.trim() || profile.email.split("@")[0] || "Creator";
  const avatarInitials = useMemo(() => {
    const parts = displayName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
    }
    return displayName.slice(0, 2).toUpperCase();
  }, [displayName]);

  const leadProductSlug = products[0]?.slug ?? "custom-vinyl-sticker";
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

  function getLeadProductForDivision(divisionSlug: string): string {
    return (
      products.find((p) => p.divisionSlug === divisionSlug)?.slug ??
      leadProductSlug
    );
  }

  async function handleSignOut() {
    setAvatarMenuOpen(false);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      toast.info("Signed out of your workspace.");
      router.push("/");
      router.refresh();
    } catch {
    }
  }

  async function handleApproveProof(proofId: string) {
    setBusyId(proofId);
    try {
      const res = await fetch(`/api/v1/proofs/${proofId}/approve`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Approval failed.");
        return;
      }
      toast.success(
        `Proof approved for ${json.orderNumber}. Production is now unlocked!`,
      );
      router.refresh();
    } catch {
      toast.error("Network error approving proof.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRequestChanges(proofId: string) {
    const notes = (revisionNotesByProof[proofId] ?? "").trim();
    if (notes.length < 3) {
      toast.error(
        "Enter revision notes (at least 3 characters) before requesting changes.",
      );
      return;
    }
    setBusyId(proofId);
    try {
      const res = await fetch(`/api/v1/proofs/${proofId}/request-changes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Could not submit revision request.");
        return;
      }
      toast.success(`Change request submitted for ${json.orderNumber}.`);
      router.refresh();
    } catch {
      toast.error("Network error requesting changes.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleReorder(orderId: string) {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/v1/orders/${orderId}/reorder`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.fallbackDesignerUrl) {
          router.push(json.fallbackDesignerUrl);
          return;
        }
        toast.error(json.error ?? "Reorder failed.");
        return;
      }
      if (json.checkoutUrl) {
        window.location.assign(json.checkoutUrl);
      }
    } catch {
      toast.error("Network error starting reorder.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDeleteDesign() {
    if (!pendingDeleteDesign) return;
    const { id: designId, name: designName } = pendingDeleteDesign;
    setBusyId(`del-${designId}`);
    try {
      const res = await fetch(`/api/v1/designs/${encodeURIComponent(designId)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Failed to delete design.");
        return;
      }
      setDeletedDesignIds((prev) => [...prev, designId]);
      setPendingDeleteDesign(null);
      toast.success(`Deleted "${designName}".`);
      router.refresh();
    } catch {
      toast.error("Network error deleting design.");
    } finally {
      setBusyId(null);
    }
  }

  const railNavItems: {
    id: DashboardSection;
    label: string;
    icon: typeof Home;
    badge?: number;
  }[] = [
    { id: "home", label: "Home", icon: Home },
    { id: "projects", label: "Projects", icon: FolderKanban },
    { id: "templates", label: "Templates", icon: LayoutGrid },
    {
      id: "orders",
      label: "Orders",
      icon: PackageCheck,
      badge: pendingProofCount > 0 ? pendingProofCount : undefined,
    },
  ];

  const showDesignsSection = section === "home" || section === "projects";
  const showTemplatesSection = section === "templates" || section === "home";
  const showOrdersSection = section === "home" || section === "orders";

  return (
    <div className="flex min-h-screen flex-col bg-background lg:flex-row">
      {/* Slim Vertical Left Navigation Rail */}
      <aside className="flex w-full shrink-0 items-center justify-between border-b border-border/80 bg-card px-3 py-2.5 lg:sticky lg:top-0 lg:h-screen lg:w-20 lg:flex-col lg:border-b-0 lg:border-r lg:px-2 lg:py-4">
        <div className="flex items-center gap-2 lg:flex-col lg:gap-3">
          <button
            type="button"
            title="Create a design"
            aria-label="Create a design"
            onClick={() => {
              setModalDivisionFilter("all");
              setCreateModalOpen(true);
            }}
            className="group flex cursor-pointer flex-col items-center gap-1"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform group-hover:scale-105">
              <Plus className="h-5 w-5" />
            </span>
            <span className="hidden text-[10px] font-semibold text-foreground lg:block">
              Create
            </span>
          </button>

          <nav
            aria-label="Dashboard sections"
            className="flex items-center gap-1 lg:flex-col lg:gap-1.5"
          >
            {railNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`relative flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-[10px] font-medium transition-colors lg:w-15 ${
                    isActive
                      ? "bg-accent text-primary shadow-2xs"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="absolute right-1.5 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[9px] font-bold text-primary-foreground">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Subtle Storefront / Calculator Bottom Icons */}
        <div className="flex items-center gap-1.5 lg:flex-col lg:gap-2">
          <Link
            href="/#calculator"
            title="Price Calculator"
            aria-label="Price Calculator"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <Calculator className="h-4 w-4" />
          </Link>
          <Link
            href="/"
            title="Marketing Storefront"
            aria-label="Marketing Storefront"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <ExternalLink className="h-4 w-4" />
          </Link>
        </div>
      </aside>

      {/* Main Workspace Area */}
      <div className="min-w-0 flex-1">
        {/* Vibrant Cobalt Hero Header */}
        <section className="dashboard-hero-banner relative px-5 pb-8 pt-5 sm:px-8 sm:pt-6">
          {/* Top Bar inside Hero: Brand + User Avatar Dropdown */}
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <Link
              href="/"
              className="inline-flex h-14 cursor-pointer items-center rounded-full bg-card/95 px-5 shadow-sm transition-transform hover:scale-[1.02]"
            >
              <Image
                src="/PrintForgeLogoFull.svg"
                alt="PrintForge"
                width={175}
                height={70}
                priority
                className="h-10 w-auto"
              />
            </Link>

            {/* User Avatar Trigger + Dropdown Menu */}
            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={avatarMenuOpen}
                aria-label="Open account menu"
                onClick={() => setAvatarMenuOpen((prev) => !prev)}
                className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full border-2 border-white/80 bg-card font-heading text-sm font-bold text-primary shadow-md transition-transform hover:scale-105"
              >
                {avatarInitials}
              </button>

              {avatarMenuOpen && (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="absolute right-0 top-16 z-40 w-64 rounded-2xl border border-border bg-card p-2 text-foreground shadow-xl"
                >
                  <div className="border-b border-border/70 px-3 py-2.5">
                    <p className="truncate text-sm font-semibold">{displayName}</p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      {profile.email}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-primary">
                      {organization.name}
                    </p>
                  </div>

                  <div className="py-1.5">
                    <Link
                      href="/settings/user"
                      role="menuitem"
                      onClick={() => setAvatarMenuOpen(false)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                    >
                      <UserCog className="h-4 w-4 text-primary" />
                      User settings
                    </Link>

                    <Link
                      href="/settings/app"
                      role="menuitem"
                      onClick={() => setAvatarMenuOpen(false)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                    >
                      <Settings className="h-4 w-4 text-primary" />
                      App settings
                    </Link>

                    {canAccessAdmin && (
                      <Link
                        href="/admin"
                        role="menuitem"
                        onClick={() => setAvatarMenuOpen(false)}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                      >
                        <Printer className="h-4 w-4 text-primary" />
                        Admin Console
                      </Link>
                    )}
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
          </div>

          {/* Centered Creative Hero Content + Search Bar */}
          <div className="mx-auto mt-6 flex max-w-2xl flex-col items-center text-center">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-white drop-shadow-xs sm:text-4xl">
              What will you print today, {displayName.split(/\s+/)[0]}?
            </h1>

            {/* Pill Search Input */}
            <div className="relative mt-6 w-full max-w-xl text-foreground">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search anything — saved designs, templates, or orders"
                aria-label="Search dashboard"
                className="h-12 w-full rounded-full border border-border/80 bg-card pl-11 pr-5 text-sm shadow-lg placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>
        </section>

        {/* Quick Format Icon Dock */}
        <section className="mx-auto max-w-6xl px-5 pt-2 sm:px-8">
          <div className="flex items-start justify-start gap-4 overflow-x-auto pb-3 sm:justify-center">
            <button
              type="button"
              onClick={() => {
                setActiveDivisionFilter("all");
                setSection("templates");
              }}
              className="group flex shrink-0 cursor-pointer flex-col items-center gap-2 text-center"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card text-primary shadow-2xs transition-transform group-hover:-translate-y-0.5">
                <LayoutGrid className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium text-foreground">
                Templates
              </span>
            </button>

            {divisions.map((div) => {
              const meta = DIVISION_SHORTCUT_META[div.slug] ?? {
                label: div.name,
                icon: Sticker,
              };
              const Icon = meta.icon;
              return (
                <Link
                  key={div.slug}
                  href={`/design/${getLeadProductForDivision(div.slug)}`}
                  className="group flex shrink-0 cursor-pointer flex-col items-center gap-2 text-center"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card text-primary shadow-2xs transition-transform group-hover:-translate-y-0.5">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-medium text-foreground">
                    {meta.label}
                  </span>
                </Link>
              );
            })}

            <Link
              href={`/configure/${leadProductSlug}`}
              className="group flex shrink-0 cursor-pointer flex-col items-center gap-2 text-center"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card text-foreground shadow-2xs transition-transform group-hover:-translate-y-0.5">
                <Ruler className="h-5 w-5 text-primary" />
              </span>
              <span className="text-[11px] font-medium text-foreground">
                Custom size
              </span>
            </Link>

            <Link
              href={`/design/${leadProductSlug}`}
              className="group flex shrink-0 cursor-pointer flex-col items-center gap-2 text-center"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card text-foreground shadow-2xs transition-transform group-hover:-translate-y-0.5">
                <UploadCloud className="h-5 w-5 text-primary" />
              </span>
              <span className="text-[11px] font-medium text-foreground">
                Upload
              </span>
            </Link>
          </div>
        </section>

        {/* Main Scroll Sections */}
        <div className="mx-auto max-w-6xl space-y-10 px-5 py-6 sm:px-8">
          {/* Continue Designing / Saved Designs */}
          {showDesignsSection && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-heading text-xl font-bold tracking-tight">
                  Continue designing
                </h2>
                {section === "home" && savedDesigns.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSection("projects")}
                    className="cursor-pointer text-xs font-semibold text-primary hover:underline"
                  >
                    See all ({filteredDesigns.length})
                  </button>
                )}
              </div>

              {filteredDesigns.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card p-8 text-center">
                  <p className="text-sm font-semibold text-foreground">
                    No saved designs yet
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    Pick any format icon above to start creating, then save it
                    to resume anytime.
                  </p>
                  <Link
                    href={`/design/${leadProductSlug}`}
                    className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-2xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Start your first design
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {filteredDesigns.map((design) => {
                    const w = Number(design.configJson.widthMm) || 80;
                    const h = Number(design.configJson.heightMm) || 80;
                    const m = String(design.configJson.materialId ?? "");
                    const o = String(design.configJson.orientation ?? "landscape");
                    const q = Number(design.configJson.quantity) || 25;
                    const designHref = `/design/${design.productSlug}?w=${w}&h=${h}&m=${encodeURIComponent(m)}&o=${o}&q=${q}&designId=${encodeURIComponent(design.id)}`;

                    return (
                      <article
                        key={design.id}
                        className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-2xs transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                      >
                        <div className="studio-desk-grid relative flex h-36 items-center justify-center overflow-hidden border-b border-border/70 p-4">
                          <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-card/90 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-foreground shadow-2xs">
                            {design.preflightStatus}
                          </span>

                          <button
                            type="button"
                            aria-label={`Delete ${design.name}`}
                            title={`Delete ${design.name}`}
                            onClick={() =>
                              setPendingDeleteDesign({
                                id: design.id,
                                name: design.name,
                              })
                            }
                            className="absolute right-2.5 top-2.5 z-20 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-border/80 bg-card/90 text-muted-foreground shadow-2xs transition-colors hover:border-destructive/50 hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>

                          <Link
                            href={designHref}
                            className="flex h-full w-full cursor-pointer items-center justify-center"
                          >
                            {design.previewUrl ? (
                              <img
                                src={design.previewUrl}
                                alt={`${design.name} preview`}
                                className="h-full max-h-28 w-auto rounded-sm bg-white object-contain shadow-sm transition-transform group-hover:scale-[1.03]"
                              />
                            ) : (
                              <div className="flex h-20 w-32 flex-col items-center justify-center rounded-md border border-border bg-card px-2 text-center shadow-sm transition-transform group-hover:scale-[1.03]">
                                <span className="line-clamp-1 font-heading text-xs font-bold text-foreground">
                                  {design.name}
                                </span>
                                <span className="mt-1 font-mono text-[10px] text-primary">
                                  {w}×{h}mm
                                </span>
                              </div>
                            )}
                          </Link>
                        </div>

                        <Link
                          href={designHref}
                          className="flex cursor-pointer items-center justify-between p-3.5"
                        >
                          <div className="min-w-0">
                            <h3 className="truncate font-heading text-sm font-bold">
                              {design.name}
                            </h3>
                            <p className="truncate font-mono text-[11px] text-muted-foreground">
                              {design.productName} · {q} qty
                            </p>
                          </div>
                          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
                        </Link>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Templates / Formats Grid */}
          {showTemplatesSection && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-xl font-bold tracking-tight">
                    Print templates by division
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Filter by division or jump straight into custom millimeter
                    sizing.
                  </p>
                </div>

                <DivisionFilterPills
                  divisions={divisions}
                  activeSlug={activeDivisionFilter}
                  onSelect={setActiveDivisionFilter}
                />
              </div>

              <ProductTemplateCardGrid products={filteredProducts} />
            </section>
          )}

          {/* Orders & Proof Approvals */}
          {showOrdersSection && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-xl font-bold tracking-tight">
                    Orders &amp; proof approvals ({filteredOrders.length})
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Review v1/v2 digital proofs, download GST invoices, or
                    reorder previous jobs.
                  </p>
                </div>
                <Link
                  href="/#calculator"
                  className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-4 text-xs font-semibold text-primary transition-colors hover:bg-secondary"
                >
                  + New Custom Order
                </Link>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
                  No matching orders found yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredOrders.map((order) => (
                    <article
                      key={order.id}
                      className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-4">
                        <div>
                          <div className="flex items-center gap-2.5">
                            <h3 className="font-mono text-base font-bold">
                              {order.orderNumber}
                            </h3>
                            <span className="rounded-full bg-accent px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-accent-foreground">
                              {order.pipelineStatus}
                            </span>
                          </div>
                          <p className="mt-1 font-mono text-xs text-muted-foreground">
                            Placed {order.createdAt.slice(0, 10)} · Total{" "}
                            <strong className="text-foreground">
                              {formatInrFromPaise(order.totalIncTaxPaise)}
                            </strong>{" "}
                            (incl. {order.taxLabel})
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <a
                            href={`/api/v1/orders/${order.id}/invoice`}
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-medium transition-colors hover:bg-secondary"
                          >
                            <FileDown className="h-3.5 w-3.5 text-primary" />
                            Invoice PDF
                          </a>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleReorder(order.id)}
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
                          >
                            {busyId === order.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            One-Click Reorder
                          </button>
                        </div>
                      </div>

                      {order.items.map((item) => {
                        const latestProof = item.proofs[0];
                        const w = item.configSnapshotJson.widthMm ?? "-";
                        const h = item.configSnapshotJson.heightMm ?? "-";

                        return (
                          <div key={item.id} className="mt-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                              <span className="font-medium">
                                {item.productName} ({String(w)}×{String(h)}mm ·{" "}
                                {item.quantity} units)
                              </span>
                              {latestProof && (
                                <span className="font-mono text-xs text-muted-foreground">
                                  Proof v{latestProof.version}:{" "}
                                  <strong className="uppercase text-foreground">
                                    {latestProof.status.replace("_", " ")}
                                  </strong>
                                </span>
                              )}
                            </div>

                            {latestProof && latestProof.status === "pending" && (
                              <div className="rounded-xl border border-primary/30 bg-accent/40 p-4">
                                <p className="font-mono text-xs font-semibold uppercase text-accent-foreground">
                                  Action Required — Review Proof v{latestProof.version}
                                </p>
                                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                                  <button
                                    type="button"
                                    disabled={busyId === latestProof.id}
                                    onClick={() => handleApproveProof(latestProof.id)}
                                    className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:opacity-60"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Approve Proof &amp; Unlock Production
                                  </button>

                                  <div className="flex flex-1 gap-2">
                                    <input
                                      type="text"
                                      placeholder="Need a tweak? Describe revision..."
                                      value={revisionNotesByProof[latestProof.id] ?? ""}
                                      onChange={(e) =>
                                        setRevisionNotesByProof((prev) => ({
                                          ...prev,
                                          [latestProof.id]: e.target.value,
                                        }))
                                      }
                                      className="h-9 flex-1 rounded-full border border-input bg-background px-3.5 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                                    />
                                    <button
                                      type="button"
                                      disabled={busyId === latestProof.id}
                                      onClick={() =>
                                        handleRequestChanges(latestProof.id)
                                      }
                                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-medium hover:bg-secondary disabled:opacity-60"
                                    >
                                      <MessageSquareWarning className="h-3.5 w-3.5 text-primary" />
                                      Request Changes
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Create Design Modal (Print Templates by Division) */}
      {createModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Print templates by division"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setCreateModalOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-border/70 px-6 py-4">
              <div>
                <h2 className="font-heading text-xl font-bold tracking-tight">
                  Print templates by division
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Choose a calibrated division template to open the studio or
                  customize millimeter specifications.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close templates modal"
                onClick={() => setCreateModalOpen(false)}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-6">
              <DivisionFilterPills
                divisions={divisions}
                activeSlug={modalDivisionFilter}
                onSelect={setModalDivisionFilter}
              />

              <ProductTemplateCardGrid
                products={modalFilteredProducts}
                onNavigate={() => setCreateModalOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDeleteDesign)}
        title="Delete saved design?"
        description={
          pendingDeleteDesign
            ? `Permanently delete "${pendingDeleteDesign.name}" from your saved designs? Past orders placed with this design will remain intact.`
            : ""
        }
        confirmLabel="Delete design"
        cancelLabel="Keep design"
        variant="danger"
        loading={
          pendingDeleteDesign
            ? busyId === `del-${pendingDeleteDesign.id}`
            : false
        }
        onConfirm={handleConfirmDeleteDesign}
        onCancel={() => setPendingDeleteDesign(null)}
      />
    </div>
  );
}
