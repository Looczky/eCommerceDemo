import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE_NAME, ADMIN_SESSION_SECONDS } from "@/contracts/admin";
import { loginAdmin, parseAdminLogin } from "@/lib/server/admin/auth";
import { adminEndpoint } from "@/lib/server/admin/errors";
import { PRIVATE_HEADERS, readMutation } from "@/lib/server/http";
import { assertNoQuery } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return adminEndpoint(async () => {
    const value = await readMutation(request);
    assertNoQuery(request.nextUrl.searchParams);
    const result = await loginAdmin(parseAdminLogin(value), request.cookies.get(ADMIN_COOKIE_NAME)?.value);
    const response = NextResponse.json({ admin: result.admin }, { headers: PRIVATE_HEADERS });
    response.cookies.set(ADMIN_COOKIE_NAME, result.token, {
      httpOnly: true, sameSite: "strict", path: "/", maxAge: ADMIN_SESSION_SECONDS,
      expires: new Date(result.admin.expiresAt), secure: process.env.APP_ORIGIN?.startsWith("https://") ?? false,
    });
    return response;
  });
}
