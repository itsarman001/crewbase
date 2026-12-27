import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import {
  hashPassword,
  verifyPassword,
  generateToken,
  verifyToken,
  safeUserSelect,
} from "../lib/auth";
import { Role } from "../types";

test("Auth: Password hashing & verification", async () => {
  const password = "SuperSecretPassword123!";
  const hash = await hashPassword(password);

  assert.notEqual(hash, password);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("wrongpassword", hash), false);
});

test("Auth: JWT token generation & verification", (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = previousSecret || "test-jwt-secret-for-unit-tests";
  t.after(() => {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  });

  const token = generateToken({
    userId: "usr_test123",
    role: Role.MANAGER,
  });

  assert.equal(typeof token, "string");
  assert.ok(token.length > 20);

  const decoded = verifyToken(token);
  assert.ok(decoded);
  assert.equal(decoded?.userId, "usr_test123");
  assert.equal(decoded?.sub, "usr_test123");
  assert.equal(decoded?.role, Role.MANAGER);

  // Invalid token check
  assert.equal(verifyToken("invalid.token.here"), null);

  // Expired token check
  const expiredToken = jwt.sign(
    { sub: "usr_test123", userId: "usr_test123", role: Role.USER },
    process.env.JWT_SECRET,
    { expiresIn: -10 }
  );
  assert.equal(verifyToken(expiredToken), null);

  // Token signed with wrong secret check
  const wrongSecretToken = jwt.sign(
    { sub: "usr_test123", userId: "usr_test123", role: Role.USER },
    "completely-different-secret",
    { expiresIn: "1h" }
  );
  assert.equal(verifyToken(wrongSecretToken), null);
});

test("Auth: safeUserSelect never includes password", () => {
  assert.equal("password" in safeUserSelect, false);
  assert.equal(safeUserSelect.id, true);
  assert.equal(safeUserSelect.email, true);
  assert.equal(safeUserSelect.role, true);
});
