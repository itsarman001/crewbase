# Crewbase

**A full-stack team and role-based access control (RBAC) management platform built with Next.js 16, Prisma, and PostgreSQL.**

Crewbase lets organisations manage users, teams, and permissions through a secure, role-aware dashboard. Authentication is handled with hashed passwords and JWTs in cookies, every protected route is checked against the caller's role, and the UI adapts to what each role is allowed to do.

> **Status:** ✅ Backend and frontend phases complete. Latest work lives on the [`develop` branch](https://github.com/itsarman001/crewbase/tree/develop).

<!-- Add screenshots or a short GIF here. This is the single biggest upgrade to a README:
![Login](./docs/login.png)
![Dashboard](./docs/dashboard.png)
-->

---

## Why I built this

I'm a frontend developer who wanted to own the whole stack, not just the UI. Crewbase is how I learned backend engineering end to end: schema design, password hashing, token-based auth, RBAC enforcement, and wiring all of it into a modern React frontend.

It started from an existing reference project. From there I made my own choices (Dockerised Postgres, pnpm, shadcn/ui, my own structure) and added features of my own. Notes on decisions, challenges, and a dated changelog are in my [knowledge vault](https://github.com/itsarman001).

---

## Features

**Authentication**
- Register, login, logout, and "current user" endpoints
- Passwords hashed with `bcryptjs`
- JWTs issued on login and stored in cookies
- Server-side validation on all inputs

**Authorisation (RBAC)**
- Four roles: Admin, Manager, User, Guest
- Central `can()` permission helper in `lib/permissions.ts` shared across services, API routes, and UI
- Next.js 16 `proxy.ts` verifies the JWT cookie for fast redirects while route handlers and services enforce full DB-backed authorization

**Team and user management**
- Users, teams, and roles endpoints
- Assign roles and manage team members

**Frontend**
- Role-based dashboard that shows each role only what it can access
- Auth context for client-side session state
- Client forms validated with shared Zod schemas (`lib/validations/`)
- UI built with shadcn/ui, designed in Google Stitch

---

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, server and client components, server actions) |
| Language | TypeScript |
| Database | PostgreSQL 17 (Docker) |
| ORM | Prisma 6 |
| Auth | JWT (`jsonwebtoken`), `bcryptjs`, HTTP cookies |
| UI | shadcn/ui, Tailwind CSS |
| Tooling | pnpm, Docker Compose |

---

## Roles

| Role | Intended access |
|---|---|
| **Admin** | Full control over users, teams, and role assignment |
| **Manager** | Manage their team and its members |
| **User** | Standard access to their own team's resources |
| **Guest** | Limited, read-only access |

---

## API overview

| Area | Routes |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Users | Create, read, update, delete users |
| Teams | Create teams, list teams, manage membership |
| Access | Assign roles, add or remove team members |

Protected routes pass through `proxy.ts` for fast JWT cookie checks and redirects; full session loading and RBAC authorization are enforced in API route handlers and services.

---

## Getting started

### Prerequisites
- Node.js (LTS)
- [pnpm](https://pnpm.io/)
- [Docker](https://www.docker.com/) with Docker Compose

### Setup

```bash
# 1. Clone
git clone https://github.com/itsarman001/crewbase.git
cd crewbase

# 2. Install dependencies (pnpm only)
pnpm install

# 3. Configure environment
cp .env.example .env
# Edit .env and set a strong JWT_SECRET and matching Postgres credentials

# 4. Start PostgreSQL (Docker)
docker compose up -d

# 5. Apply migrations and generate the Prisma client
pnpm prisma migrate dev

# 6. Seed starter teams and users
pnpm db:seed

# 7. Run the dev server
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment variables

| Variable | Description |
|---|---|
| `POSTGRES_USER` | PostgreSQL username used by `docker-compose.yml` |
| `POSTGRES_PASSWORD` | PostgreSQL password used by `docker-compose.yml` |
| `POSTGRES_DB` | PostgreSQL database name (`crewbase`) |
| `DATABASE_URL` | PostgreSQL connection string matching the credentials above |
| `JWT_SECRET` | Required secret used to sign and verify JWTs (app fails if missing) |
| `JWT_EXPIRES_IN` | Token lifetime (defaults to `7d`) |

### Scripts

| Script | Purpose |
|---|---|
| `pnpm dev` | Start Next.js development server |
| `pnpm build` | Build production bundle and run TypeScript check |
| `pnpm start` | Start production server |
| `pnpm lint` | Run ESLint |
| `pnpm test` | Run unit, proxy, and API tests (`tsx --test tests/**/*.test.ts`) |
| `pnpm db:generate` | Generate Prisma client |
| `pnpm db:migrate` | Run `prisma migrate dev` |
| `pnpm db:push` | Push schema without creating a migration |
| `pnpm db:seed` | Seed sample teams and users (`prisma/seed.ts`) |
| `pnpm db:studio` | Open Prisma Studio |

---

## Documentation & Architecture

- [Product Requirements (PRD)](./docs/PRD.md) — product goals and user stories
- [Specification](./docs/SPEC.md) — data model, validation rules, permission matrix, route access
- [Architecture](./docs/ARCHITECTURE.md) — layering (`app` → `services` → `prisma`), folder layout, request flow
- [API Reference](./docs/API.md) — endpoint contracts and error codes
- [Design System](./docs/DESIGN.md) — Stitch screen inventory and UI tokens
- [Tasks](./docs/TASKS.md) — delivery phases and checklist

---

## Project structure

```
crewbase/
├── app/               # App Router pages, layouts, and API route handlers
├── components/        # UI components (shadcn/ui and feature views)
├── docs/              # PRD, SPEC, ARCHITECTURE, API, DESIGN, TASKS
├── lib/               # Auth helpers, permissions (can()), Prisma singleton, rate limiter, Zod schemas
├── prisma/            # Schema, migrations, and seed script
├── services/          # Business logic and database queries
├── tests/             # Unit, proxy, RBAC hardening, and API tests
├── types/             # Shared TypeScript interfaces and Role enum
├── proxy.ts           # Next.js 16 JWT cookie check and route redirects
└── docker-compose.yml # Local PostgreSQL 17
```

---

## Key decisions

- **Prisma 6 over 7:** downgraded to 6.19.0 to keep dependencies stable while learning.
- **Docker for Postgres:** one `docker compose up` gives a reproducible database on any machine.
- **pnpm over npm:** noticeably faster installs.
- **Role checks in middleware:** authorisation is enforced centrally rather than scattered across handlers.

---

## Roadmap

- [x] Project setup (Next.js 16, pnpm, Docker Postgres)
- [x] Prisma schema and migrations
- [x] Auth helpers (hashing, tokens, permission checks)
- [x] Register, login, logout, and `me` endpoints
- [x] JWT and role middleware
- [x] Users, teams, and roles endpoints
- [x] shadcn/ui frontend with role-based dashboard
- [x] Automated tests (unit, proxy, RBAC hardening, and API authorization matrix)
- [ ] Deployment

---

## What I learned

- Designing relational schemas and migrations with Prisma and PostgreSQL
- Secure password handling and stateless auth with JWTs and cookies
- Modelling RBAC and enforcing it in middleware
- Next.js 16 App Router: server vs client components, server actions, `useActionState`
- Running a reproducible dev environment with Docker

---

## Author

**Arman**, Frontend Developer
GitHub: [@itsarman001](https://github.com/itsarman001)
