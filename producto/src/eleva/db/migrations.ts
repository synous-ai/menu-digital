/**
 * Versioned, transactional Eleva migrations applied after Comanda's base
 * schema (src/lib/schema.ts). Each one runs once, inside BEGIN/COMMIT, and is
 * recorded in schema_migrations. Never drop tables to change a schema.
 *
 * Requires PostgreSQL 15+ (ON DELETE SET NULL (column) on composite keys).
 */
export type Migration = { id: string; sql: string };

export const MIGRATIONS: Migration[] = [
  {
    id: "2026-12-17-001-tenancy",
    sql: `
create table if not exists platform_roles (
  user_id    uuid primary key references users(id) on delete cascade,
  role       text not null check (role in ('operator', 'support')),
  granted_by text not null default '',
  granted_at timestamptz not null default now()
);

create table if not exists business_memberships (
  business_id uuid not null references businesses(id) on delete cascade,
  user_id     uuid not null references users(id) on delete cascade,
  role        text not null check (role in ('owner', 'editor')),
  created_at  timestamptz not null default now(),
  primary key (business_id, user_id)
);
-- One current owner per business during the pilot.
create unique index if not exists business_memberships_one_owner on business_memberships (business_id) where role = 'owner';
create index if not exists business_memberships_user_idx on business_memberships (user_id);

-- Copy current owners into memberships, then check the counts before touching owner_id.
insert into business_memberships (business_id, user_id, role)
  select id, owner_id, 'owner' from businesses where owner_id is not null
  on conflict do nothing;
do $$
begin
  if (select count(*) from businesses where owner_id is not null)
     <> (select count(*) from business_memberships m join businesses b on b.id = m.business_id and b.owner_id = m.user_id where m.role = 'owner') then
    raise exception 'owner backfill mismatch';
  end if;
end $$;

-- owner_id stays transitionally (kept in sync with the owner membership in the same transaction).
-- Removing a user never deletes the menu: no more UNIQUE nor ON DELETE CASCADE from users.
alter table businesses drop constraint if exists businesses_owner_id_key;
alter table businesses drop constraint if exists businesses_owner_id_fkey;
alter table businesses alter column owner_id drop not null;
alter table businesses add constraint businesses_owner_id_fkey foreign key (owner_id) references users(id) on delete set null;
`,
  },
  {
    id: "2026-12-17-002-business-profile",
    sql: `
alter table businesses add column if not exists status text not null default 'draft';
alter table businesses add constraint businesses_status_check check (status in ('draft', 'demo', 'live', 'suspended', 'archived'));
-- Comanda businesses that existed before Eleva stay private until someone publishes them on purpose.
alter table businesses add column if not exists locale text not null default 'es-AR';
alter table businesses alter column currency set default 'ARS';
alter table businesses alter column timezone set default 'America/Argentina/Buenos_Aires';
alter table businesses add column if not exists whatsapp_verified boolean not null default false;
alter table businesses add column if not exists ordering_enabled boolean not null default false;
alter table businesses add column if not exists profile  jsonb not null default '{}';
alter table businesses add column if not exists theme    jsonb not null default '{}';
alter table businesses add column if not exists pickup   jsonb not null default '{}';
alter table businesses add column if not exists discount jsonb;
alter table businesses add column if not exists featured jsonb not null default '[]';
-- Bumped on every draft change; carts and favorites are keyed by it.
alter table businesses add column if not exists draft_version integer not null default 1;
alter table businesses add column if not exists published_revision_id uuid;
alter table businesses add column if not exists updated_at timestamptz not null default now();
`,
  },
  {
    id: "2026-12-17-003-catalog",
    sql: `
-- Same-business references, enforced by the database.
alter table categories add constraint categories_business_id_id_key unique (business_id, id);
alter table images add constraint images_business_id_id_key unique (business_id, id);
alter table categories add column if not exists icon text not null default 'LayoutGrid';
alter table categories add column if not exists visible boolean not null default true;

alter table images add column if not exists source_sha256 text;
alter table images add column if not exists width  integer;
alter table images add column if not exists height integer;
alter table images add column if not exists thumb_bytes bytea;
alter table images add column if not exists thumb_mime  text;
create unique index if not exists images_business_source_idx on images (business_id, source_sha256) where source_sha256 is not null;

alter table products drop constraint if exists products_category_id_fkey;
alter table products add constraint products_category_same_business
  foreign key (business_id, category_id) references categories(business_id, id) on delete cascade;
alter table products drop constraint if exists products_image_id_fkey;
alter table products add constraint products_image_same_business
  foreign key (business_id, image_id) references images(business_id, id) on delete set null (image_id);
alter table businesses add constraint businesses_logo_same_business
  foreign key (id, logo_image_id) references images(business_id, id) on delete set null (logo_image_id);

alter table products add column if not exists external_source text;
alter table products add column if not exists external_id     text;
alter table products add column if not exists price_mode      text not null default 'fixed';
alter table products add column if not exists presentation    text;
alter table products add column if not exists group_key       text;
alter table products add column if not exists by_request      boolean not null default false;
alter table products add column if not exists lead_time_hours integer check (lead_time_hours is null or lead_time_hours between 1 and 720);
alter table products add column if not exists image_focus     integer not null default 58 check (image_focus between 0 and 100);
alter table products add column if not exists note            text;
alter table products add column if not exists review          jsonb not null default '[]';
-- Fields the owner changed by hand; a later import never overwrites them silently.
alter table products add column if not exists owner_edited    jsonb not null default '[]';
-- Values written by the last import, to detect what changed at the source.
alter table products add column if not exists import_values   jsonb;
alter table products add column if not exists version         integer not null default 1;
alter table products add column if not exists updated_at      timestamptz not null default now();
alter table products add column if not exists updated_by      uuid references users(id) on delete set null;
alter table products add column if not exists archived_at     timestamptz;

-- Price: fixed requires a positive amount, quote requires NULL. Unknown prices never become zero.
alter table products alter column price_cents drop not null;
alter table products drop constraint if exists products_price_cents_check;
update products
   set price_mode = 'quote', price_cents = null, review = review || '["legacy_zero_price"]'::jsonb
 where price_cents = 0;
alter table products add constraint products_price_mode_check check (
  (price_mode = 'fixed' and price_cents is not null and price_cents > 0)
  or (price_mode = 'quote' and price_cents is null));
create unique index if not exists products_external_idx
  on products (business_id, external_source, external_id) where external_id is not null;

create table if not exists catalog_revisions (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  number      integer not null,
  kind        text not null check (kind in ('publish', 'restore')),
  snapshot    jsonb not null,
  image_ids   uuid[] not null default '{}',
  author_id   uuid references users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (business_id, number),
  unique (business_id, id)
);
create or replace function catalog_revisions_immutable() returns trigger language plpgsql as $$
begin
  raise exception 'catalog revisions are immutable';
end $$;
drop trigger if exists catalog_revisions_no_update on catalog_revisions;
create trigger catalog_revisions_no_update before update on catalog_revisions
  for each row execute function catalog_revisions_immutable();
alter table businesses add constraint businesses_published_revision_fkey
  foreign key (id, published_revision_id) references catalog_revisions(business_id, id) on delete set null (published_revision_id);
`,
  },
  {
    id: "2026-12-17-004-operations",
    sql: `
create table if not exists preview_links (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  purpose     text not null check (purpose in ('demo')),
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  revoked_at  timestamptz,
  created_by  uuid references users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create table if not exists invitations (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  email       text not null,
  role        text not null check (role in ('owner', 'editor')),
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  consumed_at timestamptz,
  revoked_at  timestamptz,
  created_by  uuid references users(id) on delete set null,
  created_at  timestamptz not null default now()
);
-- Private sales follow-up. Never exposed to the shop or the buyer.
create table if not exists leads (
  business_id    uuid primary key references businesses(id) on delete cascade,
  stage          text not null default 'contacto'
                 check (stage in ('contacto', 'respondio', 'demo_lista', 'demo_enviada', 'seguimiento', 'cliente', 'archivado')),
  instagram      text not null default '',
  city           text not null default '',
  responsible    text not null default '',
  private_note   text not null default '',
  next_action_on date,
  updated_at     timestamptz not null default now()
);
create table if not exists import_runs (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  source      text not null,
  file_sha256 text not null,
  dry_run     boolean not null,
  summary     jsonb not null,
  actor       text not null,
  created_at  timestamptz not null default now()
);
create table if not exists audit_log (
  id          bigserial primary key,
  business_id uuid references businesses(id) on delete set null,
  actor_id    uuid references users(id) on delete set null,
  actor_label text not null default '',
  action      text not null,
  object_type text not null default '',
  object_id   text not null default '',
  detail      jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index if not exists audit_log_business_idx on audit_log (business_id, created_at desc);
create table if not exists support_grants (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  granted_to  uuid not null references users(id) on delete cascade,
  granted_by  uuid references users(id) on delete set null,
  reason      text not null,
  scope       text not null default 'catalog',
  expires_at  timestamptz not null,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now()
);
-- Inquiry intent counters, separate from confirmed orders. No buyer data.
create table if not exists inquiry_events (
  business_id uuid not null references businesses(id) on delete cascade,
  day         date not null,
  kind        text not null check (kind in ('inquiry_prepared', 'chat_opened')),
  count       integer not null default 0,
  primary key (business_id, day, kind)
);
`,
  },
];

export type MigrationExec = (sql: string) => Promise<void>;
export type MigrationQuery = <T>(sql: string, params?: unknown[]) => Promise<T[]>;

/** Applies pending migrations, each one in its own transaction. Returns the ids applied now. */
/** Advisory lock key shared by every Eleva instance that runs migrations. */
const MIGRATION_LOCK = 72_430_001;

export async function runMigrations(exec: MigrationExec, query: MigrationQuery): Promise<string[]> {
  await exec(`create table if not exists schema_migrations (id text primary key, applied_at timestamptz not null default now())`);
  const done = new Set((await query<{ id: string }>("select id from schema_migrations")).map((row) => row.id));
  const applied: string[] = [];
  for (const migration of MIGRATIONS) {
    if (done.has(migration.id)) continue;
    try {
      // One multi-statement string with no BEGIN runs as a single implicit transaction: on error the whole
      // migration rolls back and the pooled connection is left clean. The advisory lock lives until that
      // transaction ends, so two instances starting together (serverless cold starts) never interleave.
      await exec(`select pg_advisory_xact_lock(${MIGRATION_LOCK});\n${migration.sql}\ninsert into schema_migrations (id) values ('${migration.id}');`);
    } catch (error) {
      // The other instance may have applied it while this one waited for the lock.
      const now = await query<{ id: string }>("select id from schema_migrations where id = $1", [migration.id]);
      if (now.length) continue;
      throw new Error(`Migration ${migration.id} failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    applied.push(migration.id);
  }
  return applied;
}
