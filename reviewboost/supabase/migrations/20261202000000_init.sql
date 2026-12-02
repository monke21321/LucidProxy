-- =============================================================================
-- ReviewBoost — initial schema
--
-- Security model
--   * Every table has Row Level Security enabled.
--   * Signed-in users can only ever see and change their own rows.
--   * Billing data (customers, subscriptions) is written only by the server
--     (service role, from the Stripe webhook). Users can read their own
--     subscription but never write it.
--   * Scan/click events are written only through resolve_review_link(), which
--     is callable by the service role only (the /q and /r redirect routes).
--   * Plan limits and Google-URL validation are enforced in the database so
--     they cannot be bypassed by calling the Supabase API directly.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Business limits per plan. Keep in sync with src/lib/plans.ts.
create or replace function public.plan_business_limit(p_plan text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_plan
    when 'starter' then 1
    when 'pro' then 3
    when 'business' then 10
    else 0
  end;
$$;

-- -----------------------------------------------------------------------------
-- Profiles (one per auth user)
-- -----------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text check (full_name is null or char_length(full_name) <= 120),
  timezone text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Only name and time zone are user-editable.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, timezone) on public.profiles to authenticated;

create or replace function public.validate_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown time zone: %', new.timezone using errcode = '22023';
  end if;
  new.full_name := nullif(btrim(new.full_name), '');
  return new;
end;
$$;

create trigger profiles_validate
  before insert or update on public.profiles
  for each row execute function public.validate_profile();

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text := coalesce(new.raw_user_meta_data ->> 'timezone', 'UTC');
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_tz) then
    v_tz := 'UTC';
  end if;

  insert into public.profiles (id, email, full_name, timezone)
  values (
    new.id,
    new.email,
    left(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 120),
    v_tz
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profile email in sync when a user changes their email.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- -----------------------------------------------------------------------------
-- Stripe customers (server only — never exposed to the browser)
-- -----------------------------------------------------------------------------

create table public.customers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

alter table public.customers enable row level security;
revoke all on public.customers from anon, authenticated;
-- No policies: only the service role (which bypasses RLS) can read or write.

-- -----------------------------------------------------------------------------
-- Subscriptions (mirrored from Stripe by the webhook)
-- -----------------------------------------------------------------------------

create table public.subscriptions (
  id text primary key, -- Stripe subscription id
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null,
  plan text check (plan in ('starter', 'pro', 'business')),
  price_id text,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  trial_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index subscriptions_user_id_idx on public.subscriptions (user_id);

alter table public.subscriptions enable row level security;

create policy "Users can read their own subscriptions"
  on public.subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;

create trigger subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- The plan currently in effect for a user, or null when they have none.
-- past_due is included so customers keep working while Stripe retries a card.
create or replace function public.active_plan(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.plan
  from public.subscriptions s
  where s.user_id = p_user_id
    and s.plan is not null
    and s.status in ('active', 'trialing', 'past_due')
  order by public.plan_business_limit(s.plan) desc, s.created_at desc
  limit 1;
$$;

revoke execute on function public.active_plan(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Businesses
-- -----------------------------------------------------------------------------

-- Short, unambiguous, URL-safe code used in QR codes and review links.
create or replace function public.generate_business_slug()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  v_slug text;
begin
  loop
    v_slug := '';
    for i in 1..8 loop
      v_slug := v_slug || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.businesses where slug = v_slug);
  end loop;
  return v_slug;
end;
$$;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug text not null unique,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  business_type text not null check (char_length(btrim(business_type)) between 1 and 60),
  location text check (location is null or char_length(location) <= 100),
  -- Only Google review destinations are allowed, so the redirect can never be
  -- abused as an open redirect to an arbitrary site.
  google_review_url text not null check (
    char_length(google_review_url) <= 2048
    and google_review_url ~* '^https://([a-z0-9-]+\.)*(google\.[a-z]{2,3}(\.[a-z]{2})?|g\.page|goo\.gl|g\.co)([/?#]|$)'
  ),
  -- Path inside the "logos" storage bucket; must live in the owner's folder.
  logo_path text check (
    logo_path is null
    or (char_length(logo_path) <= 300 and split_part(logo_path, '/', 1) = user_id::text)
  ),
  qr_fg_color text not null default '#0B1530' check (qr_fg_color ~ '^#[0-9A-Fa-f]{6}$'),
  qr_bg_color text not null default '#FFFFFF' check (qr_bg_color ~ '^#[0-9A-Fa-f]{6}$'),
  qr_include_logo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index businesses_user_id_idx on public.businesses (user_id, created_at);

alter table public.businesses enable row level security;

create policy "Users can read their own businesses"
  on public.businesses for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create businesses for themselves"
  on public.businesses for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own businesses"
  on public.businesses for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own businesses"
  on public.businesses for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Users may only write the descriptive columns. id, user_id, slug and
-- timestamps are controlled by the database.
revoke all on public.businesses from anon, authenticated;
grant select, delete on public.businesses to authenticated;
grant insert (name, business_type, location, google_review_url, logo_path, qr_fg_color, qr_bg_color, qr_include_logo)
  on public.businesses to authenticated;
grant update (name, business_type, location, google_review_url, logo_path, qr_fg_color, qr_bg_color, qr_include_logo)
  on public.businesses to authenticated;

create or replace function public.businesses_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan text;
  v_limit integer;
  v_count integer;
begin
  v_plan := public.active_plan(new.user_id);

  if tg_op = 'INSERT' then
    -- Serialise inserts per user so two concurrent requests can't both slip
    -- under the plan limit.
    perform pg_advisory_xact_lock(hashtext('businesses:' || new.user_id::text));

    v_limit := public.plan_business_limit(v_plan);
    select count(*) into v_count from public.businesses where user_id = new.user_id;

    if v_plan is null then
      raise exception 'An active subscription is required to add a business.'
        using errcode = 'P0001', hint = 'plan_required';
    elsif v_count >= v_limit then
      raise exception 'Your % plan includes up to % business%. Upgrade your plan to add more.',
        initcap(v_plan), v_limit, case when v_limit = 1 then '' else 'es' end
        using errcode = 'P0001', hint = 'plan_limit';
    end if;

    new.slug := public.generate_business_slug();
    new.created_at := now();
  else
    new.id := old.id;
    new.user_id := old.user_id;
    new.slug := old.slug;
    new.created_at := old.created_at;
  end if;

  new.name := btrim(new.name);
  new.business_type := btrim(new.business_type);
  new.location := nullif(btrim(new.location), '');
  new.google_review_url := btrim(new.google_review_url);
  new.qr_fg_color := upper(new.qr_fg_color);
  new.qr_bg_color := upper(new.qr_bg_color);

  -- Custom QR styling is a Pro/Business feature.
  if v_plan is null or v_plan not in ('pro', 'business') then
    new.qr_fg_color := '#0B1530';
    new.qr_bg_color := '#FFFFFF';
    new.qr_include_logo := false;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger businesses_before_write
  before insert or update on public.businesses
  for each row execute function public.businesses_before_write();

-- -----------------------------------------------------------------------------
-- Events (QR scans and review-link clicks)
-- -----------------------------------------------------------------------------

create table public.events (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  event_type text not null check (event_type in ('qr_scan', 'link_click')),
  device text not null default 'unknown' check (device in ('mobile', 'tablet', 'desktop', 'unknown')),
  -- Daily-rotating, salted hash used only to ignore rapid repeat hits from the
  -- same visitor. No IP addresses are stored.
  visitor_hash text check (visitor_hash is null or char_length(visitor_hash) <= 64),
  created_at timestamptz not null default now()
);

create index events_user_created_idx on public.events (user_id, created_at);
create index events_business_created_idx on public.events (business_id, created_at);
create index events_dedupe_idx on public.events (business_id, visitor_hash, created_at)
  where visitor_hash is not null;

alter table public.events enable row level security;

create policy "Users can read events for their own businesses"
  on public.events for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.events from anon, authenticated;
grant select on public.events to authenticated;

-- Resolve a public QR/link code to its Google review URL and record the visit.
-- Every visitor is sent to the same Google page: there is deliberately no
-- filtering or "gating" based on sentiment.
create or replace function public.resolve_review_link(
  p_slug text,
  p_event_type text,
  p_device text default 'unknown',
  p_visitor_hash text default null,
  p_record boolean default true
)
returns table (status text, review_url text, business_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business record;
  v_plan text;
  v_position integer;
begin
  if p_event_type not in ('qr_scan', 'link_click') then
    raise exception 'Invalid event type' using errcode = '22023';
  end if;

  if p_slug is null or lower(p_slug) !~ '^[a-z0-9]{4,32}$' then
    return query select 'not_found'::text, null::text, null::text;
    return;
  end if;

  select b.id, b.user_id, b.name, b.google_review_url, b.created_at
    into v_business
  from public.businesses b
  where b.slug = lower(p_slug);

  if not found then
    return query select 'not_found'::text, null::text, null::text;
    return;
  end if;

  -- A code is live while its owner has an active plan and the business is
  -- within the plan's limit (oldest businesses first).
  v_plan := public.active_plan(v_business.user_id);
  select count(*) into v_position
  from public.businesses b
  where b.user_id = v_business.user_id
    and (b.created_at, b.id) < (v_business.created_at, v_business.id);

  if v_plan is null or v_position >= public.plan_business_limit(v_plan) then
    return query select 'inactive'::text, null::text, v_business.name;
    return;
  end if;

  if p_record and (
    p_visitor_hash is null
    or not exists (
      select 1 from public.events e
      where e.business_id = v_business.id
        and e.event_type = p_event_type
        and e.visitor_hash = p_visitor_hash
        and e.created_at > now() - interval '30 minutes'
    )
  ) then
    insert into public.events (business_id, user_id, event_type, device, visitor_hash)
    values (
      v_business.id,
      v_business.user_id,
      p_event_type,
      case when p_device in ('mobile', 'tablet', 'desktop') then p_device else 'unknown' end,
      left(p_visitor_hash, 64)
    );
  end if;

  return query select 'ok'::text, v_business.google_review_url, v_business.name;
end;
$$;

revoke execute on function public.resolve_review_link(text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.resolve_review_link(text, text, text, text, boolean) to service_role;

-- -----------------------------------------------------------------------------
-- Analytics (security invoker: RLS applies, users only see their own data)
-- -----------------------------------------------------------------------------

-- Daily scans and clicks for the last p_days days (in the given time zone),
-- including days with zero activity.
create or replace function public.analytics_daily(
  p_days integer default 30,
  p_business_id uuid default null,
  p_tz text default 'UTC'
)
returns table (day date, qr_scans bigint, link_clicks bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      greatest(1, least(coalesce(p_days, 30), 366)) as n,
      (now() at time zone p_tz)::date as today
  ),
  days as (
    select (p.today - g)::date as day
    from params p, generate_series(0, p.n - 1) as g
  ),
  ev as (
    select (e.created_at at time zone p_tz)::date as day, e.event_type
    from public.events e, params p
    where e.user_id = (select auth.uid())
      and (p_business_id is null or e.business_id = p_business_id)
      and e.created_at >= ((p.today - (p.n - 1))::timestamp at time zone p_tz)
  )
  select
    d.day,
    count(ev.event_type) filter (where ev.event_type = 'qr_scan') as qr_scans,
    count(ev.event_type) filter (where ev.event_type = 'link_click') as link_clicks
  from days d
  left join ev on ev.day = d.day
  group by d.day
  order by d.day;
$$;

-- All-time totals.
create or replace function public.analytics_totals(p_business_id uuid default null)
returns table (qr_scans bigint, link_clicks bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    count(*) filter (where e.event_type = 'qr_scan') as qr_scans,
    count(*) filter (where e.event_type = 'link_click') as link_clicks
  from public.events e
  where e.user_id = (select auth.uid())
    and (p_business_id is null or e.business_id = p_business_id);
$$;

-- Device, weekday (ISO, 1 = Monday) and hour-of-day breakdowns.
create or replace function public.analytics_breakdown(
  p_days integer default 30,
  p_business_id uuid default null,
  p_tz text default 'UTC'
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      greatest(1, least(coalesce(p_days, 30), 366)) as n,
      (now() at time zone p_tz)::date as today
  ),
  ev as (
    select e.device, (e.created_at at time zone p_tz) as local_ts
    from public.events e, params p
    where e.user_id = (select auth.uid())
      and (p_business_id is null or e.business_id = p_business_id)
      and e.created_at >= ((p.today - (p.n - 1))::timestamp at time zone p_tz)
  )
  select jsonb_build_object(
    'devices', coalesce((
      select jsonb_object_agg(device, c)
      from (select device, count(*) as c from ev group by device) x
    ), '{}'::jsonb),
    'weekdays', coalesce((
      select jsonb_object_agg(dow, c)
      from (select extract(isodow from local_ts)::int as dow, count(*) as c from ev group by 1) x
    ), '{}'::jsonb),
    'hours', coalesce((
      select jsonb_object_agg(hr, c)
      from (select extract(hour from local_ts)::int as hr, count(*) as c from ev group by 1) x
    ), '{}'::jsonb)
  );
$$;

-- Per-business totals for the period and all time.
create or replace function public.analytics_by_business(
  p_days integer default 30,
  p_tz text default 'UTC'
)
returns table (
  business_id uuid,
  qr_scans_period bigint,
  link_clicks_period bigint,
  qr_scans_total bigint,
  link_clicks_total bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select (((now() at time zone p_tz)::date - (greatest(1, least(coalesce(p_days, 30), 366)) - 1))::timestamp
             at time zone p_tz) as since
  )
  select
    b.id,
    count(e.id) filter (where e.event_type = 'qr_scan' and e.created_at >= p.since),
    count(e.id) filter (where e.event_type = 'link_click' and e.created_at >= p.since),
    count(e.id) filter (where e.event_type = 'qr_scan'),
    count(e.id) filter (where e.event_type = 'link_click')
  from public.businesses b
  cross join params p
  left join public.events e on e.business_id = b.id
  where b.user_id = (select auth.uid())
  group by b.id, b.created_at, p.since
  order by b.created_at;
$$;

-- Daily rows per business, used for CSV export.
create or replace function public.analytics_export(
  p_days integer default 30,
  p_tz text default 'UTC'
)
returns table (day date, business_id uuid, qr_scans bigint, link_clicks bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      greatest(1, least(coalesce(p_days, 30), 366)) as n,
      (now() at time zone p_tz)::date as today
  )
  select
    (e.created_at at time zone p_tz)::date as day,
    e.business_id,
    count(*) filter (where e.event_type = 'qr_scan'),
    count(*) filter (where e.event_type = 'link_click')
  from public.events e, params p
  where e.user_id = (select auth.uid())
    and e.created_at >= ((p.today - (p.n - 1))::timestamp at time zone p_tz)
  group by 1, 2
  order by 1, 2;
$$;

revoke execute on function public.analytics_daily(integer, uuid, text) from public, anon;
revoke execute on function public.analytics_totals(uuid) from public, anon;
revoke execute on function public.analytics_breakdown(integer, uuid, text) from public, anon;
revoke execute on function public.analytics_by_business(integer, text) from public, anon;
revoke execute on function public.analytics_export(integer, text) from public, anon;
grant execute on function public.analytics_daily(integer, uuid, text) to authenticated;
grant execute on function public.analytics_totals(uuid) to authenticated;
grant execute on function public.analytics_breakdown(integer, uuid, text) to authenticated;
grant execute on function public.analytics_by_business(integer, text) to authenticated;
grant execute on function public.analytics_export(integer, text) to authenticated;

-- Internal helpers are not part of the public API.
revoke execute on function public.generate_business_slug() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_user_email_change() from public, anon, authenticated;
revoke execute on function public.businesses_before_write() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Storage: business logos
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Files live under "<user id>/..."; users can only touch their own folder.
create policy "Users can upload logos to their own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can read their own logo objects"
  on storage.objects for select to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can update their own logos"
  on storage.objects for update to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can delete their own logos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = (select auth.uid())::text);
