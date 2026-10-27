import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE_NAME } from "@/contracts/admin";
import { logoutAdmin, requireAdminSession } from "@/lib/server/admin/auth";
import { adminEndpoint } from "@/lib/server/admin/errors";
import { PRIVATE_HEADERS, readMutation } from "@/lib/server/http";
import { assertNoQuery, object } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return adminEndpoint(async () => {
    const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
    await requireAdminSession(token);
    object(await readMutation(request), [], "");
    assertNoQuery(request.nextUrl.searchParams);
    await logoutAdmin(token);
    const response = new NextResponse(null, { status: 204, headers: PRIVATE_HEADERS });
    response.cookies.set(ADMIN_COOKIE_NAME, "", {
      httpOnly: true, sameSite: "strict", path: "/", maxAge: 0, expires: new Date(0),
      secure: process.env.APP_ORIGIN?.startsWith("https://") ?? false,
    });
    return response;
  });
}
