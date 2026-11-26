import { Suspense } from "react";
import { Footer } from "@/components/storefront/Footer";
import { Navbar } from "@/components/storefront/Navbar";
import { WorkGallery } from "@/components/storefront/WorkGallery";
import { getCatalogSnapshot } from "@/server/catalog";

interface GalleryPageProps {
  searchParams: Promise<{ division?: string }>;
}

async function GalleryContent({
  searchParams,
}: {
  searchParams: Promise<{ division?: string }>;
}) {
  const [catalog, resolvedSearch] = await Promise.all([
    getCatalogSnapshot(),
    searchParams,
  ]);

  return (
    <WorkGallery
      divisions={catalog.divisions}
      items={catalog.gallery}
      initialDivision={resolvedSearch.division ?? "all"}
    />
  );
}

export default function GalleryPage({ searchParams }: GalleryPageProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-7xl px-4 py-12 font-mono text-sm text-muted-foreground sm:px-6">
              Loading gallery specimens...
            </div>
          }
        >
          <GalleryContent searchParams={searchParams} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
