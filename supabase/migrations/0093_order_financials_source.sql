-- order_financials also carries orders.source, so the dashboard can leave out website checkouts that were
-- started and never paid (see src/lib/unfinished.ts). The column is appended at the end of the view.
do $$ declare d text := rtrim(trim(pg_get_viewdef('order_financials'::regclass)), ';');
begin
  if position('o.source' in d) = 0 then
    d := regexp_replace(d, 'o\.delivery_fee\s+FROM \(\(orders o', E'o.delivery_fee,\n    o.source\n   FROM ((orders o');
    if position('o.source' in d) = 0 then raise exception 'view text not matched'; end if;
    execute 'create or replace view order_financials with (security_invoker = on) as ' || d;
  end if;
end $$;
