-- Team Durrani CRM: core schema
-- Privacy model: every client has exactly one owner. Owners can share with teammates
-- at 'view' or 'collaborate' access. Ownership never changes when a lead is shared.
-- Red flag: status = 'active' and no logged engagement for 48 hours.

create extension if not exists "pgcrypto";

-- ---------- Profiles (one per agent) ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null unique,
  phone text,
  title text,
  bio text,
  avatar_url text,
  role text not null default 'agent' check (role in ('agent','admin')),
  created_at timestamptz not null default now()
);

-- Create a profile automatically when someone signs in for the first time.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
          new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------- Clients ----------
create type client_status as enum ('active','nurture','closed','lost');
create type property_kind as enum ('industrial','office','retail','medical','investment','land','mixed_use','other');
create type deal_kind as enum ('lease','buy','sell','sublease');

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) default auth.uid(),
  name text not null,
  company text,
  email text,
  phone text,
  status client_status not null default 'active',
  property_type property_kind,
  deal_type deal_kind,
  min_sf integer,
  max_sf integer,
  budget_min numeric,
  budget_max numeric,
  budget_unit text check (budget_unit in ('total','psf_net','psf_gross')),
  areas text[] not null default '{}',
  requirements text,
  notes text,
  -- CASL: express consent is required before marketing emails and texts.
  casl_consent boolean not null default false,
  casl_consent_at timestamptz,
  casl_consent_source text,
  last_engaged_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clients_owner_idx on public.clients(owner_id);
create index clients_flag_idx on public.clients(status, last_engaged_at);

-- ---------- Sharing ----------
create table public.client_shares (
  client_id uuid not null references public.clients(id) on delete cascade,
  agent_id uuid not null references public.profiles(id) on delete cascade,
  access text not null default 'collaborate' check (access in ('view','collaborate')),
  shared_by uuid not null references public.profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (client_id, agent_id)
);
create index client_shares_agent_idx on public.client_shares(agent_id);

-- ---------- Activities (timeline) ----------
create type activity_kind as enum ('call','email','text','meeting','note','property_sent','showing');

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  agent_id uuid not null references public.profiles(id) default auth.uid(),
  kind activity_kind not null,
  direction text check (direction in ('inbound','outbound')),
  subject text,
  body text,
  external_id text,           -- Gmail message id, Twilio SID, etc.
  counts_as_engagement boolean not null default true,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index activities_client_idx on public.activities(client_id, occurred_at desc);
create unique index activities_external_idx on public.activities(external_id) where external_id is not null;

-- ---------- Properties ----------
create type property_source as enum ('mls','website','off_market','manual');

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) default auth.uid(),
  source property_source not null default 'manual',
  source_url text,
  address text not null,
  city text,
  property_type property_kind,
  deal_type deal_kind,
  size_sf integer,
  price numeric,
  price_unit text check (price_unit in ('total','psf_net','psf_gross')),
  zoning text,
  description text,
  status text not null default 'available' check (status in ('available','pending','off_market','sold','leased')),
  created_at timestamptz not null default now()
);

-- ---------- Access helpers ----------
create function public.is_owner(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from clients where id = cid and owner_id = auth.uid());
$$;

create function public.can_view_client(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from clients where id = cid and owner_id = auth.uid())
      or exists (select 1 from client_shares where client_id = cid and agent_id = auth.uid());
$$;

create function public.can_edit_client(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from clients where id = cid and owner_id = auth.uid())
      or exists (select 1 from client_shares where client_id = cid and agent_id = auth.uid() and access = 'collaborate');
$$;

-- Ownership is permanent: nobody can move a client to another owner through the app.
create function public.protect_owner() returns trigger language plpgsql as $$
begin
  if new.owner_id <> old.owner_id then
    raise exception 'Client ownership cannot be changed';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger clients_protect_owner before update on public.clients
for each row execute function public.protect_owner();

-- Logging an engagement clears the red flag.
create function public.bump_engagement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.counts_as_engagement then
    update clients set last_engaged_at = greatest(last_engaged_at, new.occurred_at)
    where id = new.client_id;
  end if;
  return new;
end $$;
create trigger activities_bump after insert on public.activities
for each row execute function public.bump_engagement();

-- ---------- Row level security ----------
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.client_shares enable row level security;
alter table public.activities enable row level security;
alter table public.properties enable row level security;

-- Team directory is visible to every signed-in agent; each agent edits only their own profile.
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid() and role = (select role from profiles where id = auth.uid()));

create policy clients_read on public.clients for select to authenticated using (public.can_view_client(id));
create policy clients_insert on public.clients for insert to authenticated with check (owner_id = auth.uid());
create policy clients_update on public.clients for update to authenticated
  using (public.can_edit_client(id)) with check (public.can_edit_client(id));
create policy clients_delete on public.clients for delete to authenticated using (owner_id = auth.uid());

-- Only the owner shares or unshares; shared agents can see their own share row.
create policy shares_read on public.client_shares for select to authenticated
  using (agent_id = auth.uid() or public.is_owner(client_id));
create policy shares_insert on public.client_shares for insert to authenticated
  with check (public.is_owner(client_id) and shared_by = auth.uid() and agent_id <> auth.uid());
create policy shares_update on public.client_shares for update to authenticated
  using (public.is_owner(client_id)) with check (public.is_owner(client_id));
create policy shares_delete on public.client_shares for delete to authenticated using (public.is_owner(client_id));

create policy activities_read on public.activities for select to authenticated using (public.can_view_client(client_id));
create policy activities_insert on public.activities for insert to authenticated
  with check (agent_id = auth.uid() and public.can_edit_client(client_id));

create policy properties_read on public.properties for select to authenticated using (true);
create policy properties_insert on public.properties for insert to authenticated with check (created_by = auth.uid());
create policy properties_update on public.properties for update to authenticated using (created_by = auth.uid());
create policy properties_delete on public.properties for delete to authenticated using (created_by = auth.uid());

-- ---------- Views ----------
-- Client list for the signed-in agent, red-flagged first, then longest without contact.
create view public.my_clients with (security_invoker = true) as
select c.*,
       (c.status = 'active' and c.last_engaged_at < now() - interval '48 hours') as is_flagged,
       (c.owner_id = auth.uid()) as is_mine,
       p.full_name as owner_name,
       s.access as my_access,
       (select count(*) from client_shares cs where cs.client_id = c.id) as share_count
from clients c
join profiles p on p.id = c.owner_id
left join client_shares s on s.client_id = c.id and s.agent_id = auth.uid();

-- Properties that fit a client's criteria (type, deal, size within 15%, budget within 10%).
create function public.matching_properties(cid uuid)
returns setof public.properties
language sql stable set search_path = public as $$
  select p.* from properties p, clients c
  where c.id = cid and p.status = 'available'
    and (c.property_type is null or p.property_type = c.property_type)
    and (c.deal_type is null or p.deal_type is null or p.deal_type = c.deal_type
         or (c.deal_type = 'lease' and p.deal_type = 'sublease'))
    and (c.min_sf is null or p.size_sf is null or p.size_sf >= c.min_sf * 0.85)
    and (c.max_sf is null or p.size_sf is null or p.size_sf <= c.max_sf * 1.15)
    and (c.budget_max is null or p.price is null or p.price_unit is distinct from c.budget_unit
         or p.price <= c.budget_max * 1.10)
    and (cardinality(c.areas) = 0 or p.city is null
         or exists (select 1 from unnest(c.areas) a where p.city ilike '%' || a || '%' or a ilike '%' || p.city || '%'))
  order by p.created_at desc;
$$;
