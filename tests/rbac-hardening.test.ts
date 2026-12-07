import test, { TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { prisma } from "@/lib/prisma";
import { Role, User } from "@/types";
import { addTeamMember, TeamServiceError } from "@/services/team.service";
import {
  changeUserTeam,
  createUser,
  updateUser,
  UserServiceError,
} from "@/services/user.service";
import { createUserSchema } from "@/lib/validations/user";

function makeUser(overrides: Partial<User> & Pick<User, "id" | "role">): User {
  const now = new Date();
  return {
    name: "Test User",
    email: `${overrides.id}@crewbase.dev`,
    teamId: null,
    team: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function stubPrismaMethod<T extends object, K extends keyof T>(
  t: TestContext,
  delegate: T,
  methodName: K,
  impl: (...args: never[]) => unknown
) {
  const original = delegate[methodName];
  const fn = t.mock.fn(impl);
  Object.defineProperty(delegate, methodName, {
    value: fn,
    writable: true,
    configurable: true,
    enumerable: true,
  });
  t.after(() => {
    Object.defineProperty(delegate, methodName, {
      value: original,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  });
  return fn;
}

test("1a) MANAGER cannot add ADMIN or another team's member via addTeamMember", async (t) => {
  const manager = makeUser({ id: "mgr-eng", role: Role.MANAGER, teamId: "team-eng" });
  const adminTarget = makeUser({ id: "adm-1", role: Role.ADMIN, teamId: null });
  const otherTeamTarget = makeUser({ id: "usr-dsn", role: Role.USER, teamId: "team-dsn" });

  stubPrismaMethod(t, prisma.team, "findUnique", async ({ where }: { where: { id: string } }) => {
    if (where.id === "team-eng") {
      return {
        id: "team-eng",
        name: "Engineering",
        code: "ENG",
        description: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }
    return null;
  });

  stubPrismaMethod(t, prisma.user, "findUnique", async ({ where }: { where: { id: string } }) => {
    if (where.id === "adm-1") return adminTarget;
    if (where.id === "usr-dsn") return otherTeamTarget;
    return null;
  });

  const userUpdateMock = stubPrismaMethod(
    t,
    prisma.user,
    "update",
    async ({ where, data }: { where: { id: string }; data: { teamId: string | null } }) => {
      const base = where.id === "adm-1" ? adminTarget : otherTeamTarget;
      return { ...base, teamId: data.teamId };
    }
  );

  await assert.rejects(
    () => addTeamMember(manager, "team-eng", "adm-1"),
    (err: unknown) => err instanceof TeamServiceError && err.status === 403
  );

  await assert.rejects(
    () => addTeamMember(manager, "team-eng", "usr-dsn"),
    (err: unknown) => err instanceof TeamServiceError && err.status === 403
  );

  assert.equal(userUpdateMock.mock.callCount(), 0);
});

test("1a) MANAGER cannot pull ADMIN or other team's member via changeUserTeam, nor reset another user's password via updateUser", async (t) => {
  const manager = makeUser({ id: "mgr-eng", role: Role.MANAGER, teamId: "team-eng" });
  const adminInOtherTeam = makeUser({ id: "adm-1", role: Role.ADMIN, teamId: "team-dsn" });
  const adminInSameTeam = makeUser({ id: "adm-same", role: Role.ADMIN, teamId: "team-eng" });
  const userInOtherTeam = makeUser({ id: "usr-dsn", role: Role.USER, teamId: "team-dsn" });
  const userInSameTeam = makeUser({ id: "usr-eng", role: Role.USER, teamId: "team-eng" });

  const dbUsers = new Map<string, User>([
    ["adm-1", adminInOtherTeam],
    ["adm-same", adminInSameTeam],
    ["usr-dsn", userInOtherTeam],
    ["usr-eng", userInSameTeam],
  ]);

  stubPrismaMethod(t, prisma.team, "findUnique", async ({ where }: { where: { id: string } }) => {
    if (where.id === "team-eng" || where.id === "team-dsn") {
      return {
        id: where.id,
        name: where.id,
        code: where.id.toUpperCase(),
        description: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }
    return null;
  });

  stubPrismaMethod(t, prisma.user, "findUnique", async ({ where }: { where: { id: string } }) => {
    return dbUsers.get(where.id) ?? null;
  });

  const userUpdateMock = stubPrismaMethod(
    t,
    prisma.user,
    "update",
    async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
      const existing = dbUsers.get(where.id)!;
      return { ...existing, ...data };
    }
  );

  await assert.rejects(
    () => changeUserTeam(manager, "adm-1", "team-eng"),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );

  await assert.rejects(
    () => changeUserTeam(manager, "usr-dsn", "team-eng"),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );

  await assert.rejects(
    () => updateUser(manager, "adm-same", { password: "NewPassword123" }),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );

  await assert.rejects(
    () => updateUser(manager, "usr-eng", { password: "NewPassword123" }),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );

  assert.equal(userUpdateMock.mock.callCount(), 0);
});

test("1b) MANAGER with no team cannot unassign other users via changeUserTeam", async (t) => {
  const teamlessManager = makeUser({ id: "mgr-none", role: Role.MANAGER, teamId: null });
  const otherUser = makeUser({ id: "usr-dsn", role: Role.USER, teamId: "team-dsn" });

  stubPrismaMethod(t, prisma.user, "findUnique", async ({ where }: { where: { id: string } }) => {
    return where.id === "usr-dsn" ? otherUser : null;
  });

  const userUpdateMock = stubPrismaMethod(
    t,
    prisma.user,
    "update",
    async ({ data }: { data: { teamId: string | null } }) => {
      return { ...otherUser, teamId: data.teamId };
    }
  );

  await assert.rejects(
    () => changeUserTeam(teamlessManager, "usr-dsn", null),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );

  assert.equal(userUpdateMock.mock.callCount(), 0);
});

test("1c) lib/auth.ts fails clearly when JWT_SECRET is missing (no hardcoded fallback)", () => {
  const env = { ...process.env };
  delete env.JWT_SECRET;

  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "-e",
      `import { generateToken } from "./lib/auth"; generateToken({ userId: "usr-1", role: "USER" });`,
    ],
    {
      cwd: process.cwd(),
      env,
      encoding: "utf8",
    }
  );

  assert.notEqual(
    result.status,
    0,
    `Expected missing JWT_SECRET to throw, but generateToken succeeded (stdout: ${result.stdout})`
  );
  assert.match(result.stderr, /JWT_SECRET/);
});

test("1d) createUserSchema requires a password", () => {
  const schemaResult = createUserSchema.safeParse({
    name: "Alice",
    email: "alice@example.com",
    role: Role.USER,
  });
  assert.equal(schemaResult.success, false, "createUserSchema should reject missing password");
});

test("1d) createUser does not fall back to Password@123 when password is omitted", async (t) => {
  const admin = makeUser({ id: "adm-1", role: Role.ADMIN });
  stubPrismaMethod(t, prisma.user, "findUnique", async () => null);

  const createMock = stubPrismaMethod(
    t,
    prisma.user,
    "create",
    async ({ data }: { data: Record<string, unknown> }) => {
      return makeUser({
        id: "usr-new",
        role: Role.USER,
        name: String(data.name),
        email: String(data.email),
      });
    }
  );

  await assert.rejects(
    () =>
      createUser(admin, {
        name: "Alice",
        email: "alice@example.com",
        role: Role.USER,
      } as unknown as Parameters<typeof createUser>[1])
  );

  assert.equal(createMock.mock.callCount(), 0);
});
