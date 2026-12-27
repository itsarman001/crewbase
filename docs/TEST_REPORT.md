# Crewbase RBAC Hardening — Test Report

Branch: `fix/rbac-hardening`  
Test runner: `pnpm test` (`tsx --test tests/**/*.test.ts`) + live HTTP checks against PostgreSQL 17 (`crewbase-db`) and Next.js `16.4.2`.

---

## 1. Baseline (Step 0 — on `develop` before changes)

- `pnpm lint`: Exit code `0` (`eslint`, no errors or warnings)
- `pnpm test`: Exit code `0` (`13` passed, `0` failed, `0` skipped)
- `pnpm build`:
  - Offline sandbox failed fetching Google Fonts (`Geist`, `Geist Mono`).
  - With network access, first run hit `SecurityFatalError` recommending upgrading Next.js `16.4.2`.
  - Retry passed with exit code `0` (`21/21` static pages generated; `PrismaClientInitializationError` logged because PostgreSQL wasn't running at baseline).

---

## 2. Step 1 Failing Reproduction Tests (Before Fixes)

Added [tests/rbac-hardening.test.ts](../tests/rbac-hardening.test.ts) asserting the required security rules before applying fixes. All 6 new tests failed as expected (`13` pass, `6` fail):

```text
✖ 1a) MANAGER cannot add ADMIN or another team's member via addTeamMember (6.020449ms)
  AssertionError [ERR_ASSERTION]: Missing expected rejection.
✖ 1a) MANAGER cannot pull ADMIN or other team's member via changeUserTeam, nor reset another user's password via updateUser (1.386191ms)
  AssertionError [ERR_ASSERTION]: Missing expected rejection.
✖ 1b) MANAGER with no team cannot unassign other users via changeUserTeam (2.411106ms)
  AssertionError [ERR_ASSERTION]: Missing expected rejection.
✖ 1c) lib/auth.ts fails clearly when JWT_SECRET is missing (no hardcoded fallback) (392.112024ms)
  AssertionError [ERR_ASSERTION]: Expected missing JWT_SECRET to throw, but generateToken succeeded
✖ 1d) createUserSchema requires a password (7.929165ms)
  AssertionError [ERR_ASSERTION]: createUserSchema should reject missing password
✖ 1d) createUser does not fall back to Password@123 when password is omitted (403.723314ms)
  AssertionError [ERR_ASSERTION]: Missing expected rejection.
```

---

## 3. Final Automated Test Suite (`pnpm test`)

All 29 tests across 6 test files pass after the final edit:

- [tests/auth.test.ts](../tests/auth.test.ts) — password hashing/verification, JWT generation/verification, expired/wrong-secret rejection, `safeUserSelect` omitting `password`
- [tests/permissions.test.ts](../tests/permissions.test.ts) — role matrix, route access, role hierarchy, hardened manager/password/team-change/view rules
- [tests/validations.test.ts](../tests/validations.test.ts) — `loginSchema`, `registerSchema`, `createUserSchema`, `updateUserSchema`, `changeRoleSchema`, `changeTeamSchema`, `userQuerySchema`, `createTeamSchema`, `updateTeamSchema`, `addTeamMemberSchema`
- [tests/rbac-hardening.test.ts](../tests/rbac-hardening.test.ts) — regression tests for 1a–1d, `updateUser` `teamId` enforcement, `removeTeamMember`, teamless manager restrictions, missing `JWT_SECRET` error
- [tests/proxy.test.ts](../tests/proxy.test.ts) — unauthenticated redirects, expired/invalid cookie redirect-loop prevention and cookie clearing, `?reason=session_expired` loop-break, valid token routing
- [tests/api.test.ts](../tests/api.test.ts) — auth flow, cookie flags, login rate limiting (`429`), and role-by-endpoint matrix (`401`/`403`/`200`/`201`/`409`) with zero `password` leakage

```text
$ tsx --test tests/**/*.test.ts
✔ API 3.2: Auth flow (register, login, me, logout) & cookie flags (3365.210079ms)
✔ API 3.5: Login rate limiting blocks brute-force attempts with 429 and resets after clear (2448.589712ms)
✔ API 3.2: Role authorization matrix across every endpoint (401 / 403 / 200 / 201 / 409) (2069.215789ms)
✔ Auth: Password hashing & verification (1502.320848ms)
✔ Auth: JWT token generation & verification (15.134796ms)
✔ Auth: safeUserSelect never includes password (0.38085ms)
✔ Permission Matrix: Dashboard access (1.590284ms)
✔ Permission Matrix: Role & RBAC view/manage (0.408736ms)
✔ Permission Matrix: User creation, deletion, role assignment (0.23571ms)
✔ Permission Matrix: User editing permissions (0.312292ms)
✔ Permission Matrix: Teams view and management (0.416682ms)
✔ Route Access Checks (0.290538ms)
✔ Role Hierarchy Helper (0.158243ms)
✔ Permission Matrix: Hardened manager, password, team-change, and view rules (0.425423ms)
✔ Proxy: unauthenticated user on protected routes redirects to /login without looping (19.335964ms)
✔ Proxy: expired or invalid cookie on /dashboard or /login does NOT cause a redirect loop and clears cookie (17.456855ms)
✔ Proxy: session_expired query on /login breaks stale valid-signature DB-deleted loop (2.935943ms)
✔ Proxy: valid cookie redirects /login and / to /dashboard and allows protected routes (2.291408ms)
✔ 1a) MANAGER cannot add ADMIN, MANAGER, or another team's member via addTeamMember/removeTeamMember (16.05118ms)
✔ 1a) MANAGER cannot move/edit ADMIN or MANAGER, pull other team members, or reset others' passwords (990.871832ms)
✔ 1b) MANAGER with no team gets no management rights (1.858398ms)
✔ 1c) lib/auth.ts fails clearly when JWT_SECRET is missing (no hardcoded fallback) (0.508318ms)
✔ 1d) createUserSchema requires a password (2.718578ms)
✔ 1d) createUser does not fall back to Password@123 when password is omitted (1.340935ms)
✔ Validation: loginSchema (4.392443ms)
✔ Validation: registerSchema password rules (1.887228ms)
✔ Validation: createUserSchema and userQuerySchema (3.578343ms)
✔ Validation: createTeamSchema (1.357079ms)
✔ Validation: registerSchema normalization & team/role/team-change schemas (2.002659ms)
ℹ tests 29
ℹ suites 0
ℹ pass 29
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 8245.796262
```

- `pnpm lint`: Exit code `0`
- `pnpm build`: Exit code `0` (`21/21` pages built)

---

## 4. Live Environment & HTTP API Verification Output

Environment verified with PostgreSQL 17 (`crewbase-db` healthy on `127.0.0.1:5432`), Prisma migrations up to date (`1 migration found`), database seeded (`4 teams`, `17 users`), and `next start -p 3001` serving the production build:

```text
$ docker compose ps
NAME          IMAGE                COMMAND                  SERVICE   CREATED       STATUS                    PORTS
crewbase-db   postgres:17-alpine   "docker-entrypoint.s…"   db        7 hours ago   Up 47 minutes (healthy)   127.0.0.1:5432->5432/tcp

$ pnpm prisma migrate status
1 migration found in prisma/migrations
Database schema is up to date!

$ pnpm db:seed
Started Database Seeding...
Seeded 4 teams
Seeded 17 users
Seeding complete. Default password for all accounts: Password@123
```

Live HTTP calls executed against `http://localhost:3001`:

```text
=== 1. HEALTH & UNAUTHENTICATED CHECKS ===
GET /api/health => HTTP 200 [Database connected successfully]
GET /api/auth/me (unauth) => HTTP 401 [UNAUTHENTICATED: Authentication required]
GET /api/users (unauth) => HTTP 401 [UNAUTHENTICATED: Authentication required]
GET /api/teams (unauth) => HTTP 401 [UNAUTHENTICATED: Authentication required]
GET /api/roles (unauth) => HTTP 401 [UNAUTHENTICATED: Authentication required]

=== 2. PROXY REDIRECT LOOP CHECK ===
GET /dashboard (invalid cookie) => HTTP 307 Location=/login
  Set-Cookie: token=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=lax
GET /login (invalid cookie) => HTTP 200
  Set-Cookie: token=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=lax

=== 3. AUTH FLOW & COOKIE FLAGS ===
POST /api/auth/register (role: ADMIN ignored -> USER) => HTTP 201 [user]
  Registered role: USER
  Set-Cookie: token=<jwt>; Path=/; Expires=...; Max-Age=604800; Secure; HttpOnly; SameSite=lax
POST /api/auth/register (duplicate) => HTTP 409 [CONFLICT: A user with this email address already exists]
GET /api/auth/me (signed in) => HTTP 200 [user]
POST /api/auth/logout => HTTP 200 [message]
  Set-Cookie: token=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=lax

=== 4. LOGIN RATE LIMITING ===
POST /api/auth/login failed #1 => HTTP 401 [UNAUTHENTICATED: Invalid email or password]
POST /api/auth/login failed #2 => HTTP 401 [UNAUTHENTICATED: Invalid email or password]
POST /api/auth/login failed #3 => HTTP 401 [UNAUTHENTICATED: Invalid email or password]
POST /api/auth/login failed #4 => HTTP 401 [UNAUTHENTICATED: Invalid email or password]
POST /api/auth/login failed #5 => HTTP 401 [UNAUTHENTICATED: Invalid email or password]
POST /api/auth/login attempt #6 (blocked) => HTTP 429 Retry-After=900 [RATE_LIMITED: Too many failed login attempts. Please try again later.]

=== 5. SEEDED ROLES LIVE API MATRIX ===
ADMIN GET /api/roles => HTTP 200 [roles,config,matrix,distribution,totalUsers]
ADMIN POST /api/users (missing password) => HTTP 400 [VALIDATION_ERROR: Invalid input parameters]
ADMIN POST /api/users (with password) => HTTP 201 [user]
ADMIN POST /api/teams => HTTP 201 [team]
MANAGER GET /api/roles => HTTP 403 [FORBIDDEN: Only workspace administrators can inspect RBAC policy]
MANAGER POST /api/users => HTTP 403 [FORBIDDEN: Only administrators can create users]
MANAGER pull ADMIN via /api/users/[id]/team => HTTP 403 [FORBIDDEN: You do not have permission to reassign squads]
MANAGER pull DSN user via /api/teams/[eng]/members => HTTP 403 [FORBIDDEN: You do not have permission to add this user to the squad]
MANAGER reset ENG user password via PATCH /api/users/[id] => HTTP 403 [FORBIDDEN: Only the user themselves or an administrator can change a password]
MANAGER add unassigned USER to ENG => HTTP 200 [member]
MANAGER remove ENG USER from ENG => HTTP 200 [member,message]
MANAGER edit ENG team => HTTP 200 [team]
MANAGER edit DSN team => HTTP 403 [FORBIDDEN: You do not have permission to edit this squad]
USER GET /api/roles => HTTP 403 [FORBIDDEN: Only workspace administrators can inspect RBAC policy]
USER GET /api/users => HTTP 200 [items,total,page,pageSize,totalPages]
USER GET /api/users/[dsnUser] => HTTP 403 [FORBIDDEN: You do not have permission to view this user]
USER PATCH self name => HTTP 200 [user]
USER PATCH self teamId => HTTP 403 [FORBIDDEN: You do not have permission to reassign squads]
GUEST GET /api/auth/me => HTTP 200 [user]
GUEST GET /api/users => HTTP 403 [FORBIDDEN: You do not have permission to view users]
GUEST GET /api/teams => HTTP 403 [FORBIDDEN: You do not have permission to view teams]
GUEST GET /api/roles => HTTP 403 [FORBIDDEN: Only workspace administrators can inspect RBAC policy]
GUEST PATCH self => HTTP 403 [FORBIDDEN: You do not have permission to edit this user]
CLEANUP DELETE signup user => HTTP 200 [message]
CLEANUP DELETE temp user => HTTP 200 [message]
CLEANUP DELETE temp team => HTTP 200 [message]
```
