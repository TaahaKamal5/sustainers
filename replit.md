# Sustainers

Multi-mosque fundraising platform ("Sustain the spaces that sustain us"). Donors explore a 3D model of their masjid, see which rooms and utilities each mission sustains, and give through a demo checkout. The Islamic Association of Allen (`/iaa`) is the only configured organization.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server
- `pnpm --filter @workspace/sustainers run dev` — run the web app
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/scripts run seed` — idempotent IAA demo seed (org, campaigns, missions, scene, demo donations)
- Required env: `DATABASE_URL`, Clerk keys (managed), object storage vars (managed)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Web: React 19 + Vite, wouter, TanStack Query, React Three Fiber / drei / three, Clerk (`@clerk/react`)
- API: Express 5, Clerk (`@clerk/express`), App Storage (GCS presigned uploads)
- DB: PostgreSQL + Drizzle ORM
- API codegen: Orval (from `lib/api-spec/openapi.yaml`)

## Where things live

- API contract: `lib/api-spec/openapi.yaml`
- DB schema: `lib/db/src/schema/` (organizations + memberships + live_states, campaigns + missions, scene_*, donations)
- Server routes: `artifacts/api-server/src/routes/` (public, donations, live, admin, storage); totals logic in `src/lib/fundraising.ts`; auth/roles in `src/lib/auth.ts`
- Seed: `scripts/src/seed.ts`
- Web app: `artifacts/sustainers/src/`

## Architecture decisions

- Money is integer cents. Every raised total is computed from `donations` rows with `status = confirmed`; no table stores a raised number. Demo seed rows are flagged `is_seed`.
- Annualized monthly figures (×12) are display-only "pledges", never counted as raised.
- Operating missions and the capital campaign (Children's Playground) are reported separately and never summed.
- Org roles (owner/admin/editor/presenter) live in the app `memberships` table, enforced server-side. First signed-in user may claim an org with no members; others are invited by email and activated on sign-in when their Clerk email matches.
- Live display syncs by polling `GET /orgs/:slug/live`; presenter writes bump a `version` counter.
- Checkout is a demo provider: no card data is collected; `/donations/:id/confirm` takes `succeed`/`fail`.

## Product

- Public: landing, org home, 3D explorer (exterior/interior, roof removal, floors, rooms, hotspots, guided tour, fullscreen, 2D fallback), missions, donate flow with receipt, impact dashboard, live projector display.
- Admin (`/admin`): org settings + image uploads, campaigns, missions, room/hotspot editing, donation history with status changes and CSV export, members, presenter controls.

## Gotchas

- IAA budget figures may be planning estimates; use "Planning figures" in donor-facing disclosures and avoid sample/demo labels. Keep estimated annual costs distinct from raised totals. Rooms flagged provisional must stay labeled as unconfirmed.
- CSV export is a plain link (`/api/admin/orgs/:slug/donations/export.csv`), authenticated by the Clerk session cookie.
- Upload URLs require a signed-in owner/admin/editor and raster image types only; served objects are forced to safe types with nosniff + sandbox CSP (no SVG/HTML).
- Donation ids are private receipt tokens; public feeds expose only a one-way derived id.
- First-owner claim and owner role changes run in transactions that lock the organization row; there is always at least one owner. Concurrency check: `artifacts/api-server/tests/claim-race.ts`.
- The IAA scene layout follows the user-supplied two-floor diagrams. Plans have no scale, so dimensions remain illustrative; the upper main prayer hall open-to-below note is explicitly assumed, and angled clinic/classroom volumes remain provisional. The 3D room orientation matches the exterior sketch: the gym is west, the men's entrance faces the front/south, and the separate sisters' entrance faces the rear/north beside the minaret.
- Scene baseline upgrades use `organizations.scene_layout_revision`; the seed applies each geometry revision once, then preserves subsequent admin edits.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
