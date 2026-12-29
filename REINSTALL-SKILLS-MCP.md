# Reinstall Skills & MCPs on a New Setup

Exact snapshot of what this machine has (inventoried 2026-12-29):
OpenCode + Superpowers plugin, 16 skills in `~/.config/opencode/skills/`,
shadcn MCP (`crewbase/.agents/mcp_config.json`), and Google Stitch MCP
(referenced in `AGENTS.md`/`docs/DESIGN.md`, project `1154367852638652517`).

> Fresh installation only: every step below downloads from the internet.
> Nothing is copied from the old machine.

## Prerequisites

```bash
git --version          # any recent version
# Node LTS via nvm (this machine: v26.15.1 — LTS is fine)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
nvm install --lts && nvm use --lts
corepack enable pnpm   # pnpm only — never npm/yarn in Crewbase
gh auth login          # optional, for private repos / issues
```

## Step 1 — Install OpenCode

```bash
curl -fsSL https://opencode.ai/install | bash
opencode --version     # this machine: v2.6.7
```

Then authenticate your model provider (never commit keys):

```bash
opencode auth login    # or run `opencode` and use /connect
```

## Step 2 — Superpowers plugin

This provides `brainstorming`, `systematic-debugging`, `writing-plans`, etc.
Create/edit `~/.config/opencode/opencode.json` (XDG path; `~/.opencode/` on some setups):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["superpowers@git+https://github.com/obra/superpowers.git"]
}
```

Restart OpenCode; it clones the plugin into `~/.cache/opencode/npm/` on first run.

## Step 3 — Install skills (skills.sh CLI)

Skills are managed by the `skills` CLI (`npx skills`, v1.13.1 here).
Global install for OpenCode only: `-g -a opencode`. Verify anytime with `npx skills list -g`.

| Repo | Skills |
| --- | --- |
| `emilkowalski/skills` | `animation-performance`, `emil-design-eng`, `find-animation-opportunities`, `improve-animations`, `review-animations` |
| `coreyhaines31/marketingskills` | `copywriting`, `seo-audit` |
| `vercel-labs/skills` | `find-skills` |
| `anthropics/skills` | `frontend-design` |
| `pbakaus/impeccable` | `impeccable` |
| `DietrichGebert/ponytail` | `ponytail` |
| `shadcn-ui/ui` | `shadcn` |
| `vercel-labs/agent-skills` | `vercel-composition-patterns` (upstream `composition-patterns`), `vercel-react-best-practices` (upstream `react-best-practices`), `web-design-guidelines` |

```bash
npx skills add emilkowalski/skills -g -a opencode -y \
  -s animation-performance emil-design-eng find-animation-opportunities improve-animations review-animations
npx skills add coreyhaines31/marketingskills -g -a opencode -y -s copywriting seo-audit
npx skills add vercel-labs/skills -g -a opencode -y -s find-skills
npx skills add anthropics/skills -g -a opencode -y -s frontend-design
npx skills add pbakaus/impeccable -g -a opencode -y -s impeccable
npx skills add DietrichGebert/ponytail -g -a opencode -y -s ponytail
npx skills add shadcn-ui/ui -g -a opencode -y -s shadcn
npx skills add vercel-labs/agent-skills -g -a opencode -y \
  -s composition-patterns react-best-practices web-design-guidelines
```

**`unslop` is manual** — not in the lockfile. Author: Damir Sokolovsky
([heydamir](https://x.com/heydamir), CC-BY-4.0, keep the credit in `SKILL.md`).
Download it fresh from <https://heydamir.design/unslop> and unpack it into
`~/.config/opencode/skills/unslop/`.

Result: `~/.config/opencode/skills/<name>/SKILL.md` for all 16 skills,
plus a lockfile at `~/.agents/.skill-lock.json`.

## Step 4 — shadcn MCP

Crewbase already ships `.agents/mcp_config.json` (committed, nothing to install):

```json
{
  "mcpServers": {
    "shadcn": { "command": "pnpm", "args": ["dlx", "shadcn@latest", "mcp"] }
  }
}
```

For OpenCode specifically, add the equivalent under `mcp` in
`~/.config/opencode/opencode.json` (merge with Step 2):

```json
{
  "mcp": {
    "shadcn": {
      "type": "local",
      "command": ["pnpm", "dlx", "shadcn@latest", "mcp"],
      "enabled": true
    }
  }
}
```

No API key needed; it runs via `pnpm dlx` on demand.

## Step 5 — Google Stitch MCP

⚠️ **Not found in any config on this machine** (`~/.config/opencode/`,
`~/.gemini/`, `~/.claude.json`, `~/.codex/` all checked) — it was likely
enabled in a different harness (e.g. Antigravity/Gemini) or per-session.
To restore:

1. Enable the Stitch MCP in whichever harness you use it in, following
   Google's Stitch MCP setup for that tool (authenticate with your Google account).
2. Point it at the Crewbase project: <https://stitch.withgoogle.com/projects/1154367852638652517>
   (source of truth for screens/tokens — see `docs/DESIGN.md`; Stitch wins over `DESIGN.md`).
3. Confirm the harness lists a Stitch MCP server before starting UI work.

## Verify

```bash
npx skills list -g            # expect all 16 skills, Agents: OpenCode
ls ~/.config/opencode/skills/ # expect 16 folders
opencode                      # restart; skills + Superpowers should be listed,
                              # and the shadcn MCP should connect (no error banner)
```

In Crewbase, sanity-check the app itself (see `setup-guid.md`):
`pnpm install && docker compose up -d && pnpm prisma migrate dev && pnpm dev`,
then `pnpm build && pnpm lint`.

## Updates later

```bash
npx skills check -g && npx skills update -g   # skill updates
# Superpowers plugin: it is a git dependency — OpenCode refreshes it on restart
# after you bump the cached clone in ~/.cache/opencode/npm/
```

## Notes

- Secrets (`opencode auth`, `.env` in Crewbase) are **never** in these files — re-authenticate manually.
- This machine also has the same skills mirrored under `~/.gemini/config/skills/`
  (Antigravity). If you use that harness too, redo Step 3 with `-a '*'` instead of `-a opencode`.
- Pinned upstream commits/installed dates are recorded in `~/.agents/.skill-lock.json`, which the `skills` CLI writes automatically during Step 3.
