-- P5.2: guests keep their random Guest-XXXX name. Only signed-in (Google / Discord) accounts
-- choose a name, so throwaway anonymous accounts can't squat names.

drop policy "players rename themselves" on public.profiles;

create policy "signed-in players rename themselves" on public.profiles
for update to authenticated
using (
  id = (select auth.uid())
  and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false)
)
with check (id = (select auth.uid()));
