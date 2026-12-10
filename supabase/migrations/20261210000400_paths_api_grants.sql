-- The Guildhouse · App 0.1 · paths (specialisation): API grants
--
-- Same rules as 20261208000400_api_grants.sql: only signed-in players may call the game API,
-- and nobody may call the private helpers. Replaced functions kept their grants; these are the
-- new ones.

revoke execute on all functions in schema game_private from public;

revoke execute on function public.create_character(text, jsonb, text, text) from public, anon;
revoke execute on function public.choose_path(text, text) from public, anon;

grant execute on function public.create_character(text, jsonb, text, text) to authenticated;
grant execute on function public.choose_path(text, text) to authenticated;
