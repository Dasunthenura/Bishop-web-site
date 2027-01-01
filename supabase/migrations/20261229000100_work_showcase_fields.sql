-- Rich Admin-managed work showcase fields on portfolio_projects.
-- Forward-only additive change: existing rows keep working (defaults below),
-- the public view gains the new columns, and no access rules change
-- (portfolio_projects keeps its existing RLS policies unchanged).

alter table public.portfolio_projects
  add column if not exists work_type text not null default 'software'
    check (work_type in ('software', 'repair')),
  add column if not exists category text not null default 'business'
    check (category in ('business', 'personal', 'automation', 'hardware', 'diagnostics', 'upgrades')),
  add column if not exists showcase_category text not null default 'websites'
    check (showcase_category in ('websites', 'pos', 'invitations', 'cv', 'automation', 'repairs')),
  add column if not exists description text not null default '',
  add column if not exists cover_image_url text,
  add column if not exists link_label text not null default '',
  add column if not exists status_badge text not null default 'live'
    check (status_badge in ('live', 'demo', 'sample', 'completed')),
  add column if not exists highlights text[] not null default '{}',
  add column if not exists whatsapp_message text not null default '';

-- Recreate the public view with the rich fields; unpublished rows stay hidden.
create or replace view public.public_portfolio as
select id, title, summary, tags, year, url, gradient, sort_order,
       work_type, category, showcase_category, description, cover_image_url,
       link_label, status_badge, highlights, whatsapp_message
from public.portfolio_projects
where is_published
order by sort_order;
