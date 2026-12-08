-- The Guildhouse · App 0.1 · API grants
--
-- Postgres lets everyone execute new functions by default (and Supabase
-- grants anon and authenticated too). Lock that down: only signed-in players
-- may call the game API, and nobody may call the private helpers.

revoke execute on all functions in schema game_private from public;
revoke all on schema game_private from anon, authenticated;

revoke execute on function public.get_state() from public, anon;
revoke execute on function public.create_character(text, jsonb) from public, anon;
revoke execute on function public.start_activity(text, int, int) from public, anon;
revoke execute on function public.claim_activity(uuid) from public, anon;
revoke execute on function public.equip_tool(uuid) from public, anon;
revoke execute on function public.fulfil_contract(uuid) from public, anon;
revoke execute on function public.set_aside_contract(uuid) from public, anon;
revoke execute on function public.choose_words(text) from public, anon;
revoke execute on function public.get_chronicle(bigint, int) from public, anon;

grant execute on function public.get_state() to authenticated;
grant execute on function public.create_character(text, jsonb) to authenticated;
grant execute on function public.start_activity(text, int, int) to authenticated;
grant execute on function public.claim_activity(uuid) to authenticated;
grant execute on function public.equip_tool(uuid) to authenticated;
grant execute on function public.fulfil_contract(uuid) to authenticated;
grant execute on function public.set_aside_contract(uuid) to authenticated;
grant execute on function public.choose_words(text) to authenticated;
grant execute on function public.get_chronicle(bigint, int) to authenticated;
