-- A website checkout that was never paid is not an order, so it must not write a "Kitchen" cost expense.
-- When it is paid the status changes and the orders trigger writes the cost then.
do $$ declare d text := pg_get_functiondef('public.sync_order_cost_expense(uuid)'::regprocedure);
begin
  if position('pending_whatsapp_confirmation' in d) = 0 then
    d := replace(d, 'or v_o.deleted_at is not null', E'or v_o.deleted_at is not null\n         or (v_o.source = ''website'' and v_o.status = ''pending_whatsapp_confirmation'' and v_o.payment_status = ''unpaid'')');
    if position('pending_whatsapp_confirmation' in d) = 0 then raise exception 'function text not matched'; end if;
    execute d;
  end if;
end $$;
select sync_order_cost_expense(id) from orders where source = 'website' and status = 'pending_whatsapp_confirmation' and payment_status = 'unpaid' and deleted_at is null;
