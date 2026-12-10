-- Gmail connection per agent. Refresh tokens are only ever read on the server
-- with the service role key: no RLS policies are granted to signed-in users.

create table if not exists public.gmail_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  email text not null,
  refresh_token text not null,
  last_synced_at timestamptz,
  last_error text,
  connected_at timestamptz not null default now()
);
alter table public.gmail_accounts enable row level security;
revoke all on public.gmail_accounts from anon, authenticated;

-- Lets an agent see whether their own Gmail is connected, without exposing the token.
create or replace function public.my_gmail_status()
returns table (email text, last_synced_at timestamptz, last_error text)
language sql stable security definer set search_path = public as $$
  select email, last_synced_at, last_error from gmail_accounts where user_id = auth.uid();
$$;
grant execute on function public.my_gmail_status() to authenticated;

alter table public.activities add column if not exists thread_id text;
alter table public.activities add column if not exists from_address text;
alter table public.activities add column if not exists to_address text;
