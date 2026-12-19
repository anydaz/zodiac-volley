-- P5.1: profiles, matches, match_players, match_replays, ratings.
-- Everything is publicly readable. Clients (anon/authenticated) may only change their own
-- profile's display_name; all other writes come from the game server's service role.

-- Profiles ------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Player-chosen: 3-16 of [A-Za-z0-9_]. Until then the sign-up trigger's Guest-XXXX.
  display_name text not null
    constraint profiles_display_name_format
    check (display_name ~ '^[A-Za-z0-9_]{3,16}$' or display_name ~ '^Guest-[0-9A-F]{4,8}$'),
  created_at timestamptz not null default now()
);

create unique index profiles_display_name_key on public.profiles (lower(display_name));

-- Runs as the table owner so the insert works from inside auth's sign-up transaction.
create function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  attempt int := 0;
begin
  loop
    attempt := attempt + 1;
    insert into public.profiles (id, display_name)
    -- 4 hex digits give 65,536 names; after a few collisions widen to 8.
    values (new.id, 'Guest-' || upper(substr(md5(gen_random_uuid()::text), 1,
      case when attempt <= 5 then 4 else 8 end)))
    on conflict do nothing;
    exit when found;
    if attempt >= 20 then
      raise exception 'could not pick a free guest name for user %', new.id;
    end if;
  end loop;
  return new;
end;
$$;

create trigger create_profile_after_sign_up
after insert on auth.users
for each row execute function public.create_profile_for_new_user();

-- Ratings (Glicko-2, written by the server after ranked matches, P5.5) ------------------------

create table public.ratings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  rating double precision not null default 1500,
  deviation double precision not null default 350,
  volatility double precision not null default 0.06,
  games_played int not null default 0,
  updated_at timestamptz not null default now()
);

create index ratings_rating_idx on public.ratings (rating desc);

-- Matches -------------------------------------------------------------------------------------

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('quick', 'private', 'ranked')),
  seed bigint not null,
  -- True when the match ended because a player left; the leaver lost.
  is_forfeit boolean not null default false,
  created_at timestamptz not null default now()
);

create index matches_created_at_idx on public.matches (created_at desc);

create table public.match_players (
  match_id uuid not null references public.matches (id) on delete cascade,
  side smallint not null check (side in (0, 1)),
  -- Null for players without an account (no-token joins) or whose account was deleted.
  user_id uuid references public.profiles (id) on delete set null,
  animal text not null,
  score smallint not null check (score >= 0),
  is_winner boolean not null,
  created_at timestamptz not null default now(),
  primary key (match_id, side)
);

create index match_players_user_id_created_at_idx
on public.match_players (user_id, created_at desc);

-- Compressed input logs (P5.4), kept out of the hot matches table.
create table public.match_replays (
  match_id uuid primary key references public.matches (id) on delete cascade,
  input_log bytea not null,
  created_at timestamptz not null default now()
);

-- Access ---------------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.ratings enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;
alter table public.match_replays enable row level security;

-- RLS denies by default; revoking the writes too makes a client write fail loudly.
revoke insert, update, delete, truncate on
  public.profiles, public.ratings, public.matches, public.match_players, public.match_replays
from anon, authenticated;

grant update (display_name) on public.profiles to authenticated;

create policy "profiles are public" on public.profiles
for select to anon, authenticated using (true);

create policy "players rename themselves" on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "ratings are public" on public.ratings
for select to anon, authenticated using (true);

create policy "matches are public" on public.matches
for select to anon, authenticated using (true);

create policy "match players are public" on public.match_players
for select to anon, authenticated using (true);

create policy "replays are public" on public.match_replays
for select to anon, authenticated using (true);
