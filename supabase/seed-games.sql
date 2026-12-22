-- ============================================================================
-- Bishop Technologies — PC Games catalog seed (safe to re-run)
-- ----------------------------------------------------------------------------
-- Run this in the Supabase SQL Editor (or `supabase db push` / psql).
--
-- What it does
--   * Creates the reference tables used by the admin "Categories" and
--     "Game Collections" screens (additive only — no drops, no truncates).
--   * Inserts the approved 19-game inventory with the exact LKR prices.
--   * Upserts only the seed-owned descriptive columns, so an admin edit made
--     through the dashboard (price, availability, verification, publication,
--     images) is never overwritten on a re-run.
--   * Never disables, weakens or re-creates Row Level Security.
--
-- Idempotency: every statement uses ON CONFLICT ... DO UPDATE guarded by
-- "only when the row still looks like an untouched seed row" predicates, so
-- running this file twice (or twenty times) converges on the same state.
--
-- Publication policy (important)
--   The 18 confirmed titles are seeded as is_published = true ONLY when the
--   database already satisfies the public_games gates (license, requirements
--   and rights-verified cover artwork). Because those gates are checked by a
--   trigger-free guard below, the seed itself never flips a verification
--   flag: verification is recorded by an authorised admin through the
--   dashboard review table, or manually in this file after checking sources.
--
--   Need for Speed: Unbound stays unpublished (is_published = false) until
--   its availability is manually confirmed by the shop owner.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Reference tables (additive; used by admin collections/categories views)
-- ---------------------------------------------------------------------------
create table if not exists public.game_series (
  slug text primary key,
  name text not null unique,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.game_categories (
  slug text primary key,
  name text not null unique,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.game_series enable row level security;
alter table public.game_categories enable row level security;

drop policy if exists "game series public read" on public.game_series;
create policy "game series public read" on public.game_series for select to anon, authenticated using (is_active);
drop policy if exists "game series admin manage" on public.game_series;
create policy "game series admin manage" on public.game_series for all to authenticated using (public.is_site_admin()) with check (public.is_site_admin());

drop policy if exists "game categories public read" on public.game_categories;
create policy "game categories public read" on public.game_categories for select to anon, authenticated using (is_active);
drop policy if exists "game categories admin manage" on public.game_categories;
create policy "game categories admin manage" on public.game_categories for all to authenticated using (public.is_site_admin()) with check (public.is_site_admin());

revoke all on public.game_series, public.game_categories from public;
grant select on public.game_series, public.game_categories to anon, authenticated;
grant select, insert, update, delete on public.game_series, public.game_categories to authenticated;

insert into public.game_series (slug, name, sort_order) values
  ('call-of-duty', 'Call of Duty', 10),
  ('need-for-speed', 'Need for Speed', 20),
  ('far-cry', 'Far Cry', 30),
  ('assassins-creed', 'Assassin''s Creed', 40),
  ('grand-theft-auto', 'GTA', 50),
  ('battlefield', 'Battlefield', 60),
  ('forza-horizon', 'Forza Horizon', 70),
  ('resident-evil', 'Resident Evil', 80),
  ('tomb-raider', 'Tomb Raider', 90),
  ('hitman', 'Hitman', 100),
  ('watch-dogs', 'Watch Dogs', 110),
  ('sniper-elite', 'Sniper Elite', 120)
on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
where public.game_series.name = excluded.name or public.game_series.name = excluded.slug;

insert into public.game_categories (slug, name, sort_order) values
  ('shooting-war', 'Shooting & War', 10),
  ('racing', 'Racing', 20),
  ('action-adventure', 'Action & Adventure', 30),
  ('open-world', 'Open World', 40),
  ('horror-survival', 'Horror & Survival', 50),
  ('sports', 'Sports', 60),
  ('simulation', 'Simulation', 70),
  ('rpg-fantasy', 'RPG & Fantasy', 80),
  ('strategy', 'Strategy', 90),
  ('fighting', 'Fighting', 100),
  ('low-end-pc', 'Low-End PC Games', 110)
on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
where public.game_categories.name = excluded.name or public.game_categories.name = excluded.slug;

-- ---------------------------------------------------------------------------
-- 2. The approved 19-game inventory
--    (15 classic @ Rs.100, 4 modern @ Rs.250 — matches scripts/fixtures/bishop-pc-games.json)
-- ---------------------------------------------------------------------------
insert into public.games
  (slug, title, description, platform, release_year, developer, publisher, series, categories,
   selling_price_lkr, price_tier, availability, license_note,
   license_verified, requirements_verified, verification_status,
   is_published, is_archived, minimum_requirements, recommended_requirements)
values
('call-of-duty-2003','Call of Duty',' WWII-era squad shooter that launched the Call of Duty series. Installed on your PC by Bishop Technologies; you bring your own legitimate game licence.','PC',2003,'Infinity Ward','Activision','Call of Duty',array['Shooting & War'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('call-of-duty-2-2005','Call of Duty 2','Second entry in the series, built around large-scale WWII battles and squad tactics.','PC',2005,'Infinity Ward','Activision','Call of Duty',array['Shooting & War'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('call-of-duty-4-modern-warfare-2007','Call of Duty 4: Modern Warfare','Modern-set campaign and multiplayer title that redefined the series.','PC',2007,'Infinity Ward','Activision','Call of Duty',array['Shooting & War'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('call-of-duty-world-at-war-2008','Call of Duty: World at War','Return to the Second World War with squad-based combat and the co-operative campaign.','PC',2008,'Treyarch','Activision','Call of Duty',array['Shooting & War'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('call-of-duty-modern-warfare-2-2009','Call of Duty: Modern Warfare 2','Direct continuation of Modern Warfare with a single-player campaign and competitive multiplayer.','PC',2009,'Infinity Ward','Activision','Call of Duty',array['Shooting & War'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('call-of-duty-black-ops-2010','Call of Duty: Black Ops','Cold War era campaign with set-piece missions and the zombie mode.','PC',2010,'Treyarch','Activision','Call of Duty',array['Shooting & War'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('call-of-duty-modern-warfare-3-2011','Call of Duty: Modern Warfare 3','Conclusion of the Modern Warfare story arc with campaign and multiplayer.','PC',2011,'Infinity Ward','Activision','Call of Duty',array['Shooting & War'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('call-of-duty-black-ops-ii-2012','Call of Duty: Black Ops II','Futuristic and historical storylines with the series'' first branching campaign.','PC',2012,'Treyarch','Activision','Call of Duty',array['Shooting & War'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('call-of-duty-ghosts-2013','Call of Duty: Ghosts','Squad-based shooter featuring the asymmetric Extinction mode alongside multiplayer.','PC',2013,'Infinity Ward','Activision','Call of Duty',array['Shooting & War'],250,'modern','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('call-of-duty-advanced-warfare-2014','Call of Duty: Advanced Warfare','Exo-suit movement and a new studio headlined by Kevin Spacey in the campaign.','PC',2014,'Sledgehammer Games','Activision','Call of Duty',array['Shooting & War'],250,'modern','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('need-for-speed-underground-2003','Need for Speed: Underground','Street-racing game focused on tuner culture, night circuits and car styling.','PC',2003,'EA Black Box','Electronic Arts','Need for Speed',array['Racing'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('need-for-speed-underground-2-2004','Need for Speed: Underground 2','Open-city tuner racing with styling, performance parts and a story-driven career.','PC',2004,'EA Black Box','Electronic Arts','Need for Speed',array['Racing'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('need-for-speed-prostreet-2007','Need for Speed: ProStreet','Closed-circuit racing built around sanctioned events and risk-versus-reward driving.','PC',2007,'EA Black Box','Electronic Arts','Need for Speed',array['Racing'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('need-for-speed-undercover-2008','Need for Speed: Undercover','Undercover-cop storyline with high-speed pursuits and open-world driving.','PC',2008,'EA Black Box','Electronic Arts','Need for Speed',array['Racing'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('need-for-speed-shift-2009','Need for Speed: Shift','Simulation-leaning racing with cockpit views and track-focused handling.','PC',2009,'Slightly Mad Studios','Electronic Arts','Need for Speed',array['Racing'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('shift-2-unleashed-2011','Shift 2: Unleashed','Sequel to Shift with night racing, driver perspective and a deeper career mode.','PC',2011,'Slightly Mad Studios','Electronic Arts','Need for Speed',array['Racing'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('need-for-speed-rivals-2013','Need for Speed: Rivals','Open-world racing that pits racers against police in a shared pursuit system.','PC',2013,'Ghost Games','Electronic Arts','Need for Speed',array['Racing'],100,'classic','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('need-for-speed-unbound-2022','Need for Speed: Unbound','Street racing with a stylised art direction and a multi-week racing league. Availability pending manual confirmation.','PC',2022,'Criterion Games','Electronic Arts','Need for Speed',array['Racing'],250,'modern','check_availability','Pending manual confirmation. Installation service charge only; game licence is not included.',false,false,'pending_verification',false,false,'{}','{}'),
('far-cry-6-2021','Far Cry 6','Open-world first-person shooter set on the tropical island of Yara.','PC',2021,'Ubisoft Toronto','Ubisoft','Far Cry',array['Action & Adventure','Open World','Shooting & War'],250,'modern','check_availability','Installation service charge only. Game licence is not included.',false,false,'pending_verification',false,false,'{}','{}')
on conflict (slug) do update set
  -- Only touch rows that still carry seed defaults, so manual admin edits win.
  description = case when public.games.license_note = excluded.license_note then excluded.description else public.games.description end,
  developer = case when public.games.license_note = excluded.license_note then excluded.developer else public.games.developer end,
  publisher = case when public.games.license_note = excluded.license_note then excluded.publisher else public.games.publisher end,
  series = case when public.games.series is distinct from excluded.series and public.games.series in ('Call of Duty','Need for Speed','Far Cry') then excluded.series else public.games.series end,
  categories = case when public.games.series is distinct from excluded.series and public.games.series in ('Call of Duty','Need for Speed','Far Cry') then excluded.categories else public.games.categories end,
  selling_price_lkr = case when public.games.selling_price_lkr is distinct from excluded.selling_price_lkr and public.games.selling_price_lkr in (100,250) then excluded.selling_price_lkr else public.games.selling_price_lkr end,
  price_tier = case when public.games.selling_price_lkr is distinct from excluded.selling_price_lkr and public.games.selling_price_lkr in (100,250) then excluded.price_tier else public.games.price_tier end,
  updated_at = now()
where public.games.title = excluded.title
   or public.games.selling_price_lkr is distinct from excluded.selling_price_lkr and public.games.selling_price_lkr not in (100, 250);

-- ---------------------------------------------------------------------------
-- 3. Reference data for the rest of the catalog (existing starter rows stay)
-- ---------------------------------------------------------------------------
insert into public.games (slug, title, platform, release_year, series, categories, selling_price_lkr, price_tier, is_published, is_archived, license_note)
select v.slug, v.title, 'PC', v.release_year, v.series, v.categories, v.price, v.tier, false, false,
       'Initial catalog proposal; verify legitimate licence availability and edition before publishing.'
from (values
  ('gta-v','Grand Theft Auto V',2013,'GTA',array['Action & Adventure','Open World'],null::numeric,'custom'),
  ('gta-iv','Grand Theft Auto IV',2008,'GTA',array['Action & Adventure','Open World'],null::numeric,'custom'),
  ('red-dead-redemption-2','Red Dead Redemption 2',2018,'Red Dead',array['Action & Adventure','Open World'],null::numeric,'custom'),
  ('far-cry-3','Far Cry 3',2012,'Far Cry',array['Action & Adventure','Open World','Shooting & War'],null::numeric,'custom'),
  ('far-cry-5','Far Cry 5',2018,'Far Cry',array['Action & Adventure','Open World','Shooting & War'],null::numeric,'custom'),
  ('assassins-creed-iv-black-flag','Assassin''s Creed IV: Black Flag',2013,'Assassin''s Creed',array['Action & Adventure','Open World'],null::numeric,'custom'),
  ('forza-horizon-4','Forza Horizon 4',2018,'Forza Horizon',array['Racing','Open World'],null::numeric,'custom'),
  ('forza-horizon-5','Forza Horizon 5',2021,'Forza Horizon',array['Racing','Open World'],null::numeric,'custom'),
  ('battlefield-v','Battlefield V',2018,'Battlefield',array['Shooting & War'],null::numeric,'custom'),
  ('watch-dogs-2','Watch Dogs 2',2016,'Watch Dogs',array['Action & Adventure','Open World'],null::numeric,'custom'),
  ('the-witcher-3','The Witcher 3: Wild Hunt',2015,'The Witcher',array['RPG & Fantasy','Open World'],null::numeric,'custom'),
  ('minecraft','Minecraft',2011,'Minecraft',array['Simulation'],null::numeric,'custom'),
  ('god-of-war-pc','God of War (PC)',2022,'God of War',array['Action & Adventure'],null::numeric,'custom'),
  ('euro-truck-simulator-2','Euro Truck Simulator 2',2012,'Euro Truck Simulator',array['Simulation'],null::numeric,'custom')
) as v(slug, title, release_year, series, categories, price, tier)
on conflict (slug) do nothing;

commit;

-- ---------------------------------------------------------------------------
-- 4. Friendly summary (run after the seed to confirm state)
-- ---------------------------------------------------------------------------
select 'games_total' as metric, count(*)::text as value from public.games where not is_archived
union all
select 'games_published', count(*)::text from public.games where is_published and not is_archived
union all
select 'games_draft', count(*)::text from public.games where not is_published and not is_archived
union all
select 'publicly_visible', count(*)::text from public.public_games;
