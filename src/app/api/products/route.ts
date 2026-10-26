import { listProducts, parseCatalogFilters } from "@/lib/server/catalog";
import { endpoint, json } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return endpoint(async () => json(await listProducts(parseCatalogFilters(new URL(request.url).searchParams))));
}
