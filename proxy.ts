import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME, getAuthCookieOptions, verifyToken } from "@/lib/auth";

const PUBLIC_ROUTES = ["/login", "/register"];
const PROTECTED_PREFIXES = ["/dashboard", "/users", "/teams", "/roles", "/profile", "/system-states"];

function clearAuthCookieIfNeeded(response: NextResponse, shouldClear: boolean): NextResponse {
  if (shouldClear) {
    response.cookies.set(AUTH_COOKIE_NAME, "", getAuthCookieOptions(0));
  }
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const payload = token ? verifyToken(token) : null;
  const isAuthenticated = Boolean(payload?.sub ?? payload?.userId);
  const hasInvalidToken = Boolean(token) && !isAuthenticated;
  const isSessionExpiredRedirect =
    pathname === "/login" && searchParams.get("reason") === "session_expired";

  // Allow /login?reason=session_expired to break stale DB-deleted-user loops and clear cookie
  if (isSessionExpiredRedirect) {
    return clearAuthCookieIfNeeded(NextResponse.next(), Boolean(token));
  }

  // If authenticated user tries to access /login or /register, redirect to /dashboard
  if (isAuthenticated && PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`))) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // If unauthenticated user tries to access root '/', redirect to /login
  if (pathname === "/") {
    if (isAuthenticated) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return clearAuthCookieIfNeeded(
      NextResponse.redirect(new URL("/login", request.url)),
      hasInvalidToken,
    );
  }

  // If unauthenticated user tries to access protected page routes, redirect to /login
  const isProtectedRoute = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (!isAuthenticated && isProtectedRoute) {
    const loginUrl = new URL("/login", request.url);
    // Optional return URL parameter
    if (pathname !== "/dashboard") {
      loginUrl.searchParams.set("callbackUrl", pathname);
    }
    return clearAuthCookieIfNeeded(NextResponse.redirect(loginUrl), hasInvalidToken);
  }

  return clearAuthCookieIfNeeded(NextResponse.next(), hasInvalidToken);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - api routes (handled by API route handlers)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico and other assets
     */
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.svg$).*)",
  ],
};
