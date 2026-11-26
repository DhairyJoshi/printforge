import Image from "next/image";
import Link from "next/link";
import { DIVISIONS, STORE_DEFAULTS } from "@printforge/domain";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border/80 bg-card">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-2">
        <div className="space-y-3">
          <Link href="/" className="inline-block cursor-pointer">
            <Image
              src="/PrintForgeLogoFull.svg"
              alt="PrintForge"
              width={140}
              height={56}
              className="h-9 w-auto"
            />
          </Link>
          <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
            Create, proof, and print custom graphics across six specialist
            divisions. Live pricing in {STORE_DEFAULTS.currency} (
            {STORE_DEFAULTS.currencySymbol}) with {Math.round(STORE_DEFAULTS.taxRate * 100)}%{" "}
            {STORE_DEFAULTS.taxLabel}.
          </p>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-foreground">
            Print Divisions
          </p>
          <ul className="grid grid-cols-2 gap-2 text-sm">
            {DIVISIONS.map((div) => (
              <li key={div.slug}>
                <Link
                  href={`/divisions/${div.slug}`}
                  className="cursor-pointer text-muted-foreground transition-colors hover:text-primary"
                >
                  {div.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
