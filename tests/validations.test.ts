import test from "node:test";
import assert from "node:assert/strict";
import { loginSchema, registerSchema } from "../lib/validations/auth";
import {
  createUserSchema,
  updateUserSchema,
  userQuerySchema,
  changeRoleSchema,
  changeTeamSchema,
} from "../lib/validations/user";
import {
  createTeamSchema,
  updateTeamSchema,
  addTeamMemberSchema,
} from "../lib/validations/team";
import { Role } from "../types";

test("Validation: loginSchema", () => {
  const valid = loginSchema.safeParse({
    email: "test@example.com",
    password: "Password@123",
  });
  assert.equal(valid.success, true);

  const invalidEmail = loginSchema.safeParse({
    email: "not-an-email",
    password: "Password@123",
  });
  assert.equal(invalidEmail.success, false);

  const emptyPassword = loginSchema.safeParse({
    email: "test@example.com",
    password: "",
  });
  assert.equal(emptyPassword.success, false);
});

test("Validation: registerSchema password rules", () => {
  // Password requires >= 8 chars, 1 letter, 1 number
  assert.equal(
    registerSchema.safeParse({
      name: "John Doe",
      email: "john@example.com",
      password: "pass",
    }).success,
    false
  );

  assert.equal(
    registerSchema.safeParse({
      name: "John Doe",
      email: "john@example.com",
      password: "onlyletterslong",
    }).success,
    false
  );

  assert.equal(
    registerSchema.safeParse({
      name: "John Doe",
      email: "john@example.com",
      password: "1234567890",
    }).success,
    false
  );

  assert.equal(
    registerSchema.safeParse({
      name: "John Doe",
      email: "john@example.com",
      password: "validPassword123",
    }).success,
    true
  );
});

test("Validation: createUserSchema and userQuerySchema", () => {
  assert.equal(
    createUserSchema.safeParse({
      name: "Alice",
      email: "alice@company.com",
      password: "SecurePassword123",
      role: Role.MANAGER,
    }).success,
    true
  );

  assert.equal(
    createUserSchema.safeParse({
      name: "Alice",
      email: "alice@company.com",
      role: Role.MANAGER,
    }).success,
    false
  );

  assert.equal(
    updateUserSchema.safeParse({
      name: "Alice Updated",
      password: "NewPassword123!",
    }).success,
    true
  );

  const query = userQuerySchema.parse({
    page: "2",
    pageSize: "25",
    search: "Elena",
    role: "ADMIN",
  });
  assert.equal(query.page, 2);
  assert.equal(query.pageSize, 25);
  assert.equal(query.search, "Elena");
  assert.equal(query.role, "ADMIN");
});

test("Validation: createTeamSchema", () => {
  assert.equal(
    createTeamSchema.safeParse({
      name: "DevOps Squad",
      code: "DEVOPS",
      description: "Cloud ops",
    }).success,
    true
  );

  // Short code failure
  assert.equal(
    createTeamSchema.safeParse({
      name: "DevOps Squad",
      code: "D",
    }).success,
    false
  );
});

test("Validation: registerSchema normalization & team/role/team-change schemas", () => {
  const reg = registerSchema.parse({
    name: "  Jane Doe  ",
    email: "  JANE@Example.COM ",
    password: "ValidPassword1",
    teamCode: " eng ",
  });
  assert.equal(reg.name, "Jane Doe");
  assert.equal(reg.email, "jane@example.com");

  assert.equal(
    updateUserSchema.safeParse({ password: "short" }).success,
    false
  );
  assert.equal(changeRoleSchema.safeParse({ role: Role.MANAGER }).success, true);
  assert.equal(changeRoleSchema.safeParse({ role: "SUPERADMIN" }).success, false);
  assert.equal(changeTeamSchema.safeParse({ teamId: null }).success, true);
  assert.equal(changeTeamSchema.safeParse({ teamId: "team-eng" }).success, true);
  assert.equal(updateTeamSchema.safeParse({ name: "Core Engineering" }).success, true);
  assert.equal(updateTeamSchema.safeParse({ name: "A" }).success, false);
  assert.equal(addTeamMemberSchema.safeParse({ userId: "usr-1" }).success, true);
  assert.equal(addTeamMemberSchema.safeParse({ userId: "" }).success, false);
});
