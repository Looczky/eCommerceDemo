import type { NextRequest } from "next/server";
import { ADMIN_COOKIE_NAME } from "@/contracts/admin";
import { requireAdminSession } from "@/lib/server/admin/auth";
import { adminEndpoint } from "@/lib/server/admin/errors";
import { json } from "@/lib/server/http";
import { assertNoQuery } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return adminEndpoint(async () => {
    const admin = await requireAdminSession(request.cookies.get(ADMIN_COOKIE_NAME)?.value);
    assertNoQuery(request.nextUrl.searchParams);
    return json({ admin });
  });
}
