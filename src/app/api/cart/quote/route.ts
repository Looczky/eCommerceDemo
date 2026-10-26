import { quoteCart } from "@/lib/server/cart";
import { endpoint, json, readMutation } from "@/lib/server/http";
import { assertNoQuery, parseQuoteRequest } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return endpoint(async () => {
    const body = parseQuoteRequest(await readMutation(request));
    assertNoQuery(new URL(request.url).searchParams);
    return json({ quote: await quoteCart(body.items) });
  });
}
