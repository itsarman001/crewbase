import type { NextRequest } from "next/server";

interface RateLimitEntry {
  failures: number;
  resetAt: number;
}

const DEFAULT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const DEFAULT_MAX_FAILURES = 5;

const globalForRateLimit = globalThis as unknown as {
  loginRateLimitStore?: Map<string, RateLimitEntry>;
};

const loginStore =
  globalForRateLimit.loginRateLimitStore ?? new Map<string, RateLimitEntry>();
globalForRateLimit.loginRateLimitStore = loginStore;

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function buildLoginRateLimitKey(request: NextRequest, email: string): string {
  return `${getClientIp(request)}:${email.trim().toLowerCase()}`;
}

export function checkLoginRateLimit(
  key: string,
  now = Date.now(),
): { allowed: boolean; retryAfterSeconds: number } {
  const entry = loginStore.get(key);
  if (!entry) {
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (now >= entry.resetAt) {
    loginStore.delete(key);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (entry.failures >= DEFAULT_MAX_FAILURES) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordFailedLoginAttempt(
  key: string,
  now = Date.now(),
  windowMs = DEFAULT_WINDOW_MS,
): void {
  const existing = loginStore.get(key);
  if (!existing || now >= existing.resetAt) {
    loginStore.set(key, { failures: 1, resetAt: now + windowMs });
    return;
  }
  existing.failures += 1;
}

export function clearLoginRateLimit(key?: string): void {
  if (key) {
    loginStore.delete(key);
    return;
  }
  loginStore.clear();
}
