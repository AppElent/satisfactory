---
name: verify
description: Verify that a code change actually does what it's supposed to by exercising it end-to-end and observing behavior. Use before committing nontrivial changes to this app.
---

# Verify (satisfactory)

Local-first: drive the change through the Claude Preview browser tools against the dev server (`pnpm run dev:watch`, port 3000, see `.claude/launch.json`). On web (no browser preview available), fall back to the static suite: `pnpm run typecheck`, `pnpm run check`, `pnpm test`.

## Auth

Use the regular sign-in form with a Clerk development account. Never put test credentials in client variables.

## Route → module map

TODO — fill in as routes are touched. Suggested shape:

| Route | Module(s) |
| --- | --- |
| `/` | `src/routes/index.tsx` |
| `/data/items` | `src/routes/data/items.index.tsx`, `src/features/data/configs/items.tsx` |
| `/data/items/$slug` | `src/routes/data/items.$slug.tsx` |
| `/calculator` | `src/features/calculator/**` |
| `/g/$gameId/factories/$factoryId` | `src/routes/g.$gameId.factories.$factoryId.tsx`, `src/features/factories/**` |
