import { listCategories } from "@/lib/server/catalog";
import { endpoint, json } from "@/lib/server/http";
import { assertNoQuery } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return endpoint(async () => {
    assertNoQuery(new URL(request.url).searchParams);
    return json(await listCategories());
  });
}
