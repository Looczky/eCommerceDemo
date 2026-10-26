import type { NextRequest } from "next/server";
import { GUEST_COOKIE_NAME } from "@/contracts/limits";
import { endpoint, json, readMutation } from "@/lib/server/http";
import { createOrder } from "@/lib/server/orders";
import { assertCheckoutSession } from "@/lib/server/guest";
import { assertNoQuery, idempotencyKey, parseCheckoutRequest } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return endpoint(async () => {
    const value = await readMutation(request);
    assertNoQuery(request.nextUrl.searchParams);
    const key = idempotencyKey(request.headers.get("Idempotency-Key"));
    const body = parseCheckoutRequest(value);
    assertCheckoutSession(request.cookies.get(GUEST_COOKIE_NAME)?.value, request.headers.get("Checkout-Session"));
    const result = await createOrder(body, key, request.cookies.get(GUEST_COOKIE_NAME)?.value);
    return json({ order: result.order }, result.replayed ? 200 : 201, result.replayed
      ? { "Idempotency-Replayed": "true" }
      : { Location: `/api/orders/${result.order.id}` });
  });
}
