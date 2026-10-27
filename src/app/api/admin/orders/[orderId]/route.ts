import type { NextRequest } from "next/server";
import { ADMIN_COOKIE_NAME } from "@/contracts/admin";
import { requireAdminSession } from "@/lib/server/admin/auth";
import { AdminError, adminEndpoint } from "@/lib/server/admin/errors";
import { getAdminOrder } from "@/lib/server/admin/orders";
import { json } from "@/lib/server/http";
import { assertNoQuery } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ orderId: string }> }) {
  return adminEndpoint(async () => {
    const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
    await requireAdminSession(token);
    assertNoQuery(request.nextUrl.searchParams);
    const { orderId } = await context.params;
    const order = await getAdminOrder(token, orderId);
    if (!order) throw new AdminError("ORDER_NOT_FOUND", "Order not found.");
    return json({ order });
  });
}
