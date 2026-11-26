import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Layers,
  PenTool,
  Ruler,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { DivisionHub } from "@/components/storefront/DivisionHub";
import { Footer } from "@/components/storefront/Footer";
import { Navbar } from "@/components/storefront/Navbar";
import { WorkGallery } from "@/components/storefront/WorkGallery";
import { ProductConfigurator } from "@/components/calculator/ProductConfigurator";
import { getCatalogSnapshot } from "@/server/catalog";

const PLATFORM_FEATURES = [
  {
    icon: Ruler,
    title: "Dynamic Millimeter Sizing",
    description:
      "Configure exact trim dimensions down to the millimeter with automated substrate multipliers and live volume discounts.",
  },
  {
    icon: PenTool,
    title: "Browser Print Studio",
    description:
      "Compose typography, upload logos, and preview locked safe zones and contour bleed directly inside your browser.",
  },
  {
    icon: ShieldCheck,
    title: "Versioned Proof Approval",
    description:
      "Every print job routes through a tracked v1/v2 proof sign-off gate so nothing enters press without your approval.",
  },
  {
    icon: FileSpreadsheet,
    title: "CSV Merge & 300 DPI Engine",
    description:
      "Upload attendee or team CSV rosters to generate variable race bibs and badges as print-ready PDF and 300 DPI PNG packs.",
  },
];

async function StorefrontBody() {
  const catalog = await getCatalogSnapshot();

  return (
    <>
      <DivisionHub divisions={catalog.divisions} products={catalog.products} />

      <section id="calculator" className="border-y border-border/70 bg-secondary/30 py-14">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Instant INR Pricing · Zero Quote Forms
              </span>
              <h2 className="mt-3 font-heading text-2xl font-bold tracking-tight sm:text-3xl">
                Live Parameter Price Calculator
              </h2>
            </div>
            <p className="max-w-md text-sm text-muted-foreground">
              Resize dynamically in millimeters, compare substrates, and unlock
              automatic volume discounts with 18% GST transparency.
            </p>
          </div>

          <ProductConfigurator products={catalog.products} />
        </div>
      </section>

      <WorkGallery divisions={catalog.divisions} items={catalog.gallery} />

      {/* End-of-Page Conversion CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6">
        <div className="studio-hero-gradient flex flex-col items-start justify-between gap-6 rounded-3xl border border-border/70 p-8 shadow-xs sm:flex-row sm:items-center sm:p-10">
          <div className="max-w-xl space-y-2">
            <h2 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">
              Ready to launch your next custom print run?
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Create your workspace account to save reusable designs, approve
              versioned proofs, and reorder bulk runs in one click.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/signup"
              className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
            >
              Create Free Workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              Sign In to Dashboard
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="flex-1">
        {/* Marketing Hero Showcase */}
        <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-8">
          <div className="studio-hero-gradient grid gap-8 rounded-3xl border border-border/70 p-7 shadow-xs sm:p-10 lg:grid-cols-12 lg:items-center lg:p-14">
            <div className="space-y-5 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-card/90 px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-primary" />
                Six Print Divisions · 300 DPI Production Floor
              </div>

              <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-5xl sm:leading-[1.1]">
                Design, Proof &amp; Manufacture Custom Print — Without Guesswork.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Build artwork directly in the interactive browser studio or size
                custom runs in millimeters with live INR + 18% GST pricing and
                versioned production proofs.
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/design/custom-vinyl-sticker"
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                >
                  Open Print Designer
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/#calculator"
                  className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground shadow-2xs transition-colors hover:bg-secondary"
                >
                  Calculate Instant Price
                </Link>
                <Link
                  href="/gallery"
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold text-primary transition-colors hover:bg-accent/70"
                >
                  <Layers className="h-4 w-4" />
                  Work Gallery
                </Link>
              </div>
            </div>

            {/* Studio Guarantee Showcase Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-md">
                <div className="flex items-center justify-between border-b border-border/80 pb-3.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-primary">
                      <Sparkles className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Studio Print Guarantees
                    </span>
                  </div>
                  <ShieldCheck className="h-4 w-4 text-primary" />
                </div>

                <ul className="mt-4 space-y-3 text-sm">
                  <li className="flex items-center justify-between gap-4 rounded-xl bg-secondary/50 px-3.5 py-2.5">
                    <span className="flex items-center gap-2 font-medium">
                      <CheckCircle2 className="h-4 w-4 text-primary" />
                      Custom Millimeter Sizing
                    </span>
                    <span className="rounded-full bg-card px-2.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
                      1mm precision
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-4 rounded-xl bg-secondary/50 px-3.5 py-2.5">
                    <span className="flex items-center gap-2 font-medium">
                      <CheckCircle2 className="h-4 w-4 text-primary" />
                      Automatic Volume Tiers
                    </span>
                    <span className="rounded-full bg-accent px-2.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
                      Up to 35% off
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-4 rounded-xl bg-secondary/50 px-3.5 py-2.5">
                    <span className="flex items-center gap-2 font-medium">
                      <CheckCircle2 className="h-4 w-4 text-primary" />
                      Proof Approval Gate
                    </span>
                    <span className="rounded-full bg-card px-2.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
                      v1, v2 audit
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-4 rounded-xl bg-secondary/50 px-3.5 py-2.5">
                    <span className="flex items-center gap-2 font-medium">
                      <CheckCircle2 className="h-4 w-4 text-primary" />
                      Print &amp; CSV Merge Engine
                    </span>
                    <span className="rounded-full bg-card px-2.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
                      300 DPI PDF
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Marketing Feature Highlights */}
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PLATFORM_FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs"
                >
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="font-heading text-base font-bold tracking-tight">
                    {feat.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <Suspense
          fallback={
            <div className="mx-auto max-w-7xl px-4 py-12 font-mono text-sm text-muted-foreground sm:px-6">
              Loading print divisions and live calculator...
            </div>
          }
        >
          <StorefrontBody />
        </Suspense>
      </main>

      <Footer />
    </div>
  );
}
