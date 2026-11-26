import path from "node:path";
import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  /* config options here */
  transpilePackages: ["@printforge/domain", "@printforge/db"],
  serverExternalPackages: ["pdfkit", "@resvg/resvg-js", "sharp"],
  outputFileTracingIncludes: {
    "/api/**/*": ["./assets/fonts/**/*"],
  },
  cacheComponents: true,
  partialPrefetching: true,
  env: {
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
  },
  turbopack: {
    root: path.resolve(__dirname, "../.."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};
export default nextConfig;
