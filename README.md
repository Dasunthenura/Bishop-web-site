# Bishop Technologies website

A bilingual React and Vite site for repairs, custom software, the product catalog and customer tracking. Supabase is the production data source. Cloudflare Pages Functions power the same-origin catalog API; the existing Node/SQLite adapter remains for local-only development and legacy tests. Production data never falls back to SQLite.

## Local development

Use Node.js 24.12 or later.

```sh
npm ci
npm run dev
```

Vite runs the API on the same origin as the frontend. Open `http://localhost:5174/track` for the public board. See [START-HERE.md](START-HERE.md) for staff access and demo configuration.

## Production

```sh
npm ci
npm test
npm run build
```

Production is a Vite static site on Cloudflare Pages plus Supabase Auth, Database and Storage. Pages Functions in the repository-root `functions/` directory serve `/api/site` and staff product mutations; they use the signed-in user's JWT and rely on database RLS (no service-role key). Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as Pages build variables and `SUPABASE_URL` / `SUPABASE_ANON_KEY` as Functions runtime variables. The browser receives only the public anon/publishable key. `public/_routes.json` scopes Functions to `/api/*` while `public/_redirects` continues to serve SPA deep links. See [docs/CLOUDFLARE_PHASE1.md](docs/CLOUDFLARE_PHASE1.md) for setup, Preview safety, migration checks and verification status.

Import the existing migration, disable public signups, create the first Auth user in the Supabase dashboard, and set that user's `profiles.role` to `admin` before deployment. Production never falls back to SQLite. The legacy `vercel.json` remains for static hosting compatibility; Cloudflare Pages is the documented deployment target for the Functions-backed catalog API. Local `npm run dev` uses the same cloud API handler when Supabase variables are configured, otherwise it keeps the legacy SQLite adapter for offline development and tests; do not use SQLite as production data storage.

## Supabase setup and current integration boundary

The initial Supabase implementation is in `supabase/migrations/20261215000100_bishop_website.sql`. It defines normalized catalog and service tables, public-safe catalog views, admin RLS, storage buckets, restricted tracking lookup RPCs, category seeds, and 24 **unpublished** game review records. No stock quantity, price, requirement, artwork, or license availability is invented for those draft games. Apply the migration once after creating a project:

```sh
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

This applies every file in `supabase/migrations/` in order. Existing projects must also run `20261222000100_lock_public_views.sql`, which makes the public catalog views read-only.

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in local `.env` and the frontend hosting environment. The browser anon/publishable key is intended to be public; never use a service-role/secret key in `VITE_*`. Configure Supabase Auth with public signups disabled. Create the first user from Supabase Dashboard → Authentication → Users, then promote only that user's UUID using the SQL editor:

```sql
update public.profiles set role = 'admin' where id = 'AUTH_USER_UUID';
```

The auth trigger creates a customer profile for new Auth users. The migration's public views omit exact inventory and private customer/internal fields. Tracking RPCs return progress-only payloads and throttle repeated lookups. Marketing image buckets are public-read; the private attachment bucket is not. Enable Realtime for `products`, `product_images`, `games`, and `game_images` if live catalog refresh is desired.

When configured, `/api/site` reads the public Supabase views through the Pages Function (with a direct-view fallback only for static hosts), and `/admin` uses Supabase Auth and checks `profiles.role` before showing dashboard tools. Product list/create/edit/publish/archive use the same-origin API in Cloudflare mode; the other category/game/service/warranty/settings writes and image uploads continue to use the authenticated Supabase session and RLS. Repair/project/warranty lookups use secure RPCs and opaque high-entropy codes. Public tracking boards are not exposed as a list of customer records. No Bishop-technologies project is available through the connected Supabase tooling in this session, so no migration has been applied and no cloud data or images have been uploaded. Until the project is connected and the SQL is applied or confirmed present, end-to-end cloud behavior cannot be verified.

### Spreadsheet template and source data

Download a template with `npm run catalog:template` or from `public/templates/bishop-products-import-template.xlsx`. In Supabase mode, Admin → Import previews, validates, and writes products directly to Supabase; duplicate SKUs are updates with blank-cell preservation. Imports never publish, infer exact stock from coarse availability, approve prices, or download image references; review and approve those separately in Admin. Export is generated from admin cloud records. The normalized 76-SKU fixture exists at `scripts/fixtures/catalog-update-products.json`; original Excel workbooks are not in the checkout. Its 61 draft prices stay proposed until approved and the 15 unpriced products remain Contact for Price. After the migration is applied, `npm run supabase:import:products` can import the fixture using a privately supplied service-role key; this importer is idempotent, preserves existing rows, and leaves all products unpublished. It uploads only ten product images with owner-permission notes. The remaining 66 product photos still require accurate, rights-verified assets. No cloud import has been run because no Supabase project is connected.

## Tracking

- `/track` provides secure BT repair, SW software-project, and WR warranty code lookups in Supabase mode. Raw tracking codes are generated with cryptographic randomness; only their hashes are used for RPC lookup. Customer details and internal notes are excluded from RPC results.
- `/admin` requires Supabase Auth and an admin profile. The dashboard covers products, categories, PC games, repairs, software projects, warranties, settings, imports/exports and Storage uploads. Writes are protected by RLS and are read on the public site without a deployment.
- The local-only test/dev adapter continues to cover the original Node API and SQLite workflow. It is not used as production fallback.

`npm test` runs API/fixture/security-contract tests and skips live Supabase checks unless `SUPABASE_TEST_URL` and `SUPABASE_TEST_ANON_KEY` are provided. `npm run build` type-checks and bundles the Vercel static app.

## Service centre (repairs, servicing and bookings)

`/services` is the Bishop Tech Service Center page: PC and laptop service packages, Windows
installation packages, add-on prices, home visits, service policy and a booking form. The same
packages appear inside the existing Store as the **Services & Repairs** department. Service
packages are a separate product type with no stock, so they never affect physical inventory.

- Prices come from `scripts/fixtures/service-packages.json` and are seeded by
  `supabase/migrations/20261224000100_service_center.sql`. Run
  `npm run catalog:services:sync` after editing the fixture; `npm test` fails if they drift.
- Booking requests are stored in `public.service_bookings` through the
  `public.create_service_booking` function, which validates input, snapshots the quoted price,
  rate-limits the phone number and returns a unique `SVC-XXXXXXXX` reference. Requests start
  as **pending** and are confirmed by staff — the site never confirms a booking by itself.
- Staff manage packages and bookings under **Services & Bookings** in `/admin`.
- Full setup, API, workflow and verification notes: [docs/SERVICE_CENTER.md](docs/SERVICE_CENTER.md).

## Games in the Store catalog

PC Games now appears as a single **All Games** collection inside `/store`, visually consistent with the catalog. The Supabase migration inserts the 24 requested title proposals as unpublished rows with no unverified requirements, prices, or artwork. The legacy SQLite importer (`npm run catalog:games`) is still available for the 20-record preexisting fixture, and leaves them unpublished. Game-cover source references are in `scripts/fixtures/game-cover-attributions.csv`; every listed cover requires owner-rights review before use. Do not publish a game until license availability, cover rights, and edition-specific requirements have been verified.

### Review the catalog in VS Code without changing live data

In PowerShell at the repository root, first stop the current dev server with Ctrl+C. Run `npm run catalog:review` to prepare the separate, git-ignored `data/catalog-review-preview.sqlite`. This takes backups as needed, imports both fixtures idempotently, and enables visibility only in that isolated review copy. Then run:

```powershell
$env:BISHOP_DB_PATH = 'data/catalog-review-preview.sqlite'
$env:BISHOP_DEMO = '0'
$env:BISHOP_CATALOG_REVIEW_PREVIEW = '1'
npm run dev
```

Open `http://localhost:5174` and choose **Store**. The review database displays the existing draft catalog from the local SQLite API. This review mode is never for production; the SQLite file is local and not committed to Git.

## Catalog package import and review

The supplied 76-SKU package is stored in `scripts/fixtures/catalog-update-products.json`. With the website database selected through `BISHOP_DB_PATH` (or `.env`), run `npm run catalog:import`. The importer takes a SQLite `VACUUM INTO` backup before any existing database is changed, inserts by SKU, leaves an existing SKU row untouched on repeat runs, and removes only the old deterministic sample product IDs `s1`–`s16` from the previous hardcoded seed. Other existing products remain untouched. Stop the server before running the importer. It does not connect to or depend on the Bishop POS.

New package rows start unpublished. The 61 supplied LKR prices are estimates and are marked draft; 15 null prices are marked contact-for-price. Review each item from `/admin`, enter/confirm its price if needed, approve it, and publish it to make it visible publicly. Draft pricing and the package's internal price-basis/image-research fields are not returned by the public catalog API. For a non-production owner review only, `BISHOP_CATALOG_REVIEW_PREVIEW=1` lets published draft estimates appear with an explicit approval-pending label; never enable this flag in production. Ten exact-model, rights-authorized supplier/manufacturer matches are bundled locally for BT-039–BT-042 and BT-066–BT-071; source pages and match notes are in `scripts/fixtures/catalog-image-attributions.csv`. The other 66 records remain on category placeholders until exact model images are found and approved. The admin image upload accepts JPG/PNG/WebP up to 5 MB; use it to replace/add photos and alt text. The importer attaches newly supplied local image paths to existing SKU rows only when their image is blank. Uploaded photos are stored under `BISHOP_UPLOAD_DIR` (default `data/uploads`) and must be backed up with the database. For production, put both the database and upload directory on persistent storage.

The Store preserves the existing department/category filters, search, availability filter, price sorting, LKR/contact-for-price cards and WhatsApp actions. Supabase catalog data is refreshed through the existing 30-second client poll. In configured cloud mode admin writes are direct Supabase operations; in local-only development, the prior Node/SQLite adapter and import tools remain available. Never publish draft prices, unverified game requirements, or unapproved images.

## Design system

Colours are lifted straight from the Bishop Technologies emblem and defined as
Tailwind v4 tokens in `src/index.css`:

| Token | Value | Use |
| --- | --- | --- |
| `ink` | `#13221F` | headings, primary buttons, active nav |
| `ink-soft` | `#1E2926` | dark surfaces |
| `emerald-deep` | `#1B5E4B` | links, tech accents |
| `emerald-bright` | `#10B981` | circuit lines, live dots, progress |
| `mint` | `#E7F6EF` | success chips, WhatsApp secondary buttons |
| `paper` / `mist` | `#FFFFFF` / `#F4F6F6` | surfaces |

Motifs: a low-opacity circuit-trace texture (`.circuit`, `.circuit-light`)
drawn from the logo, and an isometric-laptop mark in `public/brand/`.

Motion is intentional and short: a 440 ms page transition, 700 ms scroll
reveals, 300 ms control transitions, all with `cubic-bezier(.22,1,.36,1)`.
`prefers-reduced-motion` disables everything.

## Homepage order

1. Hero headline + the **service picker** — "What do you need today?" with four tiles (PC repair, buy hardware, website, POS/software). Selecting a tile swaps the contextual primary CTA; the `services[]` array in `pages/home.tsx` is the single source of truth for tiles, icons and destinations.
2. Four-service overview strip linking to each destination page.
3. Live workshop pulse and queue preview.
4. Featured store picks, why-Bishop, process, WhatsApp banner.
