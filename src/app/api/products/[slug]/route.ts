import { getProductBySlug } from "@/lib/server/catalog";
import { ApiError } from "@/lib/server/errors";
import { endpoint, json } from "@/lib/server/http";
import { assertNoQuery } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  return endpoint(async () => {
    assertNoQuery(new URL(request.url).searchParams);
    const { slug } = await context.params;
    const product = await getProductBySlug(slug);
    if (!product) throw new ApiError("PRODUCT_NOT_FOUND", "Product not found.");
    return json({ product });
  });
}
