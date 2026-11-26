import { NextResponse } from "next/server";
import { getCatalogSnapshot } from "@/server/catalog";

export async function GET() {
  const catalog = await getCatalogSnapshot();
  return NextResponse.json(catalog, {
    status: 200,
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
