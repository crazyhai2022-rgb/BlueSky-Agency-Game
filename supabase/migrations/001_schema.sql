-- 001: tables, constraints, indexes. Safe for an EMPTY project; never drops anything.
create schema if not exists private;
revoke all on schema private from public;
-- New functions are NOT callable from the API unless explicitly granted.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  user_id text not null unique check (user_id ~ '^[a-z0-9_]{4,20}$' and user_id ~ '[a-z]'),
  country_code text not null check (country_code ~ '^\+[0-9]{1,4}$'),
  mobile text not null check (mobile ~ '^[0-9]{6,15}$'),
  mobile_verified boolean not null default false,
  avatar_url text check (avatar_url is null or (avatar_url ~ '^https://' and length(avatar_url) < 600)),
  status text not null default 'active' check (status in ('active','suspended')),
  points integer not null default 0 check (points >= 0),
  language text not null default 'en' check (language in ('en','hi')),
  must_change_password boolean not null default false,
  terms_accepted_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  unique (country_code, mobile)
);
create index on public.profiles (created_at desc);
create index on public.profiles (last_seen_at desc);
create index on public.profiles (mobile);

create table public.user_roles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role text not null check (role in ('super_admin','admin','support')),
  assigned_by uuid,
  created_at timestamptz not null default now()
);
create table public.role_permissions (
  role text not null check (role in ('admin','support')),
  permission text not null check (permission in ('dashboard','users.view','users.manage','points.manage','games.manage','content.manage','settings.manage','support.manage','reports.view','logs.view','api.manage')),
  primary key (role, permission)
);

create table public.site_settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create table public.banners (
  id uuid primary key default gen_random_uuid(),
  title text not null default '' check (length(title) <= 120),
  subtitle text not null default '' check (length(subtitle) <= 240),
  image_url text, link_url text check (link_url is null or link_url ~ '^(https://|/)'),
  sort integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 120),
  body text not null default '' check (length(body) <= 2000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.legal_pages (
  slug text primary key check (slug ~ '^[a-z0-9-]{2,40}$'),
  title text not null,
  content text not null default '',
  published boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.legal_drafts (
  slug text primary key references public.legal_pages(slug) on delete cascade,
  title text not null,
  content text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table public.game_categories (
  slug text primary key check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null, sort integer not null default 0
);
create table public.games (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (length(name) between 1 and 60),
  engine text not null check (engine in ('spin','dragon_tiger','ludo','teen_patti','tictactoe','memory')),
  category text references public.game_categories(slug) on update cascade on delete set null,
  description text not null default '', instructions text not null default '', rules text not null default '',
  logo_url text, thumbnail_url text, banner_url text,
  status text not null default 'active' check (status in ('active','disabled','maintenance')),
  visible boolean not null default true,
  sort integer not null default 0,
  trending boolean not null default false,
  popular boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  active_skin_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.game_drafts (
  game_id uuid primary key references public.games(id) on delete cascade,
  data jsonb not null, updated_by uuid, updated_at timestamptz not null default now()
);
create table public.game_skins (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  assets jsonb not null default '{}'::jsonb,
  colors jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.game_skins (game_id);
alter table public.games add constraint games_active_skin_fk foreign key (active_skin_id) references public.game_skins(id) on delete set null;
create table public.game_skin_history (
  id bigint generated always as identity primary key,
  skin_id uuid not null references public.game_skins(id) on delete cascade,
  version integer not null, snapshot jsonb not null,
  changed_by uuid, changed_at timestamptz not null default now()
);
create index on public.game_skin_history (skin_id, version desc);
create table public.demo_patterns (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  label text not null check (length(label) between 1 and 100),
  data jsonb not null,
  note text not null default 'DEMO / TEST DATA - not a real result',
  created_at timestamptz not null default now(),
  unique (game_id, label)
);

-- Live rounds. Result columns stay NULL until the round has ended.
create table public.game_rounds (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games(id) on delete restrict,
  round_no bigint not null,
  starts_at timestamptz not null, ends_at timestamptz not null,
  config jsonb not null,
  seed_hash text not null,
  result jsonb, server_seed text, published_at timestamptz,
  unique (game_id, round_no), check (ends_at > starts_at)
);
create index on public.game_rounds (game_id, published_at desc);
create table private.round_seeds (
  round_id bigint primary key references public.game_rounds(id) on delete cascade,
  seed text not null
);
create table public.round_picks (
  round_id bigint not null references public.game_rounds(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  pick text not null check (length(pick) <= 20),
  created_at timestamptz not null default now(),
  primary key (round_id, user_id)
);
create index on public.round_picks (user_id, created_at desc);
create table public.game_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id uuid references public.games(id) on delete set null,
  game_name text not null,
  round_id bigint,
  outcome text not null check (outcome in ('win','loss','draw','played')),
  details jsonb not null default '{}'::jsonb,
  verified boolean not null default false,
  points_awarded integer not null default 0,
  created_at timestamptz not null default now()
);
create index on public.game_history (user_id, created_at desc);
create index on public.game_history (created_at desc);
create table private.teen_patti_hands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id uuid not null references public.games(id) on delete cascade,
  deck integer[] not null, bots integer not null,
  finished boolean not null default false,
  created_at timestamptz not null default now()
);
create index on private.teen_patti_hands (user_id, created_at desc);

create table public.points_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta integer not null, balance_after integer not null,
  kind text not null check (kind in ('signup','game','admin')),
  reason text not null, admin_id uuid,
  created_at timestamptz not null default now()
);
create index on public.points_ledger (user_id, created_at desc);
create index on public.points_ledger (created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade, -- null = everyone
  title text not null check (length(title) between 1 and 120),
  body text not null default '' check (length(body) <= 2000),
  created_by uuid,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
create table public.notification_reads (
  notification_id uuid not null references public.notifications(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, user_id)
);
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('T-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))),
  user_id uuid references public.profiles(id) on delete cascade,
  contact text not null default '',
  kind text not null default 'general' check (kind in ('general','password_reset')),
  subject text not null check (length(subject) between 1 and 120),
  message text not null check (length(message) between 1 and 2000),
  status text not null default 'open' check (status in ('open','in_progress','closed')),
  reply text check (reply is null or length(reply) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.support_tickets (status, created_at desc);
create table public.admin_events (
  id bigint generated always as identity primary key,
  type text not null, ref text not null, message text not null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz, reviewed_by uuid,
  unique (type, ref)
);
create index on public.admin_events (created_at desc);

create table public.api_configs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  provider text not null default '',
  purpose text not null default 'other' check (purpose in ('sms','content','notification','auth','other')),
  base_url text not null check (base_url ~ '^https://'),
  docs_url text check (docs_url is null or docs_url ~ '^https://'),
  method text not null default 'GET' check (method in ('GET','POST')),
  auth_header text not null default 'Authorization',
  auth_prefix text not null default 'Bearer ',
  body_template text,
  enabled boolean not null default false,
  key_last4 text, last_status text, last_checked_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.api_logs (
  id bigint generated always as identity primary key,
  config_id uuid references public.api_configs(id) on delete cascade,
  action text not null, status integer, ok boolean not null, duration_ms integer, error text,
  created_at timestamptz not null default now()
);
create index on public.api_logs (config_id, created_at desc);
create table public.admin_logs (
  id bigint generated always as identity primary key,
  actor uuid, action text not null, target text, details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.admin_logs (created_at desc);
create table public.login_logs (
  id bigint generated always as identity primary key,
  user_id uuid, identifier text not null, success boolean not null, reason text,
  ip text, user_agent text, created_at timestamptz not null default now()
);
create index on public.login_logs (created_at desc);
create table public.activity_logs (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete cascade,
  action text not null, details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.activity_logs (user_id, created_at desc);
create index on public.activity_logs (created_at desc);
create table public.error_logs (
  id bigint generated always as identity primary key,
  source text not null, message text not null, context jsonb not null default '{}'::jsonb,
  user_id uuid, created_at timestamptz not null default now()
);
create index on public.error_logs (created_at desc);
create table private.rate_limits (
  key text not null, window_start timestamptz not null, hits integer not null default 1,
  primary key (key, window_start)
);
create table private.otp_codes (
  id bigint generated always as identity primary key,
  mobile text not null, purpose text not null check (purpose in ('signup','reset')),
  code_hash text not null, expires_at timestamptz not null,
  attempts integer not null default 0, consumed boolean not null default false,
  created_at timestamptz not null default now()
);
create index on private.otp_codes (mobile, purpose, created_at desc);
create table private.api_secret_refs (
  config_id uuid primary key references public.api_configs(id) on delete cascade,
  secret_id uuid not null
);
