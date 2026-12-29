# Bishop PC Games catalog setup

The PC games catalog reuses the existing `public.games`, `public.game_images`, `public.public_games`, Supabase auth, storage buckets, and cloud-admin. This setup does not create another application or weaken RLS.

## Before you begin

- Take the normal Supabase backup for your project.
- Confirm the existing games migration is applied. The catalog extension is `supabase/migrations/20261219000100_pc_games_catalog.sql`; it adds catalog metadata and recreates the filtered `public_games` view. It does not drop tables, truncate rows, or change RLS.
- Do not set a service-role key in any `VITE_*` variable or browser environment. The import scripts need to run only in a trusted local/server shell.

## Seed the exact fixture

1. Review `supabase/seed-games.sql`; it contains the approved 19 rows only (10 Call of Duty, 8 Need for Speed, Far Cry 6), with 15 × Rs.100 and 4 × Rs.250. NFS Unbound is a draft. All rows start unpublished, unverified, and with empty requirements. Its `ON CONFLICT (slug) DO NOTHING` behavior preserves existing/admin-edited rows on rerun.
2. Apply `supabase/seed-games.sql` once in the Supabase SQL Editor. This SQL is idempotent and insert-only for slug conflicts. Do not run an old SQLite catalog migration or replace the approved fixture with the unrelated catalog seed.
3. Alternatively, use the REST seeder in a trusted environment: set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, then run `node scripts/import-games.mjs`. The service-role key must remain server-side. Run `node scripts/import-games.mjs --dry-run` first to validate local fixture totals without contacting Supabase. The existing isolated SQLite review harness still uses its legacy fixture only when `BISHOP_DB_PATH` is explicitly set; `scripts/import-games-legacy-review.mjs` is not the approved Supabase inventory and must never be used for production seeding.
4. Run the read-only checks in `supabase/check-games.sql`. Expect 19 total rows, the series and price totals above, zero published rows, and zero rights-verified covers until human review. The last query prints one row per game with either `LIVE on the website` or the exact list of blockers, so a game that "does not show up" can be diagnosed without guessing.

## Upload curated local images (optional)

The curated 95 WebP images live under `public/games/<slug>/`; the machine-readable map is `scripts/fixtures/game-image-manifest.json`, with source attribution in `scripts/fixtures/game-image-attributions.csv`.

1. Run `node scripts/import-game-images.mjs --dry-run` to validate all local image files without network writes. A slug argument can limit the dry run, for example `node scripts/import-game-images.mjs call-of-duty-2003 --dry-run`.
2. For upload, set the server-only `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` and run `node scripts/import-game-images.mjs`. Optional slug arguments limit the upload.
3. The script uploads to the existing `game-covers` and `game-screenshots` buckets and adds missing `game_images` metadata rows. It is repeatable; existing metadata paths are not duplicated. Every imported row has `rights_verified=false`. Uploading an image is not proof of usage rights and does not make it publicly eligible.
4. In cloud-admin → Games → Review, independently verify the cover rights and game-specific license, price/availability, and system requirements. Only publish after each factual/rights check is complete. NFS Unbound must remain unpublished until explicitly confirmed.

## Admin and publication behavior

- Open the existing authenticated Cloud Admin, then Games Management. The server admin API uses the existing admin authentication and audit path; no service-role secret is sent to the browser.
- Drafts may be saved without requirements or rights confirmation. The review checklist reports blockers instead of implying that those checks passed.
- Publish is blocked server-side unless `verification_status='verified'`, license and requirements are verified, and a cover row exists with `rights_verified=true`. `cover_url` alone does not satisfy the public view.
- `public.public_games` deliberately includes only published, non-archived games that pass all license, requirements, verification, and cover-rights gates. A zero-row public catalog before approval is expected; it is not evidence of a connection error.
- If the app reports a database/catalog connection problem, fix the Supabase/API connection. The UI must not treat the failure as a successful empty catalog.

## Local development and verification

- Normal UI: `npm run dev`.
- Explicit fixture preview: `VITE_GAMES_PREVIEW=true npm run dev`. It is development-only, labeled as preview, and is not a production data source.
- Verify: `npm run typecheck`, `npm run build`, `npm test`.
- Client Supabase configuration uses the existing public URL/anon key. Never put `SUPABASE_SERVICE_ROLE_KEY` in `.env` variables prefixed by `VITE_`.

## Current seed and image counts

- Seed fixture: 19 records, all unpublished; 10 COD / 8 NFS / 1 Far Cry 6.
- Prices: 15 classic at Rs.100; 4 modern at Rs.250.
- Curated local imagery: 19 covers + 57 screenshots + 19 cover thumbnails = 95 WebP assets. The uploader sends the 19 covers and 57 screenshots (76 objects); local assets are not automatically rights-cleared.
- Production row, upload, and rights-verification counts must be read from the target Supabase project using `supabase/check-games.sql`; they cannot be inferred from local files.
