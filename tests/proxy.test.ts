import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { AUTH_COOKIE_NAME, generateToken } from "@/lib/auth";
import { Role } from "@/types";

function makeRequest(path: string, cookieToken?: string): NextRequest {
  const url = `http://localhost:3000${path}`;
  const headers = new Headers();
  if (cookieToken !== undefined) {
    headers.set("cookie", `${AUTH_COOKIE_NAME}=${cookieToken}`);
  }
  return new NextRequest(url, { headers });
}

test("Proxy: unauthenticated user on protected routes redirects to /login without looping", () => {
  const resDash = proxy(makeRequest("/dashboard"));
  assert.equal(resDash.status, 307);
  assert.equal(new URL(resDash.headers.get("location")!).pathname, "/login");

  const resUsers = proxy(makeRequest("/users"));
  assert.equal(resUsers.status, 307);
  const location = new URL(resUsers.headers.get("location")!);
  assert.equal(location.pathname, "/login");
  assert.equal(location.searchParams.get("callbackUrl"), "/users");

  // Following redirect to /login terminates (does not redirect)
  const resLogin = proxy(makeRequest(location.pathname + location.search));
  assert.equal(resLogin.status, 200);
  assert.equal(resLogin.headers.get("location"), null);
});

test("Proxy: expired or invalid cookie on /dashboard or /login does NOT cause a redirect loop and clears cookie", () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = previousSecret || "test-jwt-secret-for-proxy";

  try {
    const expiredToken = jwt.sign(
      { sub: "usr-1", userId: "usr-1", role: Role.USER },
      process.env.JWT_SECRET,
      { expiresIn: -60 }
    );
    const invalidTokens = [expiredToken, "not-a-valid-jwt", "eyJhbGciOiJIUzI1NiJ9.bad.sig"];

    for (const badToken of invalidTokens) {
      // Request /dashboard with bad cookie -> redirects once to /login and clears cookie
      const resDash = proxy(makeRequest("/dashboard", badToken));
      assert.equal(resDash.status, 307);
      assert.equal(new URL(resDash.headers.get("location")!).pathname, "/login");
      const clearedOnDash = resDash.cookies.get(AUTH_COOKIE_NAME);
      assert.equal(clearedOnDash?.value, "");
      assert.equal(clearedOnDash?.maxAge, 0);

      // Even if the client still sends the bad cookie to /login or /register, proxy must NOT redirect back to /dashboard
      const resLogin = proxy(makeRequest("/login", badToken));
      assert.equal(resLogin.status, 200);
      assert.equal(resLogin.headers.get("location"), null);
      const clearedOnLogin = resLogin.cookies.get(AUTH_COOKIE_NAME);
      assert.equal(clearedOnLogin?.value, "");
      assert.equal(clearedOnLogin?.maxAge, 0);

      const resRegister = proxy(makeRequest("/register", badToken));
      assert.equal(resRegister.status, 200);
      assert.equal(resRegister.headers.get("location"), null);
    }
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test("Proxy: session_expired query on /login breaks stale valid-signature DB-deleted loop", () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = previousSecret || "test-jwt-secret-for-proxy";

  try {
    const validToken = generateToken({ userId: "deleted-user", role: Role.USER });
    const res = proxy(makeRequest("/login?reason=session_expired", validToken));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("location"), null);
    assert.equal(res.cookies.get(AUTH_COOKIE_NAME)?.maxAge, 0);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test("Proxy: valid cookie redirects /login and / to /dashboard and allows protected routes", () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = previousSecret || "test-jwt-secret-for-proxy";

  try {
    const validToken = generateToken({ userId: "usr-1", role: Role.USER });

    const resLogin = proxy(makeRequest("/login", validToken));
    assert.equal(resLogin.status, 307);
    assert.equal(new URL(resLogin.headers.get("location")!).pathname, "/dashboard");

    const resRoot = proxy(makeRequest("/", validToken));
    assert.equal(resRoot.status, 307);
    assert.equal(new URL(resRoot.headers.get("location")!).pathname, "/dashboard");

    const resDash = proxy(makeRequest("/dashboard", validToken));
    assert.equal(resDash.status, 200);
    assert.equal(resDash.headers.get("location"), null);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
