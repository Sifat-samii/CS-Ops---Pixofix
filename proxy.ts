import { NextResponse } from "next/server";

import { auth } from "./auth";
import { requestPublicOrigin } from "./lib/auth/request-origin";
import { userCanAccessPath } from "./lib/auth/authorization";

export default auth((request) => {
  const user = request.auth?.user;
  const pathname = request.nextUrl.pathname;
  if (!user?.sessionValid) {
    return redirectTo("/login", request);
  }
  if (user.mustChangePassword && pathname !== "/change-password") {
    return redirectTo("/change-password", request);
  }
  if (
    pathname !== "/change-password" &&
    !userCanAccessPath(user.role, pathname)
  ) {
    return redirectTo("/workspace/support-desk?notice=forbidden", request);
  }
  return NextResponse.next();
});

function redirectTo(
  path: string,
  request: { headers: Headers; nextUrl: URL },
) {
  const origin = requestPublicOrigin({
    configuredOrigin: process.env.AUTH_URL,
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    forwardedProto: request.headers.get("x-forwarded-proto"),
    fallbackOrigin: request.nextUrl.origin,
  });
  return NextResponse.redirect(new URL(path, origin));
}

export const config = {
  matcher: [
    "/change-password",
    "/workspace/:path*",
    "/roster",
    "/roster/:path*",
    "/leave",
    "/leave/:path*",
    "/team",
    "/team/:path*",
    "/employee",
    "/employee/:path*",
    "/attendance",
    "/attendance/:path*",
    "/analytics",
    "/clients",
    "/clients/:path*",
    "/notice",
    "/payroll",
    "/notifications",
    "/admin",
    "/admin/:path*",
    "/profile",
    "/sop",
    "/sop/:path*",
  ],
};
