import type { NextRequest } from "next/server";
import { ADMIN_COOKIE_NAME } from "@/contracts/admin";
import { requireAdminSession } from "@/lib/server/admin/auth";
import { adminEndpoint } from "@/lib/server/admin/errors";
import { listAdminOrders, parseAdminOrderFilters } from "@/lib/server/admin/orders";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return adminEndpoint(async () => {
    const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
    await requireAdminSession(token);
    return json(await listAdminOrders(token, parseAdminOrderFilters(request.nextUrl.searchParams)));
  });
}
