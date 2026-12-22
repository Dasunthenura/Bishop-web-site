// Runs every migration against an in-process Postgres (PGlite) that is set up like
// a new Supabase project, then checks what the public API roles are allowed to do.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

// The platform objects the migrations rely on, including Supabase's default
// privileges: new tables, views and functions are granted to the API roles.
const SUPABASE_STUBS = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  create schema extensions; grant usage on schema extensions to anon, authenticated, service_role;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage; grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
`

const TRACKING_CODE = 'BT-0123456789ABCDEF0123456789ABCDEF01234567'
const API_ROLES = ['anon', 'authenticated']
let db

before(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } })
  await db.exec(SUPABASE_STUBS)
  const directory = new URL('../supabase/migrations/', import.meta.url)
  for (const file of (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(file, directory), 'utf8'))
  }
  await db.exec(`
    insert into public.portfolio_projects(title, is_published) values ('Sample project', true);
    insert into public.repair_jobs(customer_name, device_type, reported_issue, is_public, tracking_code_hash, tracking_code_hint)
    values ('Sample', 'Laptop', 'Sample', true, encode(extensions.digest('${TRACKING_CODE}', 'sha256'), 'hex'), 'BT-sample');
  `)
})

after(async () => { await db?.close() })

async function asRole(role, sql) {
  await db.exec(`begin; set local role ${role}`)
  try {
    return await db.query(sql)
  } finally {
    await db.exec('rollback')
  }
}

test('API roles have no write privileges on any public view', async () => {
  const { rows } = await db.query(`
    select c.relname as view, r.role, p.privilege
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    cross join (values ('anon'), ('authenticated')) as r(role)
    cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) as p(privilege)
    where c.relkind in ('v', 'm') and has_table_privilege(r.role, c.oid, p.privilege)
    order by 1, 2, 3
  `)
  assert.deepEqual(rows, [], 'revoke write access on new views (see the lock_public_views migration)')
})

test('writing through a public view is rejected and data is unchanged', async () => {
  for (const role of API_ROLES) {
    for (const sql of [
      `update public.public_portfolio set title = 'changed'`,
      `delete from public.public_portfolio`,
      `update public.public_games set title = 'changed'`,
      `insert into public.public_games(slug, title) values ('new', 'new')`,
    ]) {
      await assert.rejects(asRole(role, sql), /permission denied/, `${role}: ${sql}`)
    }
  }
  const { rows } = await db.query('select title from public.portfolio_projects')
  assert.deepEqual(rows, [{ title: 'Sample project' }])
})

test('public reads and tracking lookups still work', async () => {
  for (const role of API_ROLES) {
    for (const view of ['public_catalog', 'public_product_images', 'public_games', 'public_game_images', 'public_portfolio']) {
      await assert.doesNotReject(asRole(role, `select * from public.${view}`), `${role} reads ${view}`)
    }
    const found = await asRole(role, `select public.track_repair('${TRACKING_CODE}') ->> 'ref' as ref`)
    assert.equal(found.rows[0].ref, 'BT-sample')
    await assert.rejects(asRole(role, `select public.allow_tracking_lookup('x')`), /permission denied/)
  }
})
