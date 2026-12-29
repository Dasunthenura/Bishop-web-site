-- Bishop Technologies — service centre catalog, bookings and pricing.
--
-- Additive only: no existing table, view, policy or row is dropped or altered, so the
-- physical product catalog, games catalog and stock management keep working untouched.
-- Service packages are a separate product *type*: they never hold stock quantities and
-- cannot be mixed into physical inventory.
--
-- Apply after 20261222000100_lock_public_views.sql.

create table if not exists public.service_packages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,79}$'),
  name text not null check (length(trim(name)) between 2 and 160),
  name_si text not null default '',
  category text not null check (category in ('pc','laptop','addon','care','windows','home')),
  summary text not null default '',
  summary_si text not null default '',
  description text not null default '',
  price_type text not null default 'range' check (price_type in ('fixed','range','month')),
  price_from_lkr numeric(12,2) not null check (price_from_lkr >= 0),
  price_to_lkr numeric(12,2) check (price_to_lkr is null or price_to_lkr >= price_from_lkr),
  price_note text not null default '',
  features text[] not null default '{}',
  suitable_for text not null default '',
  suitable_for_si text not null default '',
  device_types text[] not null default '{desktop,laptop}',
  warranty text not null default '',
  badge text check (badge is null or badge in ('most_popular','best_seller')),
  icon text not null default 'wrench',
  is_addon boolean not null default false,
  is_featured boolean not null default false,
  is_bookable boolean not null default true,
  is_published boolean not null default false,
  is_archived boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists service_packages_public_idx
  on public.service_packages(is_published, is_archived, category, sort_order);

create table if not exists public.service_bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  service_id uuid references public.service_packages(id) on delete set null,
  service_slug text not null default '',
  service_name text not null,
  service_category text not null default '',
  quoted_price text not null default '',
  device_type text not null default 'laptop' check (device_type in ('laptop','desktop','other')),
  customer_name text not null check (length(trim(customer_name)) between 2 and 120),
  customer_phone text not null check (length(trim(customer_phone)) between 9 and 24),
  customer_location text not null check (length(trim(customer_location)) between 2 and 160),
  preferred_date date,
  problem text not null default '',
  visit_type text not null default 'workshop' check (visit_type in ('workshop','home')),
  status text not null default 'pending' check (status in ('pending','confirmed','in_progress','completed','cancelled')),
  internal_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists service_bookings_status_idx on public.service_bookings(status, created_at desc);
create index if not exists service_bookings_phone_idx on public.service_bookings(customer_phone, created_at desc);

drop trigger if exists touch_updated_at on public.service_packages;
create trigger touch_updated_at before update on public.service_packages
  for each row execute function public.touch_updated_at();
drop trigger if exists touch_updated_at on public.service_bookings;
create trigger touch_updated_at before update on public.service_bookings
  for each row execute function public.touch_updated_at();

-- Public projection: published, non-archived packages only. Prices are the advertised
-- starting range; the final price is confirmed after diagnosis.
create or replace view public.public_services as
select id, slug, name, name_si, category, summary, summary_si, description,
       price_type, price_from_lkr, price_to_lkr, price_note, features,
       suitable_for, suitable_for_si, device_types, warranty, badge, icon,
       is_addon, is_featured, is_bookable, sort_order, updated_at
from public.service_packages p
where p.is_published and not p.is_archived;

-- Booking requests are created through this function only. It generates the reference,
-- validates the customer input and returns the pending booking — it never confirms a job.
create or replace function public.create_service_booking(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_slug text := lower(trim(coalesce(payload->>'service_slug','')));
  v_name text := trim(coalesce(payload->>'customer_name',''));
  v_phone text := regexp_replace(coalesce(payload->>'customer_phone',''), '[^0-9+]', '', 'g');
  v_location text := trim(coalesce(payload->>'customer_location',''));
  v_device text := lower(trim(coalesce(payload->>'device_type','laptop')));
  v_problem text := trim(coalesce(payload->>'problem',''));
  v_date text := nullif(trim(coalesce(payload->>'preferred_date','')), '');
  v_visit text := lower(trim(coalesce(payload->>'visit_type','workshop')));
  v_service public.service_packages%rowtype;
  v_reference text;
  v_attempt integer := 0;
  v_recent integer;
  v_date_value date;
begin
  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception 'Enter your name (2-120 characters).' using errcode = '22023';
  end if;
  if v_phone !~ '^(?:\+?94|0)[0-9]{9}$' then
    raise exception 'Enter a valid Sri Lankan phone number, for example 0771234567.' using errcode = '22023';
  end if;
  if length(v_location) < 2 or length(v_location) > 160 then
    raise exception 'Enter your location (2-160 characters).' using errcode = '22023';
  end if;
  if length(v_problem) > 2000 then
    raise exception 'Keep the problem description under 2000 characters.' using errcode = '22023';
  end if;
  if v_device not in ('laptop','desktop','other') then
    raise exception 'Choose laptop, desktop or other device.' using errcode = '22023';
  end if;

  select * into v_service from public.service_packages
   where slug = v_slug and is_published and not is_archived and is_bookable;
  if not found then
    raise exception 'That service is not available for booking right now.' using errcode = '22023';
  end if;

  if v_visit not in ('workshop','home') then v_visit := 'workshop'; end if;
  if v_service.category = 'home' then v_visit := 'home'; end if;

  if v_date is not null then
    begin
      v_date_value := v_date::date;
    exception when others then
      raise exception 'Choose a valid preferred date.' using errcode = '22023';
    end;
    if v_date_value < current_date then
      raise exception 'The preferred date cannot be in the past.' using errcode = '22023';
    end if;
  end if;

  -- Simple abuse guard: five open requests per phone number per day.
  select count(*) into v_recent from public.service_bookings
   where customer_phone = v_phone and created_at > now() - interval '1 day';
  if v_recent >= 5 then
    raise exception 'Several requests were already sent from this number today. Please contact us on WhatsApp.' using errcode = '22023';
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_reference := 'SVC-' || upper(substr(encode(extensions.digest(
      gen_random_uuid()::text || clock_timestamp()::text || v_phone, 'sha256'), 'hex'), 1, 8));
    begin
      insert into public.service_bookings(
        reference, service_id, service_slug, service_name, service_category, quoted_price,
        device_type, customer_name, customer_phone, customer_location, preferred_date,
        problem, visit_type, status
      ) values (
        v_reference, v_service.id, v_service.slug, v_service.name, v_service.category,
        case
          when v_service.price_type = 'fixed' then 'Rs. ' || trim(to_char(v_service.price_from_lkr, 'FM999,999,999'))
          when v_service.price_type = 'month' then 'Rs. ' || trim(to_char(v_service.price_from_lkr, 'FM999,999,999')) || ' – ' || trim(to_char(v_service.price_to_lkr, 'FM999,999,999')) || ' / month'
          else 'Rs. ' || trim(to_char(v_service.price_from_lkr, 'FM999,999,999')) || ' – ' || trim(to_char(v_service.price_to_lkr, 'FM999,999,999'))
        end,
        v_device, v_name, v_phone, v_location, v_date_value, v_problem, v_visit, 'pending'
      );
      exit;
    exception when unique_violation then
      if v_attempt >= 5 then raise; end if;
    end;
  end loop;

  return jsonb_build_object(
    'reference', v_reference,
    'status', 'pending',
    'service', v_service.name,
    'service_slug', v_service.slug,
    'visit_type', v_visit,
    'preferred_date', v_date_value,
    'created_at', now()
  );
end;
$$;
revoke all on function public.create_service_booking(jsonb) from public;
grant execute on function public.create_service_booking(jsonb) to anon, authenticated;

-- RLS: staff manage both tables; anonymous visitors have no table access at all
-- (they can only call the booking function above).
alter table public.service_packages enable row level security;
alter table public.service_bookings enable row level security;
drop policy if exists "service packages admin manage" on public.service_packages;
create policy "service packages admin manage" on public.service_packages
  for all to authenticated using (public.is_site_admin()) with check (public.is_site_admin());
drop policy if exists "service bookings admin manage" on public.service_bookings;
create policy "service bookings admin manage" on public.service_bookings
  for all to authenticated using (public.is_site_admin()) with check (public.is_site_admin());

revoke all on public.service_packages, public.service_bookings from anon;
revoke all on public.public_services from anon, authenticated;
grant select on public.public_services to anon, authenticated;
grant select, insert, update, delete on public.service_packages, public.service_bookings to authenticated;

-- >>> service seed (generated from scripts/fixtures/service-packages.json) >>>
-- Service packages are the approved service-centre price list. They are separate from
-- physical products and hold no stock. Re-running preserves staff edits (slug conflict).
insert into public.service_packages
  (slug, name, name_si, category, summary, summary_si, description, price_type, price_from_lkr, price_to_lkr, price_note, features, suitable_for, suitable_for_si, device_types, warranty, badge, icon, is_addon, is_featured, is_bookable, is_published, is_archived, sort_order)
values
  ('pc-basic-clean', 'Basic Clean Service', 'මූලික පිරිසිදු කිරීමේ සේවාව', 'pc', 'Dust cleaning, fan service and a power and boot check for a normal home PC.', 'සාමාන්‍ය ගෘහස්ථ PC එකකට දූවිලි ඉවත් කිරීම, fan සේවාව සහ power/බූට් පරීක්ෂාව.', 'A straightforward clean-up for a PC that is dusty but otherwise healthy. We remove internal and external dust, clean the CPU, PSU and case fans, improve airflow and then test power and boot so the machine runs cooler and quieter.', 'range', 800, 1500, '', array['Internal and external dust cleaning', 'CPU / PSU / case fan cleaning', 'Basic airflow improvement', 'Power and boot test']::text[], 'Normal home PCs', 'සාමාන්‍ය ගෘහස්ථ PC', array['desktop']::text[], '', null, 'sparkles', false, false, true, true, false, 10),
  ('pc-full-maintenance', 'Full Maintenance Service', 'සම්පූර්ණ නඩත්තු සේවාව', 'pc', 'Deep dismantle clean, premium thermal paste and full stability testing for overheating or slow PCs.', 'අධික උණුසුම හෝ මන්දගාමී PC සඳහා සම්පූර්ණ ගලවා පිරිසිදු කිරීම, thermal paste සහ ස්ථාවරත්ව පරීක්ෂාව.', 'Our most requested desktop service. The PC is fully dismantled, the CPU cooler is cleaned properly, premium thermal paste is reapplied, RAM and slots are cleaned and every fan is inspected and lubricated where appropriate. It finishes with stability testing so temperature and performance problems are confirmed, not assumed.', 'range', 1500, 3000, '', array['Full dismantle cleaning', 'CPU cooler deep cleaning', 'Premium thermal paste reapplication', 'RAM and slot cleaning', 'Fan inspection and lubrication where appropriate', 'Full stability testing']::text[], 'Overheating and slow PCs', 'අධික උණුසුම හෝ මන්දගාමී PC', array['desktop']::text[], '', 'most_popular', 'wrench', false, true, true, true, false, 20),
  ('pc-gaming-care', 'Gaming PC Care Package', 'ගේමිං PC රැකවරණ පැකේජය', 'pc', 'Deep cleaning including the GPU, gaming thermal paste, cable management and FPS stability testing.', 'GPU ඇතුළු ගැඹුරු පිරිසිදු කිරීම, ගේමිං thermal paste, cable management සහ FPS ස්ථාවරත්ව පරීක්ෂාව.', 'Built for gaming rigs that run hot under load. We deep clean the whole system including the graphics card, apply gaming-grade thermal paste, review cable management, monitor temperatures under load and test FPS stability. Performance tuning is included, but how much a game improves always depends on the hardware and the game itself.', 'range', 3000, 6000, '', array['Full deep cleaning including GPU', 'Gaming thermal paste', 'Cable management check', 'Temperature monitoring', 'FPS stability testing', 'Gaming performance tuning']::text[], 'Gaming desktops', 'ගේමිං ඩෙස්ක්ටොප්', array['desktop']::text[], '', null, 'gamepad', false, false, true, true, false, 30),
  ('pc-performance-boost', 'Performance Boost Service', 'කාර්ය සාධන වැඩිදියුණු සේවාව', 'pc', 'Windows optimisation, startup cleanup and background tuning to make a healthy PC feel faster.', 'Windows ප්‍රශස්තකරණය, startup පිරිසිදු කිරීම සහ පසුබිම් යෙදුම් සැකසීම.', 'A software-focused service for a PC that works but feels slow. We optimise Windows, reduce startup load, clear junk and cache files, review background applications, tune game performance and measure the result before and after.', 'range', 1500, 4000, '', array['Windows optimization', 'Startup speed improvement', 'Junk and cache cleanup', 'Background application optimization', 'Game performance tuning', 'Overall speed improvement']::text[], 'Slow but working PCs', 'මන්දගාමී නමුත් වැඩ කරන PC', array['desktop', 'laptop']::text[], '', null, 'zap', false, false, true, true, false, 40),
  ('pc-game-ready', 'Game Ready Setup Package', 'ගේම් සූදානම් කිරීමේ පැකේජය', 'pc', 'Windows installation, drivers, gaming launchers, FPS tuning and the apps a new PC needs.', 'Windows ස්ථාපනය, drivers, ගේමිං launchers, FPS ටියුනින් සහ අවශ්‍ය යෙදුම්.', 'A complete first-day setup for a new or freshly repaired machine. Windows is installed, drivers are configured, gaming launchers are signed in and set up, FPS settings are optimised and browsers plus chat applications are installed.', 'range', 2000, 5000, '', array['Windows installation', 'Driver setup', 'Gaming launcher setup', 'FPS optimization', 'Browser and chat application setup']::text[], 'New or newly repaired gaming PCs', 'අලුත් හෝ අලුත්වැඩියා කළ ගේමිං PC', array['desktop', 'laptop']::text[], '', null, 'monitor', false, false, true, true, false, 50),
  ('laptop-basic-clean', 'Basic Laptop Clean', 'මූලික ලැප්ටොප් පිරිසිදු කිරීම', 'laptop', 'Internal dust cleaning, fan air cleaning, keyboard cleaning and a temperature check.', 'අභ්‍යන්තර දූවිලි ඉවත් කිරීම, fan පිරිසිදු කිරීම, යතුරුපුවරුව පිරිසිදු කිරීම සහ උෂ්ණත්ව පරීක්ෂාව.', 'Regular upkeep for a laptop that runs a little hot or noisy. We clean internal dust, blow out the cooling fan, clean the keyboard surface and check operating temperatures before returning the device.', 'range', 1000, 2000, '', array['Internal dust cleaning', 'Cooling fan air cleaning', 'Keyboard surface cleaning', 'Temperature check']::text[], 'Everyday home and office laptops', 'දෛනික ගෘහස්ථ සහ කාර්යාල ලැප්ටොප්', array['laptop']::text[], '', null, 'laptop', false, false, true, true, false, 60),
  ('laptop-full-maintenance', 'Full Laptop Maintenance', 'සම්පූර්ණ ලැප්ටොප් නඩත්තුව', 'laptop', 'Full dismantle clean, cooling system service, thermal paste replacement and performance testing.', 'සම්පූර්ණ ගලවා පිරිසිදු කිරීම, සිසිලන පද්ධති සේවාව, thermal paste ප්‍රතිස්ථාපනය සහ කාර්ය සාධන පරීක්ෂාව.', 'The complete laptop service. The chassis is dismantled, the CPU cooling system is deep cleaned, thermal paste is replaced, the fan assembly is inspected, RAM and SSD slots are cleaned and the laptop is then performance tested.', 'range', 2000, 4000, '', array['Full dismantle cleaning', 'CPU cooling system deep cleaning', 'Thermal paste replacement', 'Fan service inspection', 'RAM / SSD slot cleaning', 'Full performance testing']::text[], 'Overheating, noisy or slow laptops', 'අධික උණුසුම, ශබ්දය හෝ මන්දගාමී ලැප්ටොප්', array['laptop']::text[], '', 'best_seller', 'wrench', false, true, true, true, false, 70),
  ('laptop-gaming-care', 'Gaming Laptop Care', 'ගේමිං ලැප්ටොප් රැකවරණය', 'laptop', 'CPU and GPU cooling optimisation, high-performance paste, heat tuning and FPS stability testing.', 'CPU/GPU සිසිලන ප්‍රශස්තකරණය, අධි කාර්යක්ෂම thermal paste, උෂ්ණත්ව අඩු කිරීම සහ FPS පරීක්ෂාව.', 'A focused service for gaming laptops that throttle or get uncomfortably hot. We optimise the CPU and GPU cooling path, apply high-performance thermal paste, tune heat behaviour, test fan speeds and verify FPS stability under load.', 'range', 3000, 6000, '', array['CPU and GPU cooling optimization', 'High-performance thermal paste', 'Heat reduction tuning', 'Fan speed testing', 'FPS stability testing']::text[], 'Gaming laptops', 'ගේමිං ලැප්ටොප්', array['laptop']::text[], '', null, 'gamepad', false, false, true, true, false, 80),
  ('laptop-software-setup', 'Software Setup Package', 'සොෆ්ට්වෙයර් සැකසුම් පැකේජය', 'laptop', 'Windows installation, drivers, essential software and antivirus configuration.', 'Windows ස්ථාපනය, drivers, අත්‍යවශ්‍ය මෘදුකාංග සහ antivirus සැකසුම්.', 'Bring a laptop back to a clean, working state. Windows is installed with your valid licence, drivers are installed, essential software is configured and antivirus protection is set up and updated.', 'range', 1500, 3000, '', array['Windows installation', 'Driver installation', 'Essential software setup', 'Antivirus installation']::text[], 'Reinstalled or newly bought laptops', 'නැවත ස්ථාපනය කළ හෝ අලුතින් ගත් ලැප්ටොප්', array['laptop']::text[], '', null, 'download', false, false, true, true, false, 90),
  ('laptop-advanced-troubleshooting', 'Advanced Troubleshooting', 'උසස් දෝෂ විමර්ශනය', 'laptop', 'No power, no display, charging faults and BIOS recovery with a written hardware fault report.', 'power නොවීම, තිරය නොපෙනීම, charging ගැටලු සහ BIOS ප්‍රතිසාධනය — ලිඛිත දෝෂ වාර්තාවක් සමඟ.', 'Diagnosis for laptops that will not power on, show no display, will not charge or behave unpredictably. We trace the fault, recover the BIOS where the platform supports it and give you a written report of the hardware fault before any replacement part is ordered.', 'range', 2500, 8000, '', array['No power diagnosis', 'No display troubleshooting', 'Charging issue inspection', 'BIOS recovery where supported', 'Hardware fault reporting']::text[], 'Dead, blank or unstable laptops', 'ක්‍රියා නොකරන, තිරය නොපෙනෙන හෝ අස්ථිර ලැප්ටොප්', array['laptop']::text[], '', null, 'stethoscope', false, false, true, true, false, 100),
  ('addon-windows-installation', 'Windows Installation', 'Windows ස්ථාපනය', 'addon', 'Fresh Windows installation with drivers and updates. Licence not included.', 'drivers සහ updates සමඟ අලුත් Windows ස්ථාපනය. බලපත්‍රය ඇතුළත් නොවේ.', 'A clean Windows installation on your own PC or laptop, with drivers and updates applied. You need a genuine Windows licence — a licence is not included in this price.', 'range', 1000, 1500, '', array['Fresh Windows installation', 'Driver installation', 'Windows updates']::text[], 'PCs and laptops', 'PC සහ ලැප්ටොප්', array['desktop', 'laptop']::text[], '', null, 'monitor', true, false, true, true, false, 110),
  ('addon-data-backup', 'Data Backup', 'දත්ත උපස්ථ කිරීම', 'addon', 'Copy your documents, photos and project files to your own drive before a repair.', 'අලුත්වැඩියාවට පෙර ඔබේ ලේඛන, ඡායාරූප සහ ගොනු ඔබේම drive එකකට පිටපත් කිරීම.', 'We copy your important data to a drive you provide. The time and price depend on how much data there is and whether the storage is healthy; a failing drive can limit what can be recovered.', 'range', 500, 2000, '', array['Documents, photos and project files', 'Customer-provided drive', 'Backup verification']::text[], 'Any device before service', 'සේවාවට පෙර ඕනෑම උපාංගයක්', array['desktop', 'laptop']::text[], '', null, 'hard-drive', true, false, true, true, false, 120),
  ('addon-ssd-installation', 'SSD Installation', 'SSD ස්ථාපනය', 'addon', 'Fit a new SSD, initialise it and confirm it is detected and healthy. SSD cost is separate.', 'අලුත් SSD එකක් සවි කිරීම, සක්‍රීය කිරීම සහ නිරෝගී බව තහවුරු කිරීම. SSD මිල වෙනම.', 'We install an SSD into your PC or laptop, initialise it, confirm the system detects it reliably and advise on the best way to move your existing installation. The SSD itself is charged separately.', 'range', 800, 1500, 'SSD hardware is charged separately.', array['SSD fitting', 'Drive initialisation', 'Detection and health check']::text[], 'PCs and laptops with an SSD slot', 'SSD slot ඇති PC සහ ලැප්ටොප්', array['desktop', 'laptop']::text[], '', null, 'hard-drive', true, false, true, true, false, 130),
  ('addon-ram-installation', 'RAM Installation', 'RAM ස්ථාපනය', 'addon', 'Fit and test a memory upgrade. RAM modules are charged separately.', 'මතක ධාරිතාව වැඩි කිරීම සවි කර පරීක්ෂා කිරීම. RAM මොඩියුල වෙනම ගෙවිය යුතුය.', 'We install the correct memory module for your system, verify that it is detected at the right speed and run a stability check. RAM modules themselves are charged separately.', 'range', 500, 1000, 'RAM modules are charged separately.', array['RAM fitting', 'Slot and seating check', 'Stability test']::text[], 'PCs and laptops', 'PC සහ ලැප්ටොප්', array['desktop', 'laptop']::text[], '', null, 'cpu', true, false, true, true, false, 140),
  ('addon-thermal-paste', 'Thermal Paste Upgrade', 'Thermal Paste උත්ශ්‍රේණිය', 'addon', 'Replace tired thermal paste with a premium compound and re-check temperatures.', 'පැරණි thermal paste වෙනුවට උසස් තත්ත්වයේ paste යොදා උෂ්ණත්වය නැවත පරීක්ෂා කිරීම.', 'Old thermal paste hardens and stops transferring heat. We remove the old compound, apply a premium paste and re-check temperatures so you can see the difference.', 'range', 500, 2000, '', array['Old paste removal', 'Premium compound application', 'Before and after temperature check']::text[], 'Overheating PCs and laptops', 'අධික උණුසුම ඇති PC සහ ලැප්ටොප්', array['desktop', 'laptop']::text[], '', null, 'thermometer', true, false, true, true, false, 150),
  ('addon-express-service', 'Express 1-Day Service', 'එක්දින අධිවේගී සේවාව', 'addon', 'Move your repair to the front of the queue. Charged in addition to the service price.', 'ඔබේ අලුත්වැඩියාව පෝලිමේ මුලට ගැනීම. සේවා මිලට අමතරව අය කෙරේ.', 'Express service puts your job ahead of the standard queue so it can be completed within one working day when parts are available. The charge is added to the service price, and we confirm feasibility before starting.', 'range', 500, 1500, 'Additional charge on top of the service price.', array['Priority queue position', 'Same-day handling where parts allow', 'Status updates on WhatsApp']::text[], 'Urgent repairs', 'හදිසි අලුත්වැඩියා', array['desktop', 'laptop']::text[], '', null, 'clock', true, false, true, true, false, 160),
  ('addon-pickup-delivery', 'Pickup & Delivery', 'ගෙනඑම සහ බෙදාහැරීම', 'addon', 'We collect your device and return it after service. Charge depends on distance.', 'අපි ඔබේ උපාංගය රැගෙන ගොස් සේවාවෙන් පසු ගෙන්වා දෙමු. ගාස්තුව දුරස්ථභාවය අනුව වෙනස් වේ.', 'Pickup and delivery inside our service area. The charge depends on the distance from Padukka and is confirmed on WhatsApp before we schedule the trip.', 'range', 500, 1500, 'Charge depends on distance.', array['Collection from your address', 'Return delivery after service', 'Distance-based pricing']::text[], 'Busy customers who cannot visit', 'පැමිණීමට අපහසු ගැනුම්කරුවන්', array['desktop', 'laptop']::text[], '', null, 'truck', true, false, true, true, false, 170),
  ('care-health-report', 'PC / Laptop Health Report', 'PC / ලැප්ටොප් සෞඛ්‍ය වාර්තාව', 'care', 'Temperature readings, performance scoring, hardware condition and upgrade advice.', 'උෂ්ණත්ව මිනුම්, කාර්ය සාධන ලකුණු, හාඩ්වෙයර් තත්ත්වය සහ උත්ශ්‍රේණි උපදෙස්.', 'A written check-up for a device you are worried about, or one you are about to buy. We record temperatures, score performance, inspect the hardware and recommend sensible upgrades instead of guessing.', 'range', 500, 1000, '', array['Temperature reports', 'Performance scoring', 'Hardware condition checks', 'Upgrade recommendations']::text[], 'Any PC or laptop', 'ඕනෑම PC හෝ ලැප්ටොප්', array['desktop', 'laptop']::text[], '', null, 'clipboard', false, false, true, true, false, 180),
  ('care-monthly-plan', 'Monthly Maintenance Plan', 'මාසික නඩත්තු සැලැස්ම', 'care', 'Scheduled cleaning, priority support and upgrade discounts for home and office systems.', 'නියමිත පිරිසිදු කිරීම්, ප්‍රමුඛතා සහාය සහ උත්ශ්‍රේණි වට්ටම්.', 'An ongoing plan for families, freelancers and small offices. Cleaning visits are scheduled according to the plan, support requests are prioritised, minor fixes are included within agreed limits and upgrades receive a discount.', 'month', 1000, 3000, 'Per month, according to the agreed plan.', array['Monthly cleaning according to plan', 'Priority support', 'Free minor fixes within agreed limits', 'Upgrade discounts']::text[], 'Homes and small offices', 'ගෘහස්ථ සහ කුඩා කාර්යාල', array['desktop', 'laptop']::text[], '', null, 'calendar', false, false, true, true, false, 190),
  ('care-express-priority', 'Express Priority Service', 'අධිවේගී ප්‍රමුඛතා සේවාව', 'care', 'Fast-track handling and priority support, charged in addition to the service.', 'වේගවත් ක්‍රියාවලිය සහ ප්‍රමුඛතා සහාය, සේවා මිලට අමතරව.', 'Priority handling for urgent work. Your job is fast-tracked and supported first, with emergency service where the workshop capacity allows. This is an additional charge, not a separate repair.', 'fixed', 1000, null, 'Additional to the service price.', array['Fast-track repairs', 'Priority handling', 'Emergency service where available']::text[], 'Urgent jobs', 'හදිසි කටයුතු', array['desktop', 'laptop']::text[], '', null, 'rocket', false, false, true, true, false, 200),
  ('care-fps-boost', 'FPS Boost Guarantee Package', 'FPS වැඩිදියුණු පැකේජය', 'care', 'Settings, drivers and testing aimed at smoother frame rates. No fixed FPS number is promised.', 'සැකසුම්, drivers සහ පරීක්ෂා මගින් වඩාත් සුමට frame rate. නිශ්චිත FPS සංඛ්‍යාවක් පොරොන්දු නොවේ.', 'We optimise game settings, tune drivers, test frame rate improvements and set the system up for the best result your hardware can deliver. How much FPS improves always depends on the hardware and the game''s requirements — no fixed number is guaranteed.', 'range', 2000, 4000, 'Improvement depends on hardware and the game.', array['Game optimization', 'Driver tuning', 'FPS improvement testing', 'Performance boost setup']::text[], 'Gamers wanting smoother play', 'වඩාත් සුමට ගේමිං අවශ්‍ය අයට', array['desktop', 'laptop']::text[], '', null, 'gauge', false, false, true, true, false, 210),
  ('windows-basic', 'Basic — Fresh Windows Installation', 'මූලික — අලුත් Windows ස්ථාපනය', 'windows', 'Fresh Windows installation with basic system setup.', 'මූලික පද්ධති සැකසුම සමඟ අලුත් Windows ස්ථාපනය.', 'A clean Windows installation with the essentials configured. Suitable when you simply need Windows reinstalled and working again. A genuine Windows licence is required and is not included.', 'fixed', 500, null, 'Genuine Windows licence not included.', array['Fresh Windows installation', 'Basic system setup']::text[], 'PCs, laptops and normal Windows reinstallation', 'PC, ලැප්ටොප් සහ සාමාන්‍ය Windows නැවත ස්ථාපනය', array['desktop', 'laptop']::text[], '', null, 'monitor', false, false, true, true, false, 220),
  ('windows-standard', 'Standard — Full Software Package', 'සම්මත — සම්පූර්ණ මෘදුකාංග පැකේජය', 'windows', 'Windows, all drivers, Office, essential software, security and optimisation with a 1-month service warranty.', 'Windows, drivers, Office, අත්‍යවශ්‍ය මෘදුකාංග, ආරක්ෂාව සහ ප්‍රශස්තකරණය — මාස 1 සේවා වගකීමක් සමඟ.', 'The complete software setup most customers choose. Windows is installed, all drivers are configured, Office and essential professional software are set up, security and browsers are installed, updates are applied and the system is optimised. Service warranty: 1 month. Software licences are not included.', 'fixed', 1500, null, 'Genuine software licences not included.', array['Fresh Windows installation', 'Full drivers installation', 'Microsoft Office setup', 'Essential professional software', 'Antivirus and security setup', 'Browser and media packages', 'Editing and utility software', 'Gaming essentials', 'Windows updates', 'System optimization and cleanup']::text[], 'Gaming, university work, graphic design, video editing, business work and daily usage', 'ගේමිං, විශ්වවිද්‍යාල කටයුතු, ග්‍රැෆික් නිර්මාණ, වීඩියෝ සංස්කරණ, ව්‍යාපාරික සහ දෛනික භාවිතය', array['desktop', 'laptop']::text[], '1 month service warranty', 'most_popular', 'shield', false, true, true, true, false, 230),
  ('windows-premium', 'Premium — Full Technician Package', 'ප්‍රීමියම් — සම්පූර්ණ තාක්ෂණික පැකේජය', 'windows', 'The full technician setup: software, BIOS checks, recovery tools, account setup and a 3-month service warranty.', 'සම්පූර්ණ තාක්ෂණික සැකසුම: මෘදුකාංග, BIOS පරීක්ෂා, ප්‍රතිසාධන මෙවලම්, ගිණුම් සැකසුම සහ මාස 3 සේවා වගකීම.', 'Everything in the standard package plus advanced optimisation, premium utilities, driver backup, BIOS and firmware checks, bootable recovery tools, user account setup, backup assistance and technician guidance. Service warranty: 3 months. Software licences are not included.', 'fixed', 3000, null, 'Genuine software licences not included.', array['Fresh Windows installation', 'Complete drivers installation and backup', 'Office and professional software setup', 'Advanced system optimization', 'Premium utility tools', 'Antivirus and security setup', 'Gaming and performance optimization', 'BIOS / firmware check', 'Bootable tools and recovery setup', 'Password and user account setup', 'Data backup assistance', 'Technician support and maintenance guidance']::text[], 'Gamers, content creators, business setups, professional users and complete computer setups', 'ගේමර්ස්, content creators, ව්‍යාපාරික සැකසුම්, වෘත්තීය පරිශීලකයින් සහ සම්පූර්ණ පරිගණක සැකසුම්', array['desktop', 'laptop']::text[], '3 months service warranty', null, 'wrench', false, false, true, true, false, 240),
  ('home-visit-diagnosis', 'Home Visit + Diagnosis', 'ගෙන්වා පරීක්ෂාව', 'home', 'A technician visits your home, inspects the device and explains the fault and next steps.', 'තාක්ෂණික නිලධාරියෙක් ඔබේ නිවසට පැමිණ උපාංගය පරීක්ෂා කර දෝෂය සහ ඊළඟ පියවර පැහැදිලි කරයි.', 'A home visit for diagnosis only. The technician inspects the device, confirms the likely fault and explains the repair options and cost estimate on the spot. Repair parts and further labour are quoted separately.', 'fixed', 1000, null, 'Travel charges may vary depending on distance.', array['On-site diagnosis', 'Fault explanation', 'Repair estimate on site']::text[], 'Devices that cannot be brought to the workshop', 'වැඩපොළට ගෙනඑන්න අපහසු උපාංග', array['desktop', 'laptop']::text[], '', null, 'home', false, false, true, true, false, 250),
  ('home-visit-software-fix', 'Home Visit + Basic Software Fix', 'ගෙන්වා මූලික මෘදුකාංග අලුත්වැඩියාව', 'home', 'A home visit that includes a basic software repair such as Windows or driver issues.', 'Windows හෝ driver ගැටලු වැනි මූලික මෘදුකාංග අලුත්වැඩියාවක් ඇතුළත් ගෙන්වා සේවාව.', 'Ideal for software problems that can be fixed on site: Windows errors, driver issues, slow startup or a misbehaving application. If the fault turns out to be hardware, the diagnosis is included and the repair is quoted separately.', 'fixed', 1500, null, 'Travel charges may vary depending on distance.', array['On-site software repair', 'Windows and driver fixes', 'Basic performance check']::text[], 'Software problems at home or office', 'නිවසේ හෝ කාර්යාලයේ මෘදුකාංග ගැටලු', array['desktop', 'laptop']::text[], '', null, 'home', false, false, true, true, false, 260),
  ('home-visit-full-service', 'Home Visit + Full Computer Service', 'ගෙන්වා සම්පූර්ණ පරිගණක සේවාව', 'home', 'Full on-site cleaning, maintenance and setup for a home or small-office computer.', 'ගෘහස්ථ හෝ කුඩා කාර්යාල පරිගණකයක් සඳහා සම්පූර්ණ ස්ථානීය පිරිසිදු කිරීම සහ නඩත්තුව.', 'Our full maintenance service carried out at your location: cleaning, cooling service, thermal paste where the device allows it on site and a complete performance check. Larger jobs may need the device brought to the workshop, and we will tell you before starting.', 'fixed', 2500, null, 'Travel charges may vary depending on distance.', array['On-site cleaning and maintenance', 'Cooling and thermal service', 'Full performance check', 'Software updates']::text[], 'Homes and small offices', 'ගෘහස්ථ සහ කුඩා කාර්යාල', array['desktop', 'laptop']::text[], '', null, 'home', false, false, true, true, false, 270)
on conflict (slug) do nothing;
-- <<< service seed <<<
