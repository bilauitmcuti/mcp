# Bila UiTM Cuti MCP server

Read-only remote MCP server at `mcp.bilauitmcuti.com/mcp`. It's a plain Cloudflare Worker in TypeScript, with no Next.js or React. Sign-in uses Better Auth with Google, and accounts and tokens are stored in D1. Package manager is npm.

Tools call the public API at `api.bilauitmcuti.com`. Calendar data lives in the `bilauitmcuti-api` repo, not here. Tool behaviour, OAuth and client setup are documented in [`README.md`](README.md).

## Commands

| Command | Purpose |
|---------|---------|
| `npm run dev` | `wrangler dev`. Copy `.dev.vars.example` to `.dev.vars` first |
| `npm run typecheck` | TypeScript |
| `npm test` | Vitest |
| `npm run deploy` | Deploys to production |

CI runs typecheck, tests and `npm audit --omit=dev`.

## Keep in sync

- **Instructions:** `MCP_INSTRUCTIONS` in `src/server-info.ts` must match the body of `plugin/bila-uitm-cuti/skills/bila-uitm-cuti/SKILL.md`. A test checks this.
- **Version:** `src/version.ts`, `package.json`, `package-lock.json` and `README.md`.
- **Tools:** a changed name, description or schema breaks the snapshot in `test/`. Update it only when the change is intended, and update the README too.

## Rules

- Tools stay read-only.
- `[previews.*]` in `wrangler.toml` has its own D1 database and rate-limit namespaces. Never point it at the production ones.
- The server identifies clients by Client ID Metadata Document and doesn't offer Dynamic Client Registration. That's deliberate.
- Logs hold only the method, status, timing, tool name and a shortened client address. Don't log tokens, emails or full IP addresses. The README tells users what is logged, so update it if that changes.
- `/mcp/health` stays public and has no rate limit, because uptime monitors use it.
- Database changes go in a new file in `migrations/`. Don't edit one that has already run.
