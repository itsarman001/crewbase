# Unslop polish — design

Date: 2026-12-29. Branch: `develop` (local only; no push to `main` without asking).

## Intent

Crewbase screens look AI-generated in predictable, fixable ways. This pass removes
those tells while keeping the product, layout, Stitch tokens, and behavior intact.

## Direction (unslop)

- **Product:** one workspace where an admin assigns people to teams and roles
  (Admin / Manager / User / Guest), enforced by the API.
- **Character:** exact, dry, roster-like.
- **World:** shift roster / key rack — who is on, who can open what. Neutrals
  stay the documented zinc/graphite ramp; no new tint.
- **Moments:** the role-distribution bar on the dashboard and mono team codes.
  Richness stays there; chrome stays quiet.
- **Signature:** the mono team code, used consistently.

## Audit summary (light-to-medium slop; code audit, no screenshots available)

- Color: login gradient line; hard-coded indigo/blue chart bars and violet
  chart tokens; per-team colored icons. Brand indigo (`#4f46e5`, DESIGN.md) stays
  as the single accent.
- Type: `font-bold` headings; uppercase tracked labels; RoleBadge uppercases
  itself; `text-[10px]/[11px]` sizes and 44 arbitrary px values.
- Copy: "Welcome back" greeting headline; `!` toasts; hype nouns (Zero-Trust
  Enforced, Governance Telemetry, Personnel Directory Snapshot,
  High-velocity orchestration); mixed Squad/Team naming (PRD/SPEC say Team);
  invented claims (99.2% / SOC-2 stat, SOC-2 register line, Okta/SAML profile line).
- Motion/details: pulsing non-live dot; `transition-all` and hover shadows in
  app components; pill-shaped count badges.

## Approaches considered

1. **Polish whole app (chosen).** Fix the audit list app-wide in unslop pass
   order; keep Stitch tokens, layout, Geist; normalize UI noun to Team; remove
   invented claims/stats (replace the fake 4th dashboard stat with a real
   no-team member count); no API-shape, DB, or backend changes.
2. Pilot on login + dashboard first, then roll out. Lower risk, slower.
3. Full redesign beyond Stitch. Rejected: DESIGN.md names Stitch as source of
   truth; bigger diff for no product gain.

## Constraints

- Match `docs/SPEC.md` and `docs/DESIGN.md`; `pnpm lint`, `pnpm build`, tests pass.
- shadcn primitives in `components/ui/` stay upstream (no fork edits); fixes land
  in app components.
- Work on `develop` only. No push to `main` without asking.
