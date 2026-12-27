import { NextRequest } from "next/server";
import { loginSchema } from "@/lib/validations/auth";
import { loginUser, AuthError } from "@/services/auth.service";
import { apiSuccess, apiError, handleZodError } from "@/lib/api-response";
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from "@/lib/auth";
import {
  buildLoginRateLimitKey,
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
} from "@/lib/rate-limit";


export async function POST(request: NextRequest) {
  let rateLimitKey: string | null = null;

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("VALIDATION_ERROR", "Invalid JSON payload", 400);
    }

    const validation = loginSchema.safeParse(body);
    if (!validation.success) {
      return handleZodError(validation.error);
    }

    rateLimitKey = buildLoginRateLimitKey(request, validation.data.email);
    const limit = checkLoginRateLimit(rateLimitKey);
    if (!limit.allowed) {
      const response = apiError(
        "RATE_LIMITED",
        "Too many failed login attempts. Please try again later.",
        429,
      );
      response.headers.set("Retry-After", String(limit.retryAfterSeconds));
      return response;
    }

    const { user, token } = await loginUser(validation.data);
    clearLoginRateLimit(rateLimitKey);

    const response = apiSuccess({ user }, 200);
    response.cookies.set(AUTH_COOKIE_NAME, token, getAuthCookieOptions());

    return response;
  } catch (error) {
    if (error instanceof AuthError) {
      if (rateLimitKey && error.status === 401) {
        recordFailedLoginAttempt(rateLimitKey);
      }
      return apiError(error.code, error.message, error.status);
    }
    console.error("Login endpoint error:", error);
    return apiError("INTERNAL_ERROR", "Internal server error", 500);
  }
}
