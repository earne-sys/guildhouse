-- The Guildhouse · App 0.1 · titles: API grants
--
-- Same rules as 20261208000400_api_grants.sql. Replaced functions kept their grants.

revoke execute on all functions in schema game_private from public;

revoke execute on function public.set_titles_hidden(boolean) from public, anon;
grant execute on function public.set_titles_hidden(boolean) to authenticated;
