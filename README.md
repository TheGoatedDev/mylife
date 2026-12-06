<div align="center">
  <img src="apps/web/public/icon.svg" alt="MyLife logo" width="120" height="120">

  <h1>MyLife²</h1>

  <p><strong>Plan your week in rule-based time blocks.</strong></p>

  <p>
    <a href="https://github.com/TheGoatedDev/mylife/actions/workflows/ci.yml"><img src="https://github.com/TheGoatedDev/mylife/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
    <a href="https://github.com/TheGoatedDev/mylife/releases"><img src="https://img.shields.io/github/v/release/TheGoatedDev/mylife" alt="Release"></a>
    <img src="https://img.shields.io/badge/node-%3E%3D24-339933?logo=node.js&logoColor=white" alt="Node 24+">
    <img src="https://img.shields.io/badge/pnpm-workspace-F69220?logo=pnpm&logoColor=white" alt="pnpm workspace">
  </p>

  <p>
    <a href="PRODUCT.md">Product</a> ·
    <a href="DESIGN.md">Design</a> ·
    <a href="CHANGELOG.md">Changelog</a>
  </p>
</div>

---

A personal system for running one person's life. v1 is a blocking calendar driven by rules: define block types and how they relate (Workout is followed by Shower, Project work can overlap Walking pad), press "Plan week", review the preview and accept it. Single owner, installable PWA with push reminders.

## Stack

pnpm and Turborepo workspace.

| Package | What |
|---------|------|
| `apps/web` | TanStack Router SPA (Vite, shadcn/ui, Tailwind), installable PWA (`pnpm --filter @mylife/web test:e2e` runs Playwright + axe) |
| `apps/api` | Hono API with business logic in `src/modules`: Better Auth at `/api/auth`, data at `/v1`, ICS feeds at `/ics`, remote MCP server at `/mcp` |
| `packages/scheduler` | The solver that plans the week from block types, rules and busy time |
| `packages/contracts` | Zod schemas shared by API, web and solver |
| `packages/db` | Drizzle schema and migrations |
| `packages/auth` | Better Auth: one owner, sign-up off, OAuth provider for MCP clients |
| `packages/api-client` | Kubb-generated client and TanStack Query hooks from the OpenAPI spec |
| `packages/email` | React Email templates (the redeem email) |
| `packages/telemetry` | OpenTelemetry wide events |

## Run it

Needs Node 24, pnpm and Docker.

```sh
pnpm install
cp .env.example .env            # set BETTER_AUTH_SECRET (32+ chars)
docker compose up -d            # Postgres on localhost:5433
pnpm db:migrate
OWNER_EMAIL=you@example.com OWNER_PASSWORD=... pnpm --filter @mylife/api create-owner
pnpm dev                        # the app on http://localhost:5173 (API proxied to :3000)
```

To start from the owner's real block types and rules: `OWNER_EMAIL=you@example.com pnpm --filter @mylife/api seed-week`. It skips what exists, so it is safe to run again.

## Commands

| Command | What |
|---------|------|
| `pnpm lint` / `pnpm format` | Biome check / fix |
| `pnpm typecheck` / `pnpm test` / `pnpm build` | All packages |
| `pnpm test:e2e` | Playwright + axe against the web app |
| `pnpm db:generate` / `pnpm db:migrate` | New migration after a schema change / apply it |
| `pnpm generate` | Export the OpenAPI spec and regenerate `@mylife/api-client` |
| `pnpm generate:check` | Fail if the generated client is out of date |

## Optional features

Each is off until its variables are set in `.env`.

| Feature | Variables |
|---------|-----------|
| Push reminders | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (make a pair with `npx web-push generate-vapid-keys`) |
| Redeem email | `RESEND_API_KEY`, `EMAIL_FROM` (its domain must be verified in Resend) |
| Trace export | `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_SERVICE_NAME` |

Busy time comes from a calendar's busy-only ICS link, polled every 15 minutes. MyLife² publishes its blocks as an ICS feed for other calendars to subscribe to. Calendar links must be `https://` unless `ICS_ALLOW_HTTP=true` (dev and E2E only).

## Deploy

One image (`Dockerfile`): the API serves `/v1` and the built web app on port 3000, and runs migrations on start. Health check at `/health`.

Release Please opens release PRs from Conventional Commits. A published release builds the image to `ghcr.io`, then deploys it to Coolify (`.github/workflows/deploy-prod.yml`). Run that workflow by hand with an older tag to roll back.
