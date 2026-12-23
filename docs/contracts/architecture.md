---
type: contract
description: Read when changing the app shell, editing, authentication or data ownership.
version: 1.0.0
status: current
---

# Satisfactory Planner architecture

### Game data (`src/data/`)
Static Satisfactory game data (items, recipes, buildings, buildables, schematics, resources, resource nodes, generators, miners) lives as generated JSON under `src/data/generated/*.json`, produced by `pnpm run generate-data` and validated against `gameDataSchema` at generation time — **not** re-validated at runtime, so `src/data/index.ts` casts the JSON imports directly. Regenerate after touching `scripts/lib` or the vendored source data (`pnpm run vendor-nodes`, `pnpm run vendor-icons`). `src/data/index.ts` builds lookup maps (by slug) and cross-reference indexes (recipes producing/using an item) once at module load, and exposes a flat `searchEntities()` corpus across all entity types.

### Data browsing (`src/features/data/`, `src/routes/data/`)
Generic list/detail browsing for each entity type is driven by an `EntityListConfig<T>` (`src/features/data/list-config.ts`): each entity type (`configs/items.tsx`, `configs/recipes.tsx`, etc.) declares its detail route, search text, filters, and card renderer, and `EntityListPage` renders generically against that config. Routing requires **both** halves per entity: `data/<entity>.index.tsx` (list) and `data/<entity>.$slug.tsx` (detail) — a detail page silently won't render if the `.index` route is missing.

### Calculator / solver (`src/features/calculator/`)
Production-planning calculator built on a linear-programming solver (`solver/` — `highs.ts` wraps the `highs` WASM solver, `model.ts`/`solve.ts`/`derive.ts` build and interpret the LP model). The WASM loader needs the `highs/runtime?url` import form. Solver unit tests that touch the WASM module need `// @vitest-environment node` (jsdom breaks the WASM loader). `graph.ts` builds the production graph for visualization (rendered via `@xyflow/react` in `ProductionGraph.tsx`).

### Factories & multiplayer state (`src/features/factories/`, `convex/`)
Factories, games, and transports are persisted in Convex (`convex/schema.ts`, `convex/games.ts`, `convex/transports.ts`, `convex/factories.ts`) and scoped per-game under routes like `g.$gameId.factories.$factoryId.tsx`. `SignInPrompt.tsx` gates factory features behind auth.

### Auth
The app owns its Clerk and Convex integration — see `src/routes/sign-in.tsx`, `sign-up.tsx`, `forgot-password.tsx`, `src/integrations/clerk/`, and `src/features/account/AccountPanel.tsx`. `convex/auth.config.ts` reads `CLERK_JWT_ISSUER_DOMAIN` from the Convex deployment env (set via `convex env set`, not committed anywhere).

### Env validation (`src/env.ts`)
`@t3-oss/env-core` schema; client vars must be `VITE_`-prefixed (`VITE_CONVEX_URL`, `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_MAP_TILE_URL`). Only `SERVER_URL` is server-side so far.

### Cloudflare Worker entry (`src/server-entry.ts`)
Custom Worker `fetch` handler, **not** the default `@tanstack/react-start/server-entry` — it proxies `/sc-tiles/*` map tile requests to `satisfactory-calculator.com` with a spoofed `Referer` (that site blocks hotlinking/cross-origin image loads otherwise) before delegating everything else to the TanStack SSR handler. `wrangler.jsonc`'s `main` points at this file deliberately; don't "fix" it back to the framework default.
