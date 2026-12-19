-- P5.1: sign-up trigger, name rules and RLS. Run with `supabase test db`.
begin;
select plan(24);

-- Two players sign up (as auth would). The trigger gives each a guest profile.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.test');

select is(
  (select count(*)::int from public.profiles),
  2,
  'sign-up creates a profile'
);
select matches(
  (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  '^Guest-[0-9A-F]{4}$',
  'a new profile is named Guest-XXXX'
);
select is(
  (select count(distinct lower(display_name))::int from public.profiles),
  2,
  'guest names are unique'
);

-- Server-written rows to read back (the test runs as postgres, like the service role).
insert into public.matches (id, mode, seed) values
  ('33333333-3333-3333-3333-333333333333', 'quick', 42);
insert into public.match_players (match_id, side, user_id, animal, score, is_winner) values
  ('33333333-3333-3333-3333-333333333333', 0, '11111111-1111-1111-1111-111111111111', 'rat', 15, true),
  ('33333333-3333-3333-3333-333333333333', 1, '22222222-2222-2222-2222-222222222222', 'ox', 9, false);
insert into public.match_replays (match_id, input_log) values
  ('33333333-3333-3333-3333-333333333333', '\x00ff');
insert into public.ratings (user_id) values ('11111111-1111-1111-1111-111111111111');

-- Anonymous visitor: reads everything, writes nothing.
set local role anon;

select is((select count(*)::int from public.profiles), 2, 'anon reads profiles');
select is((select count(*)::int from public.match_players), 2, 'anon reads match players');
select is((select count(*)::int from public.match_replays), 1, 'anon reads replays');
select is((select rating from public.ratings), 1500::double precision, 'anon reads ratings');
select throws_ok(
  $$update public.profiles set display_name = 'hacker' $$,
  '42501', null, 'anon cannot rename anyone'
);
select throws_ok(
  $$insert into public.matches (mode, seed) values ('quick', 1)$$,
  '42501', null, 'anon cannot write matches'
);

-- Signed-in player alice.
set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select lives_ok(
  $$update public.profiles set display_name = 'Alice_01'
    where id = '11111111-1111-1111-1111-111111111111'$$,
  'a player renames themselves'
);
select is(
  (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'Alice_01',
  'the new name is saved'
);
update public.profiles set display_name = 'NotBob'
where id = '22222222-2222-2222-2222-222222222222';
select isnt(
  (select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'NotBob',
  'a player cannot rename someone else'
);
select throws_ok(
  $$update public.profiles set display_name = 'ab'
    where id = '11111111-1111-1111-1111-111111111111'$$,
  '23514', null, 'names shorter than 3 are rejected'
);
select throws_ok(
  $$update public.profiles set display_name = 'abcdefghijklmnopq'
    where id = '11111111-1111-1111-1111-111111111111'$$,
  '23514', null, 'names longer than 16 are rejected'
);
select throws_ok(
  $$update public.profiles set display_name = 'bad name!'
    where id = '11111111-1111-1111-1111-111111111111'$$,
  '23514', null, 'names outside [A-Za-z0-9_] are rejected'
);
select throws_ok(
  $$update public.profiles set id = '22222222-2222-2222-2222-222222222222'
    where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'a player can only change the name column'
);
select throws_ok(
  $$insert into public.profiles (id, display_name)
    values ('44444444-4444-4444-4444-444444444444', 'Ghost')$$,
  '42501', null, 'a player cannot create profiles'
);
select throws_ok(
  $$insert into public.matches (mode, seed) values ('ranked', 1)$$,
  '42501', null, 'a player cannot write matches'
);
select throws_ok(
  $$update public.match_players set score = 99$$,
  '42501', null, 'a player cannot change match results'
);
select throws_ok(
  $$delete from public.match_replays$$,
  '42501', null, 'a player cannot delete replays'
);
select throws_ok(
  $$update public.ratings set rating = 3000$$,
  '42501', null, 'a player cannot change ratings'
);

-- Bob takes a name differing only in case from Alice's.
set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

select throws_ok(
  $$update public.profiles set display_name = 'alice_01'
    where id = '22222222-2222-2222-2222-222222222222'$$,
  '23505', null, 'names are unique regardless of case'
);

-- The game server writes with the service role.
set local role service_role;

select lives_ok(
  $$insert into public.matches (mode, seed) values ('ranked', 7)$$,
  'the server writes matches'
);
select lives_ok(
  $$update public.ratings set rating = 1520
    where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'the server writes ratings'
);

select * from finish();
rollback;
