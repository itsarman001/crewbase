# Crewbase RBAC Hardening — Fixes, Changes & Tasks Report

Branch: `fix/rbac-hardening` (branched from `develop`, not merged into `develop` or `main`).

---

## 1. Summary of Security Fixes & Changes

### 1.1 Centralize RBAC rules in `lib/permissions.ts` (`791fd52`)
- **Files changed**: [lib/permissions.ts](../lib/permissions.ts)
- **What changed**:
  - Extended `PermissionContext` with `targetUserRole` and `destinationTeamId`.
  - Added `users:view_all`, `users:change_password`, `users:change_team`, and `teams:view_all` actions.
  - Extracted `canManagerChangeMemberTeam` so `users:change_team` and `teams:manage_members` share the exact same checks.
  - Blocked `MANAGER` from editing or moving `ADMIN` or another `MANAGER`, pulling members from another team, or holding any management rights when `teamId` is `null`.
  - Restricted `users:change_password` to self or `ADMIN` only (excluding `GUEST`).
- **Outcome**: All RBAC rules live in `can()` and passed `tests/permissions.test.ts` (`8` tests) + `tests/rbac-hardening.test.ts`.

### 1.2 Remove inline role checks from services (`7fd9ed9`)
- **Files changed**: [services/user.service.ts](../services/user.service.ts), [services/team.service.ts](../services/team.service.ts)
- **What changed**:
  - Replaced inline `actor.role === Role.ADMIN` / `Role.MANAGER` checks in `listUsers`, `getUserById`, `updateUser`, `changeUserTeam`, `listTeams`, and `getTeamById` with `can()` calls.
  - Updated `updateUser` so both `input.password` and `input.teamId` go through `can(actor, "users:change_password", ...)` and `can(actor, "users:change_team", ...)`.
  - Updated `addTeamMember` and `removeTeamMember` to pass `targetUserRole`, `targetUserTeamId`, and `destinationTeamId` to `can(actor, "teams:manage_members", ...)`.
- **Outcome**: Every path that mutates user profiles, passwords, or `teamId` enforces identical rules via `can()`.

### 1.3 Require `JWT_SECRET` without hardcoded fallback (`d82a3d5`)
- **Files changed**: [lib/auth.ts](../lib/auth.ts), [tests/auth.test.ts](../tests/auth.test.ts)
- **What changed**:
  - Removed `"fallback-crewbase-secret-dev-mode"`.
  - Added `getJwtSecret()`, called before signing in `generateToken()` and before `try/catch` in `verifyToken()`, throwing an explicit error if `process.env.JWT_SECRET` is unset or empty.
- **Outcome**: Misconfigured environments fail loudly instead of signing tokens with a public fallback string.

### 1.4 Require explicit password in `createUser`, schema, and form (`df300c3`)
- **Files changed**: [lib/validations/user.ts](../lib/validations/user.ts), [services/user.service.ts](../services/user.service.ts), [components/users/invite-user-dialog.tsx](../components/users/invite-user-dialog.tsx), [tests/validations.test.ts](../tests/validations.test.ts)
- **What changed**:
  - Made `password` required in `createUserSchema` (reusing a shared `passwordSchema` rule).
  - Removed `?? "Password@123"` in `createUser` and validated `input.password` directly inside `createUser`.
  - Added a required password field and `createUserSchema` validation to `InviteUserDialog` and removed the default-password toast message.
- **Outcome**: No newly created user gets a predictable default password.

### 1.5 Prevent `proxy.ts` expired/invalid cookie redirect loops (`7ef5320`)
- **Files changed**: [proxy.ts](../proxy.ts), [lib/auth.ts](../lib/auth.ts), [app/(dashboard)/layout.tsx](../app/(dashboard)/layout.tsx), [app/(dashboard)/dashboard/page.tsx](../app/(dashboard)/dashboard/page.tsx), [app/(dashboard)/users/page.tsx](../app/(dashboard)/users/page.tsx), [app/(dashboard)/teams/page.tsx](../app/(dashboard)/teams/page.tsx), [app/(dashboard)/roles/page.tsx](../app/(dashboard)/roles/page.tsx), [tests/proxy.test.ts](../tests/proxy.test.ts)
- **What changed**:
  - Updated `proxy.ts` to verify the JWT with `verifyToken(token)` instead of `Boolean(token)`.
  - Cleared invalid/expired cookies (`Max-Age=0`) on redirect or pass-through.
  - Added `?reason=session_expired` handling on `/login` for DB-deleted-user sessions so `/login` does not bounce back to `/dashboard`.
- **Outcome**: Verified via `tests/proxy.test.ts` and live HTTP calls (`GET /dashboard` with bad cookie → `307 /login` + `Max-Age=0`; `GET /login` with bad cookie → `200` + `Max-Age=0`).

### 1.6 Security review hardening (`358d040`)
- **Files changed**: [lib/rate-limit.ts](../lib/rate-limit.ts), [app/api/auth/login/route.ts](../app/api/auth/login/route.ts), [app/api/auth/register/route.ts](../app/api/auth/register/route.ts), [app/api/auth/logout/route.ts](../app/api/auth/logout/route.ts), [services/auth.service.ts](../services/auth.service.ts), [services/user.service.ts](../services/user.service.ts), [tests/api.test.ts](../tests/api.test.ts)
- **What changed**:
  - Centralized cookie options via `getAuthCookieOptions()` (`httpOnly: true`, `secure: process.env.NODE_ENV === "production"`, `sameSite: "lax"`, `path: "/"`).
  - Narrowed email-existence Prisma lookups in `registerUser` and `createUser` to `select: { id: true }`.
  - Added in-memory login brute-force rate limiting (`5` failed attempts per 15 minutes per IP + email → `429 RATE_LIMITED` + `Retry-After` header; clears on valid login).
- **Outcome**: Verified via `tests/api.test.ts` and live HTTP calls (`attempt #6 => HTTP 429 Retry-After=900`).

### 1.7 Documentation & Task Updates (`3ea0b50`)
- **Files changed**: [README.md](../README.md), [docs/TASKS.md](../docs/TASKS.md)
- **What changed**:
  - Updated `README.md` with Docker/env/migrate/seed instructions, all pnpm scripts, accurate root directory structure (`app/`, `components/`, `lib/`, `services/`, `tests/`, `prisma/`, `proxy.ts`), and links to `docs/*.md`.
  - Ticked `3.1`, `3.2`, `3.4`, `3.5` in `docs/TASKS.md`; left `3.3` unticked for manual UI verification.

---

## 2. Commit History on `fix/rbac-hardening`

| Commit | Description |
|---|---|
| `14bc155` | `test: add rbac hardening test suite and disable optional pgadmin service` |
| `791fd52` | `fix(permissions): harden manager, password, and team-change rules in can()` |
| `7fd9ed9` | `fix(services): enforce can() across user and team services without inline role checks` |
| `d82a3d5` | `fix(auth): require JWT_SECRET without hardcoded fallback` |
| `df300c3` | `fix(users): require explicit password in createUser, schema, and invite form` |
| `f8a96f9` | `test(rbac): add regression tests for RBAC hardening and auth checks` |
| `ca5de96` | `test(unit): expand unit tests for permissions, auth, and validation schemas` |
| `7ef5320` | `fix(proxy): verify JWT cookie and clear invalid tokens to prevent redirect loops` |
| `d89e55b` | `test(api): add endpoint authorization tests for auth flow and all roles` |
| `358d040` | `fix(security): centralize cookie flags, narrow existence selects, and rate-limit login` |
| `3ea0b50` | `docs: update README setup/architecture guide and tick Phase 3 tasks` |

---

## 3. Manual Test Checklist (`TASKS.md` 3.3)

Database (`crewbase-db`) is running and freshly seeded (`Password@123` for all seeded accounts).  
*(Note: A `next-server` process is already listening on port `3000`; restart it if it was started before the latest build.)*

- [ ] **Unauthenticated & invalid cookie**: Visit `/dashboard` logged out → `/login`; set bogus `token` cookie and visit `/dashboard` + `/login` → lands on `/login` once without a loop; 5 wrong logins → 6th shows rate-limit error.
- [ ] **Admin** (`olivia.bennett@crewbase.dev`): Sees all nav items, invites user with explicit password, edits/deletes non-last-admin, edits roles on `/roles`, cannot demote/delete last Admin.
- [ ] **Manager** (`daniel.foster@crewbase.dev`, `ENG`): `/roles` gives `403`, `/users` and `/teams` scoped to `ENG`, can add/remove unassigned `USER` in `ENG`, cannot pull `DSN` member, cannot edit/move `ADMIN`/`MANAGER`, cannot change another user's password.
- [ ] **User** (`ethan.clarke@crewbase.dev`, `ENG`): `/roles` gives `403`, `/users` and `/teams` scoped read-only, `/profile` updates own name.
- [ ] **Guest** (`noah.whitaker@partner.example`): Limited `/dashboard` only; `/users`, `/teams`, `/roles` render `403`.
