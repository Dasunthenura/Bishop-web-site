# Bishop Tech Service Center — services, bookings and Store integration

The service centre lives inside the existing website. It adds a public **Services &
Pricing** page, a **Services & Repairs** department in the existing Store, a persisted
booking-request flow, and staff management for both. Nothing in the physical product
catalog, games catalog, tracking, software or admin product flows was replaced.

## Where things live

| Piece | File |
| --- | --- |
| Price list (source of truth, human reviewable) | `scripts/fixtures/service-packages.json` |
| Regenerate the SQL seed from the fixture | `npm run catalog:services:sync` (`scripts/sync-service-seed.mjs`) |
| Database: tables, view, booking function, RLS | `supabase/migrations/20261224000100_service_center.sql` |
| Server mapping + validation (shared) | `functions/_lib/services.js` |
| Cloud API routes | `functions/_lib/website-api.js` |
| Local SQLite adapter | `server/services.mjs`, `server/api.mjs` |
| Public page | `src/pages/services.tsx` (route `/services`) |
| Service card / booking form | `src/components/services/` |
| Store integration | `src/pages/store.tsx` (`services` department) |
| Staff management UI | `src/components/admin/service-manager.tsx` |
| Client types, prices, WhatsApp copy | `src/lib/services.ts` |
| Tests | `scripts/services-catalog.test.mjs` |

## Service packages are a separate product type

`service_packages` is its own table. It has **no stock column**, is never written into
`public.products`, and cannot reduce physical inventory. In the Store the two types are
visually consistent (same card language) but behave differently:

- Physical products: stock/availability, WhatsApp order.
- Service packages: starting price or fixed fee, inclusions, warranty, **Book service** and
  WhatsApp enquiry. Nothing is shipped, so no stock or shipping fields are involved.

The site has no shopping cart (orders are WhatsApp conversations), so no cart behaviour was
changed or duplicated.

## Database

Applied after the existing migrations. It is additive — nothing is dropped or altered.

- `public.service_packages` — 27 approved packages: 5 PC, 5 laptop, 7 add-ons, 4 premium
  care, 3 Windows, 3 home-visit. Prices are `price_from_lkr` / `price_to_lkr` with
  `price_type` of `range`, `fixed` or `month`.
- `public.public_services` — public read-only projection of published, non-archived rows.
- `public.service_bookings` — requests with reference, service snapshot, quoted price,
  device type, customer contact, location, preferred date, problem, visit type, status and
  internal notes.
- `public.create_service_booking(jsonb)` — the only anonymous write path. It validates the
  input, resolves the published service, snapshots the quoted price, rate-limits five
  requests per phone number per day, generates a unique `SVC-XXXXXXXX` reference and stores
  the request as `pending`. It never confirms a job.
- RLS: staff (`public.is_site_admin()`) manage both tables; `anon` has no table privileges.
  The view is select-only for `anon`/`authenticated`.

Booking statuses: `pending` → `confirmed` → `in_progress` → `completed`, or `cancelled`.

## API

| Route | Auth | Purpose |
| --- | --- | --- |
| `GET /api/site` | public | Adds `services` and `servicesError` (a failed read is reported, never shown as an empty list) |
| `POST /api/bookings` | public | Creates a pending booking request; returns the database reference |
| `GET/POST /api/admin/services` | staff JWT | List / create packages |
| `PUT/DELETE /api/admin/services/:id` | staff JWT | Update / archive (archive = `is_archived`, `is_published=false`) |
| `GET /api/admin/bookings` | staff JWT | Booking requests (200 most recent) |
| `PATCH /api/admin/bookings/:id` | staff JWT | Change status or internal notes |

Cross-site POSTs and non-JSON bodies are rejected before any database work, the same way the
existing product/tracking endpoints behave.

The local SQLite adapter implements the same routes (`POST /api/bookings`,
`/api/admin/services`, `/api/admin/bookings`) so `npm run dev` without Supabase credentials is
fully functional.

## Booking workflow (customer)

1. Choose a package on `/services` (or in Store → Services & Repairs → Book service).
2. The form is pre-filled with the selected package.
3. Name, phone, location, device type, preferred date and problem description are validated
   in the browser, again in the API and a third time in Postgres/the SQLite store.
4. On success the page shows the **pending** reference, plus WhatsApp/call actions. The copy
   says explicitly that nothing is confirmed until the workshop replies.
5. Home-visit packages are stored with `visit_type = 'home'`; travel charges depend on
   distance and are stated in the UI.

## Staff workflow

Cloud admin (`/admin`, Supabase) → **Services & Bookings**:

- Packages: create, edit (price, inclusions, warranty, badge, icon, device types,
  featured/add-on flags, sort order), publish/hide, archive.
- Bookings: filter by status, see customer name/phone/location/preferred date/problem, call or
  WhatsApp the customer, change status, keep private internal notes.

Local admin (`/admin` when running against SQLite) → **Services & Repairs** uses the same
component through the `/api/admin/*` adapter.

## Editing prices

1. Edit `scripts/fixtures/service-packages.json`.
2. `npm run catalog:services:sync` rewrites the seed block in the migration.
3. Run the migration on the Supabase project (or edit the package in the admin UI for a
   single project-only change).
4. `npm test` fails if the fixture and the migration disagree.

Staff edits made in Supabase are preserved by `on conflict (slug) do nothing`.

## SEO

- `/services` sets its own title, meta description, Open Graph copy and `LocalBusiness` +
  `Offer` JSON-LD.
- `index.html` carries a static `LocalBusiness` JSON-LD block plus the default description,
  so crawlers that do not run JavaScript still see the local business, address, phone and
  opening hours.
- Targets laptop repair Sri Lanka, computer repair Sri Lanka, laptop service Padukka, desktop
  repair, Windows installation, gaming PC maintenance, laptop cleaning and home computer
  repair. Copy uses those phrases naturally in headings and leads.

## Verification performed

```
npm test          # 49 tests: 46 pass, 0 fail, 3 skipped (live Supabase credentials)
npm run build     # type-check + production bundle
```

- `scripts/ssr-check.tsx` renders every page (including `/services`) in Node and now covers
  the new page.
- `scripts/services-catalog.test.mjs` checks the fixture ↔ migration price list, Rs.
  formatting, booking and package validation, the SQLite store (booking, status changes,
  archive, stock isolation), the Postgres migration through PGlite (anon sees 27 packages,
  cannot read/write bookings, can only use the function) and the HTTP API with a fake
  Supabase (valid booking, invalid input, database rejection, cross-site rejection).
- Manually verified locally: `GET /api/site` returns 27 services; `POST /api/bookings`
  rejects bad input and stores a pending reference; admin list/update/archive work through a
  signed-in session; `GET /api/admin/*` returns 401 without a session.

## Known limits

- The Supabase migration must be applied to the production project before the live site shows
  the price list. Until then `/services` reports a connection problem rather than an empty
  list.
- Booking status is visible to staff only; customers follow up on WhatsApp with their
  reference. There is no public "track my booking" page.
- `og:url`/canonical URLs are not emitted because the production domain is not fixed in the
  repo.
- Images for services are icon-based; there is no per-service photo uploader.
