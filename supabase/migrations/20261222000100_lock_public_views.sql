-- SECURITY: run this on every existing Supabase project (SQL editor or `supabase db push`).
-- The public_* views are for reading only. Supabase's default privileges also give
-- the API roles write access to new views, so remove it and grant SELECT back.
-- Safe to run more than once. It changes permissions only, never data.

revoke all on
  public.public_catalog,
  public.public_product_images,
  public.public_games,
  public.public_game_images,
  public.public_portfolio,
  public.public_repair_board,
  public.public_software_board
from anon, authenticated;

grant select on
  public.public_catalog,
  public.public_product_images,
  public.public_games,
  public.public_game_images,
  public.public_portfolio
to anon, authenticated;

-- Internal rate-limit helper: only the tracking/warranty functions should call it.
revoke execute on function public.allow_tracking_lookup(text) from anon, authenticated;
