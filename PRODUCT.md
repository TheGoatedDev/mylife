# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

pnpm + Turborepo monorepo. TanStack Router SPA (Vite) with shadcn/ui and Tailwind, Hono API with `@hono/zod-openapi`, Postgres + Drizzle, Better Auth (single account). Installable PWA with web push. Self-hosted on Coolify.

## Users

One user: the owner. They plan their week in time blocks at a laptop or desktop, then check "what's next" on their phone (installed PWA) during the day, often while on a walking pad or at the work desk.

## Product Purpose

MyLife² is the owner's own system for organising and running their life. v1 is a blocking calendar driven by rules. The owner defines block types and rules (Workout is followed by Shower, Project work can stack with Walking pad), and a solver plans the week from goals. Success: the week gets planned by pressing "Plan week" and accepting a preview, rather than by hand-placing every block.

## Positioning

A personal rule engine, not a generic calendar. Blocks know how they relate: what follows what, what may overlap (passive exercise during focused work), what repeats inside what (walking pad intervals inside the work day). The solver works from those rules and the owner's busy time.

## Operating Context

- Weekly planning session on desktop: set goals and rules, press "Plan week", review ghost blocks and a "didn't fit" list, accept.
- Daytime glances on the phone: current and next block, push reminder 5 min before a block.
- Busy time comes from Proton Calendar via its busy-only share link, polled every 15 min. MyLife² publishes its blocks as an ICS feed that Proton subscribes to, with an 8-16h refresh lag, so MyLife² is the live view.
- Manual blocks are pinned; the solver moves only future, unpinned blocks.

## Capabilities and Constraints

- Block types: name, colour, default duration, notify on/off, notify lead time.
- Rule types: follows, precedes, gap, time window (hard or soft), quota (with priority order), overlap allow-list, container, repeat-inside.
- 15-minute grid, Mon-Sun weeks, awake hours per weekday, one timezone.
- Out of scope for v1: tasks, habits, notes, tracking/ticking blocks off, native app, two-way sync, multiple users.
- Future: channel-based overlap (mind/body/location) instead of the pair allow-list.

## Brand Commitments

Name: MyLife².
Theme: the owner prefers a dark theme (stated 2026-12-05).

## Evidence on Hand

None. No assets, logos, or copy exist yet.

## Product Principles

1. The rules do the planning; the owner reviews and adjusts.
2. Nothing moves without the owner seeing it first (preview before accept, pinned manual blocks).
3. Show what didn't fit rather than silently dropping it.
4. The phone view answers "what now, what next" in one glance.

## Accessibility & Inclusion

WCAG 2.2 AA baseline. No specific personal needs recorded.
