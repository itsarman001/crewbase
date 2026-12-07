import test, { TestContext } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "@/lib/prisma";
import { generateToken, verifyToken } from "@/lib/auth";
import { Role, User } from "@/types";
import {
  addTeamMember,
  removeTeamMember,
  TeamServiceError,
  updateTeam,
} from "@/services/team.service";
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

test("1a) MANAGER cannot add ADMIN, MANAGER, or another team's member via addTeamMember/removeTeamMember", async (t) => {
  const manager = makeUser({ id: "mgr-eng", role: Role.MANAGER, teamId: "team-eng" });
  const adminTarget = makeUser({ id: "adm-1", role: Role.ADMIN, teamId: null });
  const otherManagerSameTeam = makeUser({ id: "mgr-2", role: Role.MANAGER, teamId: "team-eng" });
  const otherManagerUnassigned = makeUser({ id: "mgr-3", role: Role.MANAGER, teamId: null });
  const otherTeamTarget = makeUser({ id: "usr-dsn", role: Role.USER, teamId: "team-dsn" });
  const unassignedUser = makeUser({ id: "usr-free", role: Role.USER, teamId: null });

  const dbUsers = new Map<string, User>([
    ["adm-1", adminTarget],
    ["mgr-2", otherManagerSameTeam],
    ["mgr-3", otherManagerUnassigned],
    ["usr-dsn", otherTeamTarget],
    ["usr-free", unassignedUser],
  ]);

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
    return dbUsers.get(where.id) ?? null;
  });

  const userUpdateMock = stubPrismaMethod(
    t,
    prisma.user,
    "update",
    async ({ where, data }: { where: { id: string }; data: { teamId: string | null } }) => {
      const base = dbUsers.get(where.id)!;
      return { ...base, teamId: data.teamId };
    }
  );

  await assert.rejects(
    () => addTeamMember(manager, "team-eng", "adm-1"),
    (err: unknown) => err instanceof TeamServiceError && err.status === 403
  );

  await assert.rejects(
    () => addTeamMember(manager, "team-eng", "mgr-3"),
    (err: unknown) => err instanceof TeamServiceError && err.status === 403
  );

  await assert.rejects(
    () => addTeamMember(manager, "team-eng", "usr-dsn"),
    (err: unknown) => err instanceof TeamServiceError && err.status === 403
  );

  await assert.rejects(
    () => removeTeamMember(manager, "team-eng", "mgr-2"),
    (err: unknown) => err instanceof TeamServiceError && err.status === 403
  );

  assert.equal(userUpdateMock.mock.callCount(), 0);

  // Allowed: manager can add an unassigned regular user to their own team
  const added = await addTeamMember(manager, "team-eng", "usr-free");
  assert.equal(added.teamId, "team-eng");
});

test("1a) MANAGER cannot move/edit ADMIN or MANAGER, pull other team members, or reset others' passwords", async (t) => {
  const manager = makeUser({ id: "mgr-eng", role: Role.MANAGER, teamId: "team-eng" });
  const admin = makeUser({ id: "adm-1", role: Role.ADMIN, teamId: "team-eng" });
  const adminInOtherTeam = makeUser({ id: "adm-2", role: Role.ADMIN, teamId: "team-dsn" });
  const managerInSameTeam = makeUser({ id: "mgr-2", role: Role.MANAGER, teamId: "team-eng" });
  const userInOtherTeam = makeUser({ id: "usr-dsn", role: Role.USER, teamId: "team-dsn" });
  const userInSameTeam = makeUser({ id: "usr-eng", role: Role.USER, teamId: "team-eng" });

  const dbUsers = new Map<string, User>([
    ["mgr-eng", manager],
    ["adm-1", admin],
    ["adm-2", adminInOtherTeam],
    ["mgr-2", managerInSameTeam],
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

  // changeUserTeam blocked for ADMIN, another MANAGER, and another team's member
  await assert.rejects(
    () => changeUserTeam(manager, "adm-2", "team-eng"),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );
  await assert.rejects(
    () => changeUserTeam(manager, "mgr-2", null),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );
  await assert.rejects(
    () => changeUserTeam(manager, "usr-dsn", "team-eng"),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );

  // updateUser teamId path enforces the exact same rules
  await assert.rejects(
    () => updateUser(manager, "adm-2", { teamId: "team-eng" }),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );
  await assert.rejects(
    () => updateUser(manager, "usr-dsn", { teamId: "team-eng" }),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );
  await assert.rejects(
    () => updateUser(manager, "usr-eng", { teamId: "team-dsn" }),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );
  await assert.rejects(
    () => updateUser(userInSameTeam, "usr-eng", { teamId: "team-dsn" }),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );

  // Managers cannot edit ADMIN or another MANAGER even in same team
  await assert.rejects(
    () => updateUser(manager, "adm-1", { name: "Renamed" }),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );
  await assert.rejects(
    () => updateUser(manager, "mgr-2", { name: "Renamed" }),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );

  // Only self or ADMIN can change a password
  await assert.rejects(
    () => updateUser(manager, "adm-1", { password: "NewPassword123" }),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );
  await assert.rejects(
    () => updateUser(manager, "usr-eng", { password: "NewPassword123" }),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );

  assert.equal(userUpdateMock.mock.callCount(), 0);

  // Allowed: self password change and ADMIN password change
  await updateUser(userInSameTeam, "usr-eng", { password: "NewPassword123" });
  await updateUser(admin, "usr-eng", { password: "AdminResetPassword123" });
  assert.equal(userUpdateMock.mock.callCount(), 2);
});

test("1b) MANAGER with no team gets no management rights", async (t) => {
  const teamlessManager = makeUser({ id: "mgr-none", role: Role.MANAGER, teamId: null });
  const otherUser = makeUser({ id: "usr-dsn", role: Role.USER, teamId: "team-dsn" });
  const unassignedUser = makeUser({ id: "usr-free", role: Role.USER, teamId: null });

  const dbUsers = new Map<string, User>([
    ["mgr-none", teamlessManager],
    ["usr-dsn", otherUser],
    ["usr-free", unassignedUser],
  ]);

  stubPrismaMethod(t, prisma.team, "findUnique", async ({ where }: { where: { id: string } }) => {
    if (where.id === "team-dsn") {
      return {
        id: "team-dsn",
        name: "Design",
        code: "DSN",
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
    () => changeUserTeam(teamlessManager, "usr-dsn", null),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );
  await assert.rejects(
    () => changeUserTeam(teamlessManager, "usr-free", "team-dsn"),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );
  await assert.rejects(
    () => updateUser(teamlessManager, "usr-dsn", { name: "Blocked" }),
    (err: unknown) => err instanceof UserServiceError && err.status === 403
  );
  await assert.rejects(
    () => updateTeam(teamlessManager, "team-dsn", { name: "Blocked" }),
    (err: unknown) => err instanceof TeamServiceError && err.status === 403
  );
  await assert.rejects(
    () => addTeamMember(teamlessManager, "team-dsn", "usr-free"),
    (err: unknown) => err instanceof TeamServiceError && err.status === 403
  );

  assert.equal(userUpdateMock.mock.callCount(), 0);
});

test("1c) lib/auth.ts fails clearly when JWT_SECRET is missing (no hardcoded fallback)", (t) => {
  const previousSecret = process.env.JWT_SECRET;
  delete process.env.JWT_SECRET;
  t.after(() => {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  });

  assert.throws(
    () => generateToken({ userId: "usr-1", role: Role.USER }),
    /JWT_SECRET/
  );
  assert.throws(() => verifyToken("some.fake.token"), /JWT_SECRET/);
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
