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

-- Why is a game not on the website? One row per game: LIVE, or the exact remaining blockers.
-- A game added with the Table Editor or a seed script is a draft, so it appears here as
-- "not published" until every gate below is satisfied and the row is published from cloud-admin.
select
  g.slug,
  g.title,
  g.series,
  case
    when exists (select 1 from public.public_games p where p.id = g.id) then 'LIVE on the website'
    else concat_ws(', ',
      case when not g.is_published then 'not published' end,
      case when g.is_archived then 'archived' end,
      case when not g.license_verified then 'license not verified' end,
      case when not g.requirements_verified then 'requirements not verified' end,
      case when g.verification_status <> 'verified' then 'verification_status = ' || g.verification_status end,
      case when not exists (
        select 1 from public.game_images i
        where i.game_id = g.id and i.image_kind = 'cover' and i.rights_verified
      ) then 'no rights-verified cover' end
    )
  end as public_state
from public.games g
order by (exists (select 1 from public.public_games p where p.id = g.id)) desc, g.series, g.release_year, g.slug;
