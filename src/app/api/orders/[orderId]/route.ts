import type { NextRequest } from "next/server";
import { GUEST_COOKIE_NAME } from "@/contracts/limits";
import { ApiError } from "@/lib/server/errors";
import { endpoint, json } from "@/lib/server/http";
import { getOrderForGuest } from "@/lib/server/orders";
import { assertNoQuery } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ orderId: string }> }) {
  return endpoint(async () => {
    assertNoQuery(request.nextUrl.searchParams);
    const { orderId } = await context.params;
    const order = await getOrderForGuest(orderId, request.cookies.get(GUEST_COOKIE_NAME)?.value);
    if (!order) throw new ApiError("ORDER_NOT_FOUND", "Order not found.");
    return json({ order });
  });
}
