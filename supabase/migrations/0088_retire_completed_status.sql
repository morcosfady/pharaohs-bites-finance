-- "Completed" is retired: Confirmed is the final status once the customer has paid.
-- 1) Delivery mileage now logs when an order is confirmed (it used to wait for completed).
create or replace function sync_delivery_mileage(p_order_id uuid) returns void language plpgsql security definer set search_path = public as $fn$
declare o orders%rowtype; s mileage_settings%rowtype; v_miles numeric; v_day date;
begin
  select * into o from orders where id = p_order_id;
  if not found then return; end if;
  select * into s from mileage_settings limit 1;
  if o.status in ('cancelled', 'refunded') or o.deleted_at is not null or is_test_order_name(o.customer_name) then
    update mileage_logs set deleted_at = now(), deleted_by_system = true
     where order_id = p_order_id and auto and deleted_at is null;
    return;
  end if;
  if o.status not in ('confirmed', 'completed') or o.delivery_method <> 'delivery' or coalesce(o.delivery_miles, 0) <= 0 then return; end if;
  v_miles := round(o.delivery_miles * case when s.delivery_round_trip then 2 else 1 end, 1);
  v_day := (coalesce(o.completed_at, o.requested_at, o.confirmed_at, now()) at time zone 'America/Chicago')::date;
  insert into mileage_logs (trip_date, kind, purpose, from_label, to_label, miles, order_id, vehicle, notes, estimated, auto)
  values (v_day, 'delivery', 'Delivery ' || o.order_number, 'Kitchen',
          coalesce(nullif(o.address_city, ''), 'Customer') || ' (order ' || o.order_number || ')',
          v_miles, p_order_id, s.vehicle,
          case when s.delivery_round_trip then 'Round trip. ' else '' end ||
          'Miles come from the delivery quote (straight line x 1.3), not an odometer. Ask accountant if an estimate is acceptable.',
          true, true)
  on conflict (order_id) where order_id is not null do nothing;
  update mileage_logs set deleted_at = null, deleted_by_system = false
   where order_id = p_order_id and auto and deleted_by_system;
end $fn$;
revoke all on function sync_delivery_mileage(uuid) from public, anon, authenticated;

-- 2) Move the existing completed orders to confirmed.
update orders set status = 'confirmed' where status = 'completed';
