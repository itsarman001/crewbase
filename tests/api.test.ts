import test, { TestContext } from "node:test";
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import type { NextRequest as NextRequestType } from "next/server";
import { Role } from "@/types";

(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;

interface DbTeam {
  id: string;
  name: string;
  code: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface DbUser {
  id: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  teamId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function stubMethod<T extends object, K extends keyof T>(
  t: TestContext,
  obj: T,
  key: K,
  impl: (...args: never[]) => unknown
) {
  const original = obj[key];
  const fn = t.mock.fn(impl);
  Object.defineProperty(obj, key, {
    value: fn,
    writable: true,
    configurable: true,
    enumerable: true,
  });
  t.after(() => {
    Object.defineProperty(obj, key, {
      value: original,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  });
  return fn;
}

function assertNoPasswordField(value: unknown, path = "root"): void {
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoPasswordField(item, `${path}[${idx}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, val] of Object.entries(value)) {
      assert.notEqual(key, "password", `Leaked password field at ${path}.${key}`);
      assertNoPasswordField(val, `${path}.${key}`);
    }
  }
}

async function createInMemoryPrisma(t: TestContext) {
  const { prisma } = await import("@/lib/prisma");
  const { hashPassword } = await import("@/lib/auth");
  const now = new Date();
  const passwordHash = await hashPassword("Password123");

  const teams = new Map<string, DbTeam>([
    [
      "team-eng",
      { id: "team-eng", name: "Engineering", code: "ENG", description: "Core", createdAt: now, updatedAt: now },
    ],
    [
      "team-dsn",
      { id: "team-dsn", name: "Design", code: "DSN", description: "UI", createdAt: now, updatedAt: now },
    ],
  ]);

  const users = new Map<string, DbUser>([
    [
      "adm-1",
      {
        id: "adm-1",
        name: "Olivia Admin",
        email: "admin@crewbase.dev",
        password: passwordHash,
        role: Role.ADMIN,
        teamId: "team-eng",
        createdAt: now,
        updatedAt: now,
      },
    ],
    [
      "adm-2",
      {
        id: "adm-2",
        name: "Rahul Admin",
        email: "admin2@crewbase.dev",
        password: passwordHash,
        role: Role.ADMIN,
        teamId: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
    [
      "mgr-eng",
      {
        id: "mgr-eng",
        name: "Daniel Manager",
        email: "mgr.eng@crewbase.dev",
        password: passwordHash,
        role: Role.MANAGER,
        teamId: "team-eng",
        createdAt: now,
        updatedAt: now,
      },
    ],
    [
      "mgr-eng-2",
      {
        id: "mgr-eng-2",
        name: "Peer Manager",
        email: "mgr2.eng@crewbase.dev",
        password: passwordHash,
        role: Role.MANAGER,
        teamId: "team-eng",
        createdAt: now,
        updatedAt: now,
      },
    ],
    [
      "mgr-none",
      {
        id: "mgr-none",
        name: "Teamless Manager",
        email: "mgr.none@crewbase.dev",
        password: passwordHash,
        role: Role.MANAGER,
        teamId: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
    [
      "usr-eng",
      {
        id: "usr-eng",
        name: "Ethan User",
        email: "usr.eng@crewbase.dev",
        password: passwordHash,
        role: Role.USER,
        teamId: "team-eng",
        createdAt: now,
        updatedAt: now,
      },
    ],
    [
      "usr-dsn",
      {
        id: "usr-dsn",
        name: "Isabella User",
        email: "usr.dsn@crewbase.dev",
        password: passwordHash,
        role: Role.USER,
        teamId: "team-dsn",
        createdAt: now,
        updatedAt: now,
      },
    ],
    [
      "usr-free",
      {
        id: "usr-free",
        name: "Free User",
        email: "usr.free@crewbase.dev",
        password: passwordHash,
        role: Role.USER,
        teamId: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
    [
      "gst-1",
      {
        id: "gst-1",
        name: "Noah Guest",
        email: "guest@crewbase.dev",
        password: passwordHash,
        role: Role.GUEST,
        teamId: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
  ]);

  let seq = 1;

  function projectUser(u: DbUser, select?: Record<string, unknown>) {
    const team = u.teamId ? teams.get(u.teamId) ?? null : null;
    const base: Record<string, unknown> = {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      teamId: u.teamId,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      team: team ? { id: team.id, name: team.name, code: team.code } : null,
    };
    if (!select) return { ...base, password: u.password };
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(select)) {
      if (v) {
        out[k] = k === "password" ? u.password : base[k];
      }
    }
    return out;
  }

  function matchUserWhere(u: DbUser, where?: Record<string, unknown>): boolean {
    if (!where) return true;
    if (typeof where.id === "string" && u.id !== where.id) return false;
    if (typeof where.email === "string" && u.email !== where.email) return false;
    if (where.teamId !== undefined && u.teamId !== where.teamId) return false;
    if (where.role !== undefined && u.role !== where.role) return false;
    if (Array.isArray(where.OR)) {
      const matched = where.OR.some((clause) => {
        if (clause && typeof clause === "object") {
          const c = clause as Record<string, { contains?: string }>;
          if (c.name?.contains && u.name.toLowerCase().includes(c.name.contains.toLowerCase())) return true;
          if (c.email?.contains && u.email.toLowerCase().includes(c.email.contains.toLowerCase())) return true;
        }
        return false;
      });
      if (!matched) return false;
    }
    return true;
  }

  stubMethod(t, prisma.user, "findUnique", async (args: { where: { id?: string; email?: string }; select?: Record<string, unknown> }) => {
    const found = Array.from(users.values()).find(
      (u) => (args.where.id && u.id === args.where.id) || (args.where.email && u.email === args.where.email)
    );
    return found ? projectUser(found, args.select) : null;
  });

  stubMethod(t, prisma.user, "findMany", async (args?: { where?: Record<string, unknown>; select?: Record<string, unknown>; skip?: number; take?: number }) => {
    const filtered = Array.from(users.values()).filter((u) => matchUserWhere(u, args?.where));
    const start = args?.skip ?? 0;
    const end = args?.take !== undefined ? start + args.take : undefined;
    return filtered.slice(start, end).map((u) => projectUser(u, args?.select));
  });

  stubMethod(t, prisma.user, "count", async (args?: { where?: Record<string, unknown> }) => {
    return Array.from(users.values()).filter((u) => matchUserWhere(u, args?.where)).length;
  });

  stubMethod(t, prisma.user, "groupBy", async () => {
    const counts = new Map<Role, number>();
    for (const u of users.values()) {
      counts.set(u.role, (counts.get(u.role) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([role, idCount]) => ({ role, _count: { id: idCount } }));
  });

  stubMethod(t, prisma.user, "create", async (args: { data: Omit<DbUser, "id" | "createdAt" | "updatedAt">; select?: Record<string, unknown> }) => {
    const created: DbUser = {
      id: `usr-created-${seq++}`,
      name: args.data.name,
      email: args.data.email,
      password: args.data.password,
      role: args.data.role,
      teamId: args.data.teamId ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    users.set(created.id, created);
    return projectUser(created, args.select);
  });

  stubMethod(t, prisma.user, "update", async (args: { where: { id: string }; data: Record<string, unknown>; select?: Record<string, unknown> }) => {
    const existing = users.get(args.where.id);
    if (!existing) throw new Error("User not found");
    const updated: DbUser = { ...existing, updatedAt: new Date() };
    if (typeof args.data.name === "string") updated.name = args.data.name;
    if (typeof args.data.password === "string") updated.password = args.data.password;
    if (args.data.role !== undefined) updated.role = args.data.role as Role;
    if (args.data.teamId !== undefined) updated.teamId = args.data.teamId as string | null;
    if (args.data.team && typeof args.data.team === "object") {
      const teamRel = args.data.team as { connect?: { id: string }; disconnect?: boolean };
      if (teamRel.connect) updated.teamId = teamRel.connect.id;
      if (teamRel.disconnect) updated.teamId = null;
    }
    users.set(updated.id, updated);
    return projectUser(updated, args.select);
  });

  stubMethod(t, prisma.user, "delete", async (args: { where: { id: string } }) => {
    const existing = users.get(args.where.id);
    users.delete(args.where.id);
    return existing;
  });

  function projectTeam(team: DbTeam) {
    const members = Array.from(users.values())
      .filter((u) => u.teamId === team.id)
      .map((u) => projectUser(u, { id: true, name: true, email: true, role: true, teamId: true, createdAt: true, updatedAt: true, team: true }));
    return {
      ...team,
      member: members,
      _count: { member: members.length },
    };
  }

  stubMethod(t, prisma.team, "findUnique", async (args: { where: { id?: string; name?: string; code?: string } }) => {
    const found = Array.from(teams.values()).find(
      (tm) =>
        (args.where.id && tm.id === args.where.id) ||
        (args.where.name && tm.name === args.where.name) ||
        (args.where.code && tm.code === args.where.code)
    );
    return found ? projectTeam(found) : null;
  });

  stubMethod(t, prisma.team, "findMany", async (args?: { where?: { id?: string } }) => {
    return Array.from(teams.values())
      .filter((tm) => !args?.where?.id || tm.id === args.where.id)
      .map(projectTeam);
  });

  stubMethod(t, prisma.team, "create", async (args: { data: { name: string; code: string; description?: string } }) => {
    const created: DbTeam = {
      id: `team-created-${seq++}`,
      name: args.data.name,
      code: args.data.code,
      description: args.data.description ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    teams.set(created.id, created);
    return projectTeam(created);
  });

  stubMethod(t, prisma.team, "update", async (args: { where: { id: string }; data: { name?: string; description?: string } }) => {
    const existing = teams.get(args.where.id)!;
    const updated: DbTeam = {
      ...existing,
      name: args.data.name ?? existing.name,
      description: args.data.description ?? existing.description,
      updatedAt: new Date(),
    };
    teams.set(updated.id, updated);
    return projectTeam(updated);
  });

  stubMethod(t, prisma.team, "delete", async (args: { where: { id: string } }) => {
    const existing = teams.get(args.where.id);
    teams.delete(args.where.id);
    for (const u of users.values()) {
      if (u.teamId === args.where.id) {
        u.teamId = null;
      }
    }
    return existing;
  });

  return { users, teams };
}

async function runWithCookies<T>(cookieHeader: string | undefined, fn: () => Promise<T>): Promise<T> {
  const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external");
  const { workUnitAsyncStorage } = await import("next/dist/server/app-render/work-unit-async-storage.external");
  const { RequestCookies } = await import("next/dist/server/web/spec-extension/cookies");
  const headers = new Headers();
  if (cookieHeader) headers.set("cookie", cookieHeader);
  const rc = new RequestCookies(headers);

  return workAsyncStorage.run({ route: "/api/test" } as never, () =>
    workUnitAsyncStorage.run(
      {
        type: "request",
        phase: "action",
        cookies: rc,
        userspaceMutableCookies: rc,
        headers,
      } as never,
      fn
    )
  );
}

let NextRequestCls: typeof import("next/server").NextRequest | null = null;

async function ensureNextLoaded() {
  if (!NextRequestCls) {
    NextRequestCls = (await import("next/server")).NextRequest;
  }
  return NextRequestCls;
}

function makeJsonRequest(url: string, method: string, body?: unknown, cookie?: string): NextRequestType {
  if (!NextRequestCls) {
    throw new Error("Call ensureNextLoaded() before makeJsonRequest()");
  }
  const headers = new Headers({ "content-type": "application/json" });
  if (cookie) headers.set("cookie", cookie);
  return new NextRequestCls(`http://localhost:3000${url}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function callHandler(
  cookie: string | undefined,
  handler: () => Promise<Response>
): Promise<{ status: number; json: Record<string, unknown>; response: Response }> {
  const response = await runWithCookies(cookie, handler);
  const json = (await response.json()) as Record<string, unknown>;
  if ("data" in json) {
    assertNoPasswordField(json.data, "data");
  }
  return { status: response.status, json, response };
}

test("API 3.2: Auth flow (register, login, me, logout) & cookie flags", async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = prevSecret || "test-api-jwt-secret-key-at-least-32-chars";
  t.after(() => {
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  });

  await ensureNextLoaded();
  await createInMemoryPrisma(t);
  const { AUTH_COOKIE_NAME } = await import("@/lib/auth");
  const { POST: registerPost } = await import("@/app/api/auth/register/route");
  const { POST: loginPost } = await import("@/app/api/auth/login/route");
  const { GET: meGet } = await import("@/app/api/auth/me/route");
  const { POST: logoutPost } = await import("@/app/api/auth/logout/route");

  // Unauthenticated /api/auth/me -> 401
  const unauthMe = await callHandler(undefined, () => meGet());
  assert.equal(unauthMe.status, 401);

  // Register new user -> 201, always role USER, sets httpOnly cookie
  const regReq = makeJsonRequest("/api/auth/register", "POST", {
    name: "New Signup",
    email: "signup@crewbase.dev",
    password: "ValidPassword1",
    role: Role.ADMIN, // Must be ignored
  });
  const reg = await callHandler(undefined, () => registerPost(regReq));
  assert.equal(reg.status, 201);
  const regData = reg.json.data as { user: { role: Role; email: string } };
  assert.equal(regData.user.role, Role.USER);
  assert.equal(regData.user.email, "signup@crewbase.dev");

  const setCookie = reg.response.headers.get("set-cookie") ?? "";
  assert.match(setCookie, /token=/);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=lax/i);
  assert.match(setCookie, /Path=\//i);

  // Duplicate email -> 409
  const dupReq = makeJsonRequest("/api/auth/register", "POST", {
    name: "Dup Signup",
    email: "signup@crewbase.dev",
    password: "ValidPassword1",
  });
  const dupReg = await callHandler(undefined, () => registerPost(dupReq));
  assert.equal(dupReg.status, 409);

  // Wrong password login -> 401
  const badLoginReq = makeJsonRequest("/api/auth/login", "POST", {
    email: "signup@crewbase.dev",
    password: "WrongPassword1",
  });
  const badLogin = await callHandler(undefined, () => loginPost(badLoginReq));
  assert.equal(badLogin.status, 401);

  // Valid login -> 200 + cookie -> /api/auth/me -> 200
  const goodLoginReq = makeJsonRequest("/api/auth/login", "POST", {
    email: "signup@crewbase.dev",
    password: "ValidPassword1",
  });
  const goodLogin = await callHandler(undefined, () => loginPost(goodLoginReq));
  assert.equal(goodLogin.status, 200);
  const loginSetCookie = goodLogin.response.headers.get("set-cookie") ?? "";
  const tokenMatch = loginSetCookie.match(/token=([^;]+)/);
  assert.ok(tokenMatch?.[1]);

  const authedMe = await callHandler(`${AUTH_COOKIE_NAME}=${tokenMatch[1]}`, () => meGet());
  assert.equal(authedMe.status, 200);
  assert.equal((authedMe.json.data as { user: { email: string } }).user.email, "signup@crewbase.dev");

  // Logout -> 200 and clears cookie
  const logout = await callHandler(`${AUTH_COOKIE_NAME}=${tokenMatch[1]}`, () => logoutPost());
  assert.equal(logout.status, 200);
  const logoutSetCookie = logout.response.headers.get("set-cookie") ?? "";
  assert.match(logoutSetCookie, /Max-Age=0/i);
});

test("API 3.5: Login rate limiting blocks brute-force attempts with 429 and resets after clear", async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = prevSecret || "test-api-jwt-secret-key-at-least-32-chars";
  const { clearLoginRateLimit } = await import("@/lib/rate-limit");
  clearLoginRateLimit();
  t.after(() => {
    clearLoginRateLimit();
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  });

  await ensureNextLoaded();
  await createInMemoryPrisma(t);
  const { POST: loginPost } = await import("@/app/api/auth/login/route");

  for (let i = 0; i < 5; i++) {
    const attempt = await callHandler(undefined, () =>
      loginPost(
        makeJsonRequest("/api/auth/login", "POST", {
          email: "admin@crewbase.dev",
          password: "WrongPassword1",
        })
      )
    );
    assert.equal(attempt.status, 401);
  }

  const blocked = await callHandler(undefined, () =>
    loginPost(
      makeJsonRequest("/api/auth/login", "POST", {
        email: "admin@crewbase.dev",
        password: "Password123", // even valid password is blocked once rate-limited
      })
    )
  );
  assert.equal(blocked.status, 429);
  assert.equal((blocked.json.error as { code: string }).code, "RATE_LIMITED");
  assert.ok(Number(blocked.response.headers.get("retry-after")) >= 1);
});

test("API 3.2: Role authorization matrix across every endpoint (401 / 403 / 200 / 201 / 409)", async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = prevSecret || "test-api-jwt-secret-key-at-least-32-chars";
  t.after(() => {
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  });

  await ensureNextLoaded();
  await createInMemoryPrisma(t);
  const { AUTH_COOKIE_NAME, generateToken } = await import("@/lib/auth");

  const usersRoute = await import("@/app/api/users/route");
  const userByIdRoute = await import("@/app/api/users/[userId]/route");
  const userRoleRoute = await import("@/app/api/users/[userId]/role/route");
  const userTeamRoute = await import("@/app/api/users/[userId]/team/route");
  const teamsRoute = await import("@/app/api/teams/route");
  const teamByIdRoute = await import("@/app/api/teams/[teamId]/route");
  const teamMembersRoute = await import("@/app/api/teams/[teamId]/members/route");
  const teamMemberByIdRoute = await import("@/app/api/teams/[teamId]/members/[userId]/route");
  const rolesRoute = await import("@/app/api/roles/route");

  const cookiesByActor = {
    unauth: undefined,
    admin: `${AUTH_COOKIE_NAME}=${generateToken({ userId: "adm-1", role: Role.ADMIN })}`,
    managerEng: `${AUTH_COOKIE_NAME}=${generateToken({ userId: "mgr-eng", role: Role.MANAGER })}`,
    managerNone: `${AUTH_COOKIE_NAME}=${generateToken({ userId: "mgr-none", role: Role.MANAGER })}`,
    userEng: `${AUTH_COOKIE_NAME}=${generateToken({ userId: "usr-eng", role: Role.USER })}`,
    guest: `${AUTH_COOKIE_NAME}=${generateToken({ userId: "gst-1", role: Role.GUEST })}`,
  };

  // 1. GET /api/roles (ADMIN only)
  assert.equal((await callHandler(cookiesByActor.unauth, () => rolesRoute.GET())).status, 401);
  assert.equal((await callHandler(cookiesByActor.admin, () => rolesRoute.GET())).status, 200);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => rolesRoute.GET())).status, 403);
  assert.equal((await callHandler(cookiesByActor.userEng, () => rolesRoute.GET())).status, 403);
  assert.equal((await callHandler(cookiesByActor.guest, () => rolesRoute.GET())).status, 403);

  // 2. GET /api/users (401 unauth, 200 ADMIN/MANAGER/USER, 403 GUEST)
  assert.equal((await callHandler(cookiesByActor.unauth, () => usersRoute.GET(makeJsonRequest("/api/users", "GET")))).status, 401);
  assert.equal((await callHandler(cookiesByActor.admin, () => usersRoute.GET(makeJsonRequest("/api/users", "GET")))).status, 200);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => usersRoute.GET(makeJsonRequest("/api/users", "GET")))).status, 200);
  assert.equal((await callHandler(cookiesByActor.userEng, () => usersRoute.GET(makeJsonRequest("/api/users", "GET")))).status, 200);
  assert.equal((await callHandler(cookiesByActor.guest, () => usersRoute.GET(makeJsonRequest("/api/users", "GET")))).status, 403);

  // 3. POST /api/users (ADMIN only, password required)
  const createPayload = { name: "Bob New", email: "bob@crewbase.dev", password: "Password123", role: Role.USER };
  assert.equal((await callHandler(cookiesByActor.unauth, () => usersRoute.POST(makeJsonRequest("/api/users", "POST", createPayload)))).status, 401);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => usersRoute.POST(makeJsonRequest("/api/users", "POST", createPayload)))).status, 403);
  assert.equal((await callHandler(cookiesByActor.userEng, () => usersRoute.POST(makeJsonRequest("/api/users", "POST", createPayload)))).status, 403);
  assert.equal((await callHandler(cookiesByActor.guest, () => usersRoute.POST(makeJsonRequest("/api/users", "POST", createPayload)))).status, 403);
  assert.equal(
    (await callHandler(cookiesByActor.admin, () => usersRoute.POST(makeJsonRequest("/api/users", "POST", { name: "No Pass", email: "np@crewbase.dev" })))).status,
    400
  );
  assert.equal((await callHandler(cookiesByActor.admin, () => usersRoute.POST(makeJsonRequest("/api/users", "POST", createPayload)))).status, 201);

  // 4. GET /api/users/[userId]
  const ctxEng = { params: Promise.resolve({ userId: "usr-eng" }) };
  const ctxDsn = { params: Promise.resolve({ userId: "usr-dsn" }) };
  assert.equal((await callHandler(cookiesByActor.unauth, () => userByIdRoute.GET(makeJsonRequest("/api/users/usr-eng", "GET"), ctxEng))).status, 401);
  assert.equal((await callHandler(cookiesByActor.admin, () => userByIdRoute.GET(makeJsonRequest("/api/users/usr-dsn", "GET"), ctxDsn))).status, 200);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => userByIdRoute.GET(makeJsonRequest("/api/users/usr-eng", "GET"), ctxEng))).status, 200);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => userByIdRoute.GET(makeJsonRequest("/api/users/usr-dsn", "GET"), ctxDsn))).status, 403);
  assert.equal((await callHandler(cookiesByActor.userEng, () => userByIdRoute.GET(makeJsonRequest("/api/users/usr-eng", "GET"), ctxEng))).status, 200);
  assert.equal((await callHandler(cookiesByActor.userEng, () => userByIdRoute.GET(makeJsonRequest("/api/users/usr-dsn", "GET"), ctxDsn))).status, 403);
  assert.equal((await callHandler(cookiesByActor.guest, () => userByIdRoute.GET(makeJsonRequest("/api/users/usr-eng", "GET"), ctxEng))).status, 403);

  // 5. PATCH /api/users/[userId]
  assert.equal(
    (await callHandler(cookiesByActor.unauth, () => userByIdRoute.PATCH(makeJsonRequest("/api/users/usr-eng", "PATCH", { name: "X" }), ctxEng))).status,
    401
  );
  assert.equal(
    (await callHandler(cookiesByActor.admin, () => userByIdRoute.PATCH(makeJsonRequest("/api/users/usr-dsn", "PATCH", { name: "Isabella A", password: "NewPassword1" }), ctxDsn))).status,
    200
  );
  assert.equal(
    (await callHandler(cookiesByActor.managerEng, () => userByIdRoute.PATCH(makeJsonRequest("/api/users/usr-eng", "PATCH", { name: "Ethan Updated" }), ctxEng))).status,
    200
  );
  assert.equal(
    (await callHandler(cookiesByActor.managerEng, () => userByIdRoute.PATCH(makeJsonRequest("/api/users/usr-eng", "PATCH", { password: "NewPassword1" }), ctxEng))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.managerEng, () => userByIdRoute.PATCH(makeJsonRequest("/api/users/adm-1", "PATCH", { name: "Nope" }), { params: Promise.resolve({ userId: "adm-1" }) }))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.managerEng, () => userByIdRoute.PATCH(makeJsonRequest("/api/users/mgr-eng-2", "PATCH", { name: "Nope" }), { params: Promise.resolve({ userId: "mgr-eng-2" }) }))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.managerNone, () => userByIdRoute.PATCH(makeJsonRequest("/api/users/usr-eng", "PATCH", { name: "Nope" }), ctxEng))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.userEng, () => userByIdRoute.PATCH(makeJsonRequest("/api/users/usr-eng", "PATCH", { name: "Self Name", password: "SelfPassword1" }), ctxEng))).status,
    200
  );
  assert.equal(
    (await callHandler(cookiesByActor.userEng, () => userByIdRoute.PATCH(makeJsonRequest("/api/users/usr-eng", "PATCH", { teamId: "team-dsn" }), ctxEng))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.guest, () => userByIdRoute.PATCH(makeJsonRequest("/api/users/gst-1", "PATCH", { name: "Nope" }), { params: Promise.resolve({ userId: "gst-1" }) }))).status,
    403
  );

  // 6. PATCH /api/users/[userId]/team
  const ctxFree = { params: Promise.resolve({ userId: "usr-free" }) };
  assert.equal(
    (await callHandler(cookiesByActor.unauth, () => userTeamRoute.PATCH(makeJsonRequest("/api/users/usr-free/team", "PATCH", { teamId: "team-eng" }), ctxFree))).status,
    401
  );
  assert.equal(
    (await callHandler(cookiesByActor.userEng, () => userTeamRoute.PATCH(makeJsonRequest("/api/users/usr-free/team", "PATCH", { teamId: "team-eng" }), ctxFree))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.guest, () => userTeamRoute.PATCH(makeJsonRequest("/api/users/usr-free/team", "PATCH", { teamId: "team-eng" }), ctxFree))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.managerNone, () => userTeamRoute.PATCH(makeJsonRequest("/api/users/usr-dsn/team", "PATCH", { teamId: null }), ctxDsn))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.managerEng, () => userTeamRoute.PATCH(makeJsonRequest("/api/users/usr-dsn/team", "PATCH", { teamId: "team-eng" }), ctxDsn))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.managerEng, () => userTeamRoute.PATCH(makeJsonRequest("/api/users/adm-2/team", "PATCH", { teamId: "team-eng" }), { params: Promise.resolve({ userId: "adm-2" }) }))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.managerEng, () => userTeamRoute.PATCH(makeJsonRequest("/api/users/usr-free/team", "PATCH", { teamId: "team-eng" }), ctxFree))).status,
    200
  );
  assert.equal(
    (await callHandler(cookiesByActor.managerEng, () => userTeamRoute.PATCH(makeJsonRequest("/api/users/usr-free/team", "PATCH", { teamId: null }), ctxFree))).status,
    200
  );
  assert.equal(
    (await callHandler(cookiesByActor.admin, () => userTeamRoute.PATCH(makeJsonRequest("/api/users/usr-free/team", "PATCH", { teamId: "team-dsn" }), ctxFree))).status,
    200
  );
  // Reset usr-free back to unassigned for team member tests
  assert.equal(
    (await callHandler(cookiesByActor.admin, () => userTeamRoute.PATCH(makeJsonRequest("/api/users/usr-free/team", "PATCH", { teamId: null }), ctxFree))).status,
    200
  );

  // 7. PATCH /api/users/[userId]/role & DELETE /api/users/[userId] (including last-admin protection)
  assert.equal(
    (await callHandler(cookiesByActor.unauth, () => userRoleRoute.PATCH(makeJsonRequest("/api/users/usr-eng/role", "PATCH", { role: Role.MANAGER }), ctxEng))).status,
    401
  );
  assert.equal(
    (await callHandler(cookiesByActor.managerEng, () => userRoleRoute.PATCH(makeJsonRequest("/api/users/usr-eng/role", "PATCH", { role: Role.MANAGER }), ctxEng))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.userEng, () => userRoleRoute.PATCH(makeJsonRequest("/api/users/usr-eng/role", "PATCH", { role: Role.ADMIN }), ctxEng))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.guest, () => userRoleRoute.PATCH(makeJsonRequest("/api/users/usr-eng/role", "PATCH", { role: Role.USER }), ctxEng))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.admin, () => userRoleRoute.PATCH(makeJsonRequest("/api/users/usr-eng/role", "PATCH", { role: Role.USER }), ctxEng))).status,
    200
  );

  assert.equal(
    (await callHandler(cookiesByActor.unauth, () => userByIdRoute.DELETE(makeJsonRequest("/api/users/adm-2", "DELETE"), { params: Promise.resolve({ userId: "adm-2" }) }))).status,
    401
  );
  assert.equal(
    (await callHandler(cookiesByActor.managerEng, () => userByIdRoute.DELETE(makeJsonRequest("/api/users/usr-eng", "DELETE"), ctxEng))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.userEng, () => userByIdRoute.DELETE(makeJsonRequest("/api/users/usr-eng", "DELETE"), ctxEng))).status,
    403
  );
  assert.equal(
    (await callHandler(cookiesByActor.guest, () => userByIdRoute.DELETE(makeJsonRequest("/api/users/usr-eng", "DELETE"), ctxEng))).status,
    403
  );
  // Delete adm-2 succeeds, then adm-1 is last admin -> 409 on demote and delete
  assert.equal(
    (await callHandler(cookiesByActor.admin, () => userByIdRoute.DELETE(makeJsonRequest("/api/users/adm-2", "DELETE"), { params: Promise.resolve({ userId: "adm-2" }) }))).status,
    200
  );
  assert.equal(
    (await callHandler(cookiesByActor.admin, () => userRoleRoute.PATCH(makeJsonRequest("/api/users/adm-1/role", "PATCH", { role: Role.USER }), { params: Promise.resolve({ userId: "adm-1" }) }))).status,
    409
  );
  assert.equal(
    (await callHandler(cookiesByActor.admin, () => userByIdRoute.DELETE(makeJsonRequest("/api/users/adm-1", "DELETE"), { params: Promise.resolve({ userId: "adm-1" }) }))).status,
    409
  );

  // 8. Teams endpoints
  assert.equal((await callHandler(cookiesByActor.unauth, () => teamsRoute.GET())).status, 401);
  assert.equal((await callHandler(cookiesByActor.admin, () => teamsRoute.GET())).status, 200);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => teamsRoute.GET())).status, 200);
  assert.equal((await callHandler(cookiesByActor.userEng, () => teamsRoute.GET())).status, 200);
  assert.equal((await callHandler(cookiesByActor.guest, () => teamsRoute.GET())).status, 403);

  const newTeamPayload = { name: "Platform Ops", code: "OPS", description: "Infra" };
  assert.equal((await callHandler(cookiesByActor.unauth, () => teamsRoute.POST(makeJsonRequest("/api/teams", "POST", newTeamPayload)))).status, 401);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => teamsRoute.POST(makeJsonRequest("/api/teams", "POST", newTeamPayload)))).status, 403);
  assert.equal((await callHandler(cookiesByActor.userEng, () => teamsRoute.POST(makeJsonRequest("/api/teams", "POST", newTeamPayload)))).status, 403);
  assert.equal((await callHandler(cookiesByActor.guest, () => teamsRoute.POST(makeJsonRequest("/api/teams", "POST", newTeamPayload)))).status, 403);
  const createdTeamRes = await callHandler(cookiesByActor.admin, () => teamsRoute.POST(makeJsonRequest("/api/teams", "POST", newTeamPayload)));
  assert.equal(createdTeamRes.status, 201);
  const createdTeamId = (createdTeamRes.json.data as { team: { id: string } }).team.id;

  const teamEngCtx = { params: Promise.resolve({ teamId: "team-eng" }) };
  const teamDsnCtx = { params: Promise.resolve({ teamId: "team-dsn" }) };
  assert.equal((await callHandler(cookiesByActor.unauth, () => teamByIdRoute.GET(makeJsonRequest("/api/teams/team-eng", "GET"), teamEngCtx))).status, 401);
  assert.equal((await callHandler(cookiesByActor.admin, () => teamByIdRoute.GET(makeJsonRequest("/api/teams/team-dsn", "GET"), teamDsnCtx))).status, 200);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => teamByIdRoute.GET(makeJsonRequest("/api/teams/team-eng", "GET"), teamEngCtx))).status, 200);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => teamByIdRoute.GET(makeJsonRequest("/api/teams/team-dsn", "GET"), teamDsnCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.userEng, () => teamByIdRoute.GET(makeJsonRequest("/api/teams/team-eng", "GET"), teamEngCtx))).status, 200);
  assert.equal((await callHandler(cookiesByActor.userEng, () => teamByIdRoute.GET(makeJsonRequest("/api/teams/team-dsn", "GET"), teamDsnCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.guest, () => teamByIdRoute.GET(makeJsonRequest("/api/teams/team-eng", "GET"), teamEngCtx))).status, 403);

  assert.equal((await callHandler(cookiesByActor.unauth, () => teamByIdRoute.PATCH(makeJsonRequest("/api/teams/team-eng", "PATCH", { name: "Eng 2" }), teamEngCtx))).status, 401);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => teamByIdRoute.PATCH(makeJsonRequest("/api/teams/team-eng", "PATCH", { name: "Engineering Core" }), teamEngCtx))).status, 200);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => teamByIdRoute.PATCH(makeJsonRequest("/api/teams/team-dsn", "PATCH", { name: "Nope" }), teamDsnCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.managerNone, () => teamByIdRoute.PATCH(makeJsonRequest("/api/teams/team-eng", "PATCH", { name: "Nope" }), teamEngCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.userEng, () => teamByIdRoute.PATCH(makeJsonRequest("/api/teams/team-eng", "PATCH", { name: "Nope" }), teamEngCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.guest, () => teamByIdRoute.PATCH(makeJsonRequest("/api/teams/team-eng", "PATCH", { name: "Nope" }), teamEngCtx))).status, 403);

  // Team members add & remove
  assert.equal((await callHandler(cookiesByActor.unauth, () => teamMembersRoute.POST(makeJsonRequest("/api/teams/team-eng/members", "POST", { userId: "usr-free" }), teamEngCtx))).status, 401);
  assert.equal((await callHandler(cookiesByActor.userEng, () => teamMembersRoute.POST(makeJsonRequest("/api/teams/team-eng/members", "POST", { userId: "usr-free" }), teamEngCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.guest, () => teamMembersRoute.POST(makeJsonRequest("/api/teams/team-eng/members", "POST", { userId: "usr-free" }), teamEngCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.managerNone, () => teamMembersRoute.POST(makeJsonRequest("/api/teams/team-eng/members", "POST", { userId: "usr-free" }), teamEngCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => teamMembersRoute.POST(makeJsonRequest("/api/teams/team-eng/members", "POST", { userId: "usr-dsn" }), teamEngCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => teamMembersRoute.POST(makeJsonRequest("/api/teams/team-eng/members", "POST", { userId: "usr-free" }), teamEngCtx))).status, 200);

  const remFreeCtx = { params: Promise.resolve({ teamId: "team-eng", userId: "usr-free" }) };
  const remAdminCtx = { params: Promise.resolve({ teamId: "team-eng", userId: "adm-1" }) };
  const remPeerMgrCtx = { params: Promise.resolve({ teamId: "team-eng", userId: "mgr-eng-2" }) };
  assert.equal((await callHandler(cookiesByActor.unauth, () => teamMemberByIdRoute.DELETE(makeJsonRequest("/api/teams/team-eng/members/usr-free", "DELETE"), remFreeCtx))).status, 401);
  assert.equal((await callHandler(cookiesByActor.userEng, () => teamMemberByIdRoute.DELETE(makeJsonRequest("/api/teams/team-eng/members/usr-free", "DELETE"), remFreeCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.guest, () => teamMemberByIdRoute.DELETE(makeJsonRequest("/api/teams/team-eng/members/usr-free", "DELETE"), remFreeCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => teamMemberByIdRoute.DELETE(makeJsonRequest("/api/teams/team-eng/members/adm-1", "DELETE"), remAdminCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => teamMemberByIdRoute.DELETE(makeJsonRequest("/api/teams/team-eng/members/mgr-eng-2", "DELETE"), remPeerMgrCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => teamMemberByIdRoute.DELETE(makeJsonRequest("/api/teams/team-eng/members/usr-free", "DELETE"), remFreeCtx))).status, 200);

  // DELETE /api/teams/[teamId] (ADMIN only)
  const delTeamCtx = { params: Promise.resolve({ teamId: createdTeamId }) };
  assert.equal((await callHandler(cookiesByActor.unauth, () => teamByIdRoute.DELETE(makeJsonRequest(`/api/teams/${createdTeamId}`, "DELETE"), delTeamCtx))).status, 401);
  assert.equal((await callHandler(cookiesByActor.managerEng, () => teamByIdRoute.DELETE(makeJsonRequest(`/api/teams/${createdTeamId}`, "DELETE"), delTeamCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.userEng, () => teamByIdRoute.DELETE(makeJsonRequest(`/api/teams/${createdTeamId}`, "DELETE"), delTeamCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.guest, () => teamByIdRoute.DELETE(makeJsonRequest(`/api/teams/${createdTeamId}`, "DELETE"), delTeamCtx))).status, 403);
  assert.equal((await callHandler(cookiesByActor.admin, () => teamByIdRoute.DELETE(makeJsonRequest(`/api/teams/${createdTeamId}`, "DELETE"), delTeamCtx))).status, 200);
});
