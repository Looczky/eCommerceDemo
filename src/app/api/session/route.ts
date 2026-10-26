import { NextResponse, type NextRequest } from "next/server";
import { GUEST_COOKIE_MAX_AGE_SECONDS, GUEST_COOKIE_NAME } from "@/contracts/limits";
import { checkoutSessionMarker, createGuestToken, isGuestToken } from "@/lib/server/guest";
import { endpoint, PRIVATE_HEADERS, readMutation } from "@/lib/server/http";
import { assertNoQuery, object } from "@/lib/server/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return endpoint(async () => {
    object(await readMutation(request), [], "");
    assertNoQuery(request.nextUrl.searchParams);
    const response = new NextResponse(null, { status: 204, headers: PRIVATE_HEADERS });
    const existing = request.cookies.get(GUEST_COOKIE_NAME)?.value;
    const token = isGuestToken(existing) ? existing : createGuestToken();
    response.headers.set("Checkout-Session", checkoutSessionMarker(token)!);
    if (token !== existing) {
      response.cookies.set(GUEST_COOKIE_NAME, token, {
        httpOnly: true, sameSite: "lax", path: "/", maxAge: GUEST_COOKIE_MAX_AGE_SECONDS,
        secure: process.env.APP_ORIGIN?.startsWith("https://") ?? false,
      });
    }
    return response;
  });
}
