-- Read-only catalog diagnostics. Run in Supabase SQL Editor after applying migrations and seed-games.sql.
-- This file performs SELECTs only: it does not mutate data, policies, or schema.

-- Inventory totals, expected to show 19 rows (10 COD, 8 NFS, 1 Far Cry; 15 classic, 4 modern).
select
  count(*) as total_games,
  count(*) filter (where series = 'Call of Duty') as call_of_duty,
  count(*) filter (where series = 'Need for Speed') as need_for_speed,
  count(*) filter (where series = 'Far Cry') as far_cry,
  count(*) filter (where price_tier = 'classic' and selling_price_lkr = 100) as classic_rs100,
  count(*) filter (where price_tier = 'modern' and selling_price_lkr = 250) as modern_rs250,
  count(*) filter (where is_published) as marked_published,
  count(*) filter (where not is_archived) as not_archived
from public.games;

-- Per-game verification checklist. A public_games row requires every gate below.
select
  g.slug, g.title, g.series, g.selling_price_lkr, g.price_tier,
  g.is_published, g.is_archived, g.verification_status,
  g.license_verified, g.requirements_verified,
  exists (
    select 1 from public.game_images i
    where i.game_id = g.id and i.image_kind = 'cover' and i.rights_verified
  ) as rights_verified_cover,
  exists (select 1 from public.public_games p where p.id = g.id) as in_public_games
from public.games g
order by g.series, g.release_year, g.slug;

-- Image counts: uploaded metadata does not imply rights clearance.
select
  g.slug,
  count(i.id) filter (where i.image_kind = 'cover') as covers,
  count(i.id) filter (where i.image_kind = 'screenshot') as screenshots,
  count(i.id) filter (where i.image_kind = 'cover' and i.rights_verified) as rights_verified_covers
from public.games g
left join public.game_images i on i.game_id = g.id
group by g.id, g.slug
order by g.slug;

-- The reviewed/live catalog should return only games passing every publication gate.
select count(*) as public_catalog_games from public.public_games;
