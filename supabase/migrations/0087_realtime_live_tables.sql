-- Live dashboard: publish the tables that feed Home so the app refreshes itself.
do $$
declare t text;
begin
  foreach t in array array['orders','order_items','expenses','payments','refunds','customers'] loop
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
