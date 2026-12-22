# Phase 1: Cloudflare Pages Functions + Supabase Postgres catalog

This phase moves the **Store catalog** and the **staff product-management flow** onto
Cloudflare Pages Functions, targeting the Supabase project **Bishop-technologies**.
The legacy Node/SQLite server (`server/`) and its SQLite data remain in place for later
phases (tickets, uploads, POS sales) and for offline local development.

No SQL has been applied to the live Supabase project by this change, and nothing has been
deployed. The migration and all environment values below are for you to apply after review.

## What runs where

| Flow | Path | Data source |
| --- | --- | --- |
| Public Store + Home + portfolio + pulse | `GET /api/site` (Pages Function) | Supabase Postgres public views (`public_catalog`, `public_product_images`, `public_games`, `public_game_images`, `public_portfolio`, `public_service_stats()`) using the anon key |
| Staff product list | `GET /api/admin/products` (Pages Function) | `products` via the signed-in user's Supabase JWT (RLS `is_site_admin()`) |
| Staff create draft product | `POST /api/admin/products` | same; always forces `is_published=false`, `is_archived=false` |
| Staff edit / publish / stock / price | `PUT /api/admin/products/:id` | same; only provided fields are patched |
| Staff archive product | `DELETE /api/admin/products/:id` | sets `is_archived=true`, `is_published=false` |
| Store read isolation from tracking | `/api/site` tolerates tracking upstream failure | `/api/site` still returns the catalog when `BISHOP_TRACKING_UPSTREAM_URL` is unset or unreachable |
| Tracking (preserved) | `GET /api/tracking?ref=…`, `POST /api/tracking/access` | Proxied to the Node upstream if `BISHOP_TRACKING_UPSTREAM_URL` is set; otherwise `BT-`/`SW-` lookups use the Supabase RPCs (`track_repair`, `track_software_project`) with Cloudflare's `cf-connecting-ip` forwarded for per-visitor rate limiting |
| Staff session compatibility | `GET /api/session` | Returns `{ email }` for admins only; customer/none returns `{ email: null }` |

The Store UI (`src/lib/store.tsx`) now calls the same-origin `/api/site` first. The direct
browser read of the public Supabase views is kept only as a fallback for static-only hosts
where `/api` is not present.

The Cloud Admin Products tab (`src/pages/cloud-admin.tsx`) uses `/api/admin/products` with
the staff Supabase access token; the direct authenticated Supabase query remains as the
static-host fallback. Authentication, sign-in, categories, games, repairs, software,
warranties and settings continue to use the existing Supabase flows unchanged.

## Files added / changed

- `functions/api/[[path]].js` — Pages Function catch-all mounted at `/api/*`.
- `functions/_lib/website-api.js` — shared API handler (catalog reads, staff product CRUD,
  tracking proxy/fallback, origin + authorization checks, audit logging).
- `functions/_lib/catalog.js` — public-view → existing `Product`/game/project/pulse mapping
  and staff product input validation.
- `functions/_lib/supabase-rest.js` — dependency-free Supabase REST/Auth client (Web APIs).
- `public/_routes.json` — limits Functions to `/api/*` so SPA deep links (`/store`, `/track`,
  `/admin`, …) keep using `public/_redirects` and never 404.
- `server/cloud-api.mjs` — Node adapter so `vite dev` / `vite preview` exercise the exact
  same `/api` handler when Supabase env vars are present.
- `vite.config.ts` — selects the cloud handler when Supabase is configured, else the existing
  SQLite adapter; loads `BISHOP_*`, `VITE_*`, `SUPABASE_*` env prefixes.
- `src/lib/api.ts`, `src/lib/store.tsx`, `src/lib/supabase.ts`, `src/pages/cloud-admin.tsx`
  — browser client wiring described above.
- `scripts/cloud-catalog-api.test.mjs` — automated coverage with a local fake Supabase server.
- `.env.example`, `.gitignore` — documented env vars; ignores `.dev.vars` / `.wrangler`.
- `docs/CLOUDFLARE_PHASE1.md` (this file).

## Database migration path

The existing migration `supabase/migrations/20261215000100_bishop_website.sql` already
provides everything Phase 1 needs: `products` (with `sku` unique, `is_published` default
`false`, `stock_quantity`, `availability`, `price_approved`, `selling_price_lkr`,
`proposed_price_lkr`), the public views, RLS (`is_site_admin()`), storage buckets and the
tracking RPCs. **No new migration is required for Phase 1.** Do not edit the existing
migration; add a forward migration later if the schema needs to change.

Check which migrations are applied to **Bishop-technologies** (get the project ref from
Supabase Dashboard → Project Settings → General):

```sh
npm ci
npx supabase login
npx supabase link --project-ref BISHOP_PROJECT_REF
npx supabase migration list          # local vs remote applied history
```

Apply only if you decide to (this writes to the live database — not done by this change):

```sh
npx supabase db push
```

Or paste each file in `supabase/migrations/` into the Supabase SQL editor, in name order.
The first one is idempotent (`create ... if not exists`, `on conflict do nothing/update`).
Existing projects need `20261222000100_lock_public_views.sql` too: it makes the public
catalog views read-only.

To confirm schema presence without changing data (SQL editor):

```sql
select table_name from information_schema.tables
 where table_schema = 'public' and table_name in ('products','categories','profiles');
select column_name, column_default from information_schema.columns
 where table_schema='public' and table_name='products' and column_name='is_published';
select slug from public.categories where slug in ('computer-accessories','mobile-accessories');
```

After the migration, create the first admin user (Dashboard → Authentication → Users),
disable public signups, then:

```sql
update public.profiles set role = 'admin' where id = 'AUTH_USER_UUID';
```

Optionally import the 76-SKU catalog (all rows stay unpublished; only the 10 rights-approved
images upload): set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` privately in a one-shot
shell (never in `VITE_*`, never committed) and run `npm run supabase:import:products`.

## Environment variables

### Cloudflare Pages → Settings → Environment variables

Set these for both **Production** and **Preview** environments (or per environment if you
want them to differ). `SUPABASE_URL` and `SUPABASE_ANON_KEY` are the server-side names read
by the Pages Function; the function also accepts `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`
as fallbacks.

| Name | Where | Secret? | Purpose |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Pages build env (baked into the static bundle) | No (public) | Supabase project URL `https://<ref>.supabase.co` for auth/storage/realtime in the browser |
| `VITE_SUPABASE_ANON_KEY` | Pages build env (baked into static bundle) | No (public, RLS-protected) | Supabase anon/publishable key for browser auth + Storage |
| `SUPABASE_URL` | Pages Function runtime env | No | Same project URL for the `/api` Function |
| `SUPABASE_ANON_KEY` | Pages Function runtime env | Treat as secret-ish (still public by design) | Anon key used for public view reads and to verify staff JWTs |
| `BISHOP_TRACKING_UPSTREAM_URL` | Pages Function runtime env | No | Optional legacy Node tracking base URL (`https://tracking.example.com`). Unset → Supabase RPC tracking fallback. Unreachable → Store still works, tracking returns 503. |

A `SUPABASE_SERVICE_ROLE_KEY` is **not required** for Phase 1 website/API flows and must
never be placed in `VITE_*` or any browser variable. Keep it only for the one-shot import
script in a private shell.

### Local development (`vite dev` / `vite preview`)

- **Cloud mode:** put `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (browser + Vite handler)
  and optionally `SUPABASE_URL`, `SUPABASE_ANON_KEY` in `.env`. Vite mounts the same
  `/api` handler as the Pages Function.
- **Wrangler mode (closest to Production):** create `.dev.vars` (git-ignored) with
  `SUPABASE_URL=...` and `SUPABASE_ANON_KEY=...`, then `npx wrangler pages dev dist`.
- **Local SQLite mode:** leave Supabase unset; Vite keeps using the legacy node/SQLite API.

Example `.env` (values are placeholders):

```sh
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
# BISHOP_TRACKING_UPSTREAM_URL=https://tracking.example.com
```

## Deploying to Cloudflare Pages (for review — not done here)

Cloudflare Pages project settings:

- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Root directory:** repository root (so Cloudflare detects `functions/`)
- **Environment variables:** as in the table above (Production and Preview)
- **Compatibility:** no `nodejs_compat` flag is required; the Pages Function uses Web-standard APIs only

With `public/_routes.json` copied to `dist/_routes.json`, only `/api/*` invokes Functions;
all other paths stay static/SPA, so deep links keep working and static requests are not
billed as Functions invocations.

## Preview verification with one identifiable test SKU

Preview deployments share the **same Supabase project** as Production, so any Preview
write affects the Production database. Perform the write steps only when you intend to test
against the live project. Use this test SKU:

- **SKU:** `BT-PREVIEW-TEST-001`
- **Name:** `Preview test product — safe to delete`

Steps:

1. Deploy this branch to a Cloudflare Pages **Preview** (or run locally against the same
   project via `.dev.vars` / `npx wrangler pages dev dist`). Open the Preview URL → `/admin`.
2. Sign in as an admin Supabase user. On the **Products** tab click **Add product**, fill:
   SKU = `BT-PREVIEW-TEST-001`, Name = `Preview test product — safe to delete`, optionally a
   category and selling price, leave **Publish** unchecked, click **Save product**.
   → It should save as unpublished (`is_published=false`).
3. Open the Preview `/store` (and `/`). Search for the test product or "Preview test"; it
   must **not** appear.
4. Back in `/admin` → Products, edit the product, tick **Publish**, save. Confirm it now
   appears in Preview `/store` with its price/availability.
5. Edit it again, change **Private exact stock quantity** (e.g. 0 then >0) and save; confirm
   the Store availability badge updates.
6. Unauthorized checks: without signing in (or with a non-admin account), a direct request
   to `POST/PUT/DELETE /api/admin/products…` returns 401/403 and does not change data.
7. Optional: verify Store independence from tracking by unsetting/temporarily breaking
   `BISHOP_TRACKING_UPSTREAM_URL`; `/store` still loads the catalog.

### Remove only the test record

Preferred — UI: `/admin` → Products → locate `BT-PREVIEW-TEST-001` → **Archive** (sets
`is_archived=true`, `is_published=false`; the row is hidden from the Store).

Hard delete (removes only this SKU) via Supabase SQL editor:

```sql
delete from public.products where sku = 'BT-PREVIEW-TEST-001';
```

Or via the API with an admin token (archives only):

```sh
curl -X DELETE "https://<preview-or-prod-host>/api/admin/products/<PRODUCT_ID>" \
  -H "Authorization: Bearer <ADMIN_SUPABASE_ACCESS_TOKEN>"
```

Verify removal:

```sql
select id, sku, is_published, is_archived from public.products
 where sku = 'BT-PREVIEW-TEST-001';
```

## Tests and local verification run in this change

- `npm test` — all existing tests plus `scripts/cloud-catalog-api.test.mjs` (local fake
  Supabase server; no live project touched).
- `npm run build` — `tsc -b && vite build` succeeds; `dist/_routes.json` present.
- `npx wrangler@4 pages functions build` — Functions bundle compiles.
- `npx wrangler@4 pages dev dist` with a local mock Supabase — verified `GET /api/site`
  returns mapped Postgres products, `POST /api/admin/products` without auth returns 401,
  cross-site POST returns 403, unknown `/api` returns 404, and `/store` deep link returns
  200 SPA HTML.
- SSR smoke (`scripts/ssr-check.tsx` via esbuild) — Home, Track, Store, Repair, Software,
  Contact, Admin, Privacy, Terms all render OK.

## Needs live verification (not covered in the sandbox)

- Applying the migration / confirming it is already applied to **Bishop-technologies**.
- A real admin Supabase sign-in from `/admin` and RLS enforcement on the live project.
- Real product create → publish → Store appearance against the live project.
- Storage-backed product images in the Store (mapping/URLs validated against the view
  schema, not a live bucket).
- Cloudflare Pages deployment, Preview/Production env vars, and the `_routes.json`
  behavior in the Cloudflare runtime beyond local `wrangler pages dev`.
- Tracking proxy to a real Node upstream host (unit-tested with a local stub only).
