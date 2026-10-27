import type { NextRequest } from "next/server";
import { ADMIN_COOKIE_NAME, ORDER_COMPLETION_STATUSES, type OrderCompletionStatus } from "@/contracts/admin";
import { requireAdminSession } from "@/lib/server/admin/auth";
import { AdminError, adminEndpoint, invalidAdmin } from "@/lib/server/admin/errors";
import { setAdminOrderCompletion } from "@/lib/server/admin/orders";
import { json, readMutation } from "@/lib/server/http";
import { assertNoQuery, object } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, context: { params: Promise<{ orderId: string }> }) {
  return adminEndpoint(async () => {
    const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
    await requireAdminSession(token);
    const body = object(await readMutation(request), ["completionStatus"], "");
    assertNoQuery(request.nextUrl.searchParams);
    if (typeof body.completionStatus !== "string" || !ORDER_COMPLETION_STATUSES.includes(body.completionStatus as OrderCompletionStatus)) invalidAdmin("completionStatus", "Choose Pending or Completed.");
    const { orderId } = await context.params;
    const order = await setAdminOrderCompletion(token, orderId, body.completionStatus as OrderCompletionStatus);
    if (!order) throw new AdminError("ORDER_NOT_FOUND", "Order not found.");
    return json({ order });
  });
}
