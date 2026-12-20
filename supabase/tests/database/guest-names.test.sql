-- P5.2: guests can't rename; once linked to Google / Discord, the same user can.
begin;
select plan(3);

insert into auth.users (id, email) values ('55555555-5555-5555-5555-555555555555', null);

set local role authenticated;
set local request.jwt.claims =
  '{"sub": "55555555-5555-5555-5555-555555555555", "role": "authenticated", "is_anonymous": true}';

update public.profiles set display_name = 'Squatter'
where id = '55555555-5555-5555-5555-555555555555';
select matches(
  (select display_name from public.profiles where id = '55555555-5555-5555-5555-555555555555'),
  '^Guest-[0-9A-F]{4}$',
  'a guest keeps the Guest-XXXX name'
);

-- After linking an identity the token says is_anonymous: false.
set local request.jwt.claims =
  '{"sub": "55555555-5555-5555-5555-555555555555", "role": "authenticated", "is_anonymous": false}';

select lives_ok(
  $$update public.profiles set display_name = 'Linked_1'
    where id = '55555555-5555-5555-5555-555555555555'$$,
  'a linked account renames itself'
);
select is(
  (select display_name from public.profiles where id = '55555555-5555-5555-5555-555555555555'),
  'Linked_1',
  'the linked account keeps its user id and gets the new name'
);

select * from finish();
rollback;
