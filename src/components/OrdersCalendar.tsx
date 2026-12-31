import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { addDays, addMonths, endOfMonth, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { ArrowRight, Bike, CalendarDays, ChefHat, ChevronLeft, ChevronRight, Clock, MapPin, MessageCircle, Pencil, Phone, ShoppingBag, StickyNote } from "lucide-react";
import type { Order, Product } from "../lib/types";
import { fmt, toCents, sum } from "../lib/money";
import { REVENUE_STATUSES } from "../lib/metrics";
import { ORDER_STATUSES, PAYMENT_STATUSES, cls, label } from "../lib/status";
import { deliverySlot, plainNote, timeMissing } from "../lib/slot";
import { mapsLink, waLink } from "../lib/whatsapp";
import { Badge } from "./ui";
import { TimeEditor } from "./TimeEditor";
import { CustomerName } from "./CustomerProfile";

/** Row colours for the dishes inside an order (the calendar itself does not use them). */
const DISH = [
  { from: "#BE123C", to: "#FB7185", tint: "#FFE9ED", ink: "#9F1239" },
  { from: "#C2410C", to: "#FB923C", tint: "#FFEFE0", ink: "#9A3412" },
  { from: "#A16207", to: "#EAB308", tint: "#FFF7D1", ink: "#854D0E" },
  { from: "#047857", to: "#34D399", tint: "#DDF8EA", ink: "#065F46" },
  { from: "#0E7490", to: "#22D3EE", tint: "#DBF6FB", ink: "#155E75" },
  { from: "#1D4ED8", to: "#60A5FA", tint: "#E2EDFF", ink: "#1E40AF" },
  { from: "#7E22CE", to: "#C084FC", tint: "#F3E7FF", ink: "#6B21A8" },
];
/** Calendar colours carry one meaning each (owner, 2026-12-22): blue = delivery, orange = pickup, half and half = both.
 *  Solid = still to do (today or later), pale = that day has passed, white = no orders, yellow dot = not confirmed. */
const BLUE = { solid: "#1D4ED8", pale: "#DBE6FE", ink: "#1E40AF" }, ORANGE = { solid: "#C2410C", pale: "#FEE4D3", ink: "#9A3412" };
export function dayStyle(delivery: number, pickup: number, past: boolean) {
  if (!delivery && !pickup) return undefined;
  const t = past ? "pale" : "solid", c = delivery ? BLUE : ORANGE;
  return { background: delivery && pickup ? `linear-gradient(135deg, ${BLUE[t]} 50%, ${ORANGE[t]} 50%)` : c[t], color: past ? (delivery && pickup ? "#242424" : c.ink) : "#fff" };
}
const NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DELIVERY = { from: "#1D4ED8", to: "#2563EB" }, PICKUP = { from: "#C2410C", to: "#D9480F" };
const grad = (c: { from: string; to: string }) => `linear-gradient(140deg, ${c.from}, ${c.to})`;
const key = (d: Date) => format(d, "yyyy-MM-dd");
/** "الاثنين، 4 يناير": Egyptian month names, normal digits. */
export const dayAr = (d: Date) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "long" }).format(d);

/** The day an order is FOR (delivery or pickup day), not the day it was placed. */
export function orderDay(o: Pick<Order, "requested_at" | "created_at">): string { return key(parseISO(o.requested_at ?? o.created_at)); }
const isSale = (o: Order) => REVENUE_STATUSES.includes(o.status);
/** What the customer really paid (refunds taken off), so "paid" is never the total of an order still waiting for money. */
const received = (o: Order) => toCents(o.amount_paid) - toCents(o.amount_refunded);

/** Orders by day, earliest first, without cancelled ones. */
export function groupByDay(orders: Order[]): Map<string, Order[]> {
  const m = new Map<string, Order[]>();
  for (const o of orders) { if (o.status === "cancelled") continue; const k = orderDay(o); m.set(k, [...(m.get(k) ?? []), o]); }
  for (const l of m.values()) l.sort((a, b) => (a.requested_at ?? a.created_at).localeCompare(b.requested_at ?? b.created_at));
  return m;
}

export function OrdersCalendar({ orders, products }: { orders: Order[]; products: Product[] }) {
  const today = key(new Date());
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [day, setDay] = useState(today);
  const panel = useRef<HTMLDivElement>(null);
  const tapped = useRef(false);
  const byDay = useMemo(() => groupByDay(orders), [orders]);
  const dish = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  // On a phone the details sit under the calendar: bring them into view after a tap, never on first load.
  useEffect(() => { if (tapped.current) { tapped.current = false; panel.current?.scrollIntoView?.({ behavior: "smooth", block: "start" }); } }, [day]);
  const pick = (k: string) => {
    if (k === day) panel.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    else { tapped.current = true; setDay(k); }
  };

  const days: Date[] = [];
  for (let d = startOfWeek(month); d <= endOfMonth(month) || d.getDay() !== 0; d = addDays(d, 1)) days.push(d);
  const inMonth = [...byDay].filter(([k]) => k.startsWith(format(month, "yyyy-MM"))).flatMap(([, l]) => l).filter(isSale);
  const nDelivery = inMonth.filter((o) => o.delivery_method === "delivery").length, nPickup = inMonth.length - nDelivery;
  const unconfirmed = [...byDay].filter(([k]) => k.startsWith(format(month, "yyyy-MM"))).flatMap(([, l]) => l).filter((o) => !isSale(o)).length;
  const arrow = "grid h-11 w-11 place-items-center rounded-full text-teal-900 transition hover:bg-ivory-200";

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <section className="card overflow-hidden !p-0">
        <div className="flex items-center justify-between gap-2 px-2 pt-2">
          <button className={arrow} onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"><ChevronLeft size={22} /></button>
          <h2 className="font-display text-2xl font-semibold text-teal-900">{format(month, "MMMM yyyy")}</h2>
          <button className={arrow} onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"><ChevronRight size={22} /></button>
        </div>
        <p className="px-3 pb-2 text-center text-sm text-charcoal/70"><b className="text-charcoal">{inMonth.length}</b> orders · <b className="text-charcoal">{fmt(sum(inMonth.map(received)))}</b> paid</p>

        <div className="px-2 pb-3 sm:px-4">
          <div className="grid grid-cols-7 gap-1">{NAMES.map((n) => <div key={n} className="py-1 text-center text-xs font-medium text-charcoal/60">{n}</div>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const k = key(d);
              if (!isSameMonth(d, month)) return <div key={k} />;
              const list = byDay.get(k) ?? [], sales = list.filter(isSale), open = list.length - sales.length, on = k === day;
              const del = sales.filter((o) => o.delivery_method === "delivery").length, pk = sales.length - del;
              return (
                <button key={k} onClick={() => pick(k)} aria-pressed={on}
                  aria-label={`${format(d, "EEEE, MMMM d")}, ${sales.length ? [del && `${del} delivery`, pk && `${pk} pickup`].filter(Boolean).join(", ") : "no orders"}${open ? `, ${open} not confirmed` : ""}`}
                  className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl transition hover:brightness-95 sm:min-h-16 ${sales.length ? "" : "text-charcoal/70 hover:bg-ivory-50"} ${on ? "ring-2 ring-charcoal ring-offset-1" : ""}`}
                  style={dayStyle(del, pk, k < today)}>
                  <span className={`grid h-6 min-w-6 place-items-center rounded-full px-1 text-base leading-none ${k === today ? "bg-charcoal font-bold text-white" : sales.length ? "font-semibold" : ""}`}>{d.getDate()}</span>
                  {open > 0 && <span className="absolute -right-0.5 -top-0.5 z-10 h-3 w-3 rounded-full bg-amber-300 ring-2 ring-white" />}
                  {sales.length > 0 && <span className="flex items-center gap-1 text-xs font-semibold leading-none">
                    {del > 0 && <span className="flex items-center gap-0.5"><Bike size={14} />{del > 1 && del}</span>}
                    {pk > 0 && <span className="flex items-center gap-0.5"><ShoppingBag size={13} />{pk > 1 && pk}</span>}
                  </span>}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-xs text-charcoal/80">
            <span className="flex items-center gap-1.5"><i className="h-3.5 w-3.5 rounded" style={{ background: BLUE.solid }} />Delivery ({nDelivery})</span>
            <span className="flex items-center gap-1.5"><i className="h-3.5 w-3.5 rounded" style={{ background: ORANGE.solid }} />Pickup ({nPickup})</span>
            <span className="flex items-center gap-1.5"><i className="h-3.5 w-3.5 rounded" style={{ background: `linear-gradient(135deg, ${BLUE.pale} 50%, ${ORANGE.pale} 50%)` }} />Pale: day passed</span>
            <span className="flex items-center gap-1.5"><i className="h-3.5 w-3.5 rounded-full bg-charcoal" />Today</span>
            {unconfirmed > 0 && <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-full bg-amber-300" />Not confirmed</span>}
            {(day !== today || !isSameMonth(new Date(), month)) && <button className="ml-auto min-h-9 px-2 text-sm font-medium text-teal-700 hover:underline" onClick={() => { setMonth(startOfMonth(new Date())); setDay(today); }}>Go to today</button>}
          </div>
        </div>
      </section>

      <div ref={panel} className="scroll-mt-24 xl:sticky xl:top-4"><DayPanel day={day} orders={byDay.get(day) ?? []} dish={dish} onMoved={(k) => { setMonth(startOfMonth(parseISO(k))); setDay(k); }} /></div>
    </div>
  );
}

function DayPanel({ day, orders, dish, onMoved }: { day: string; orders: Order[]; dish: Map<string, Product>; onMoved: (day: string) => void }) {
  const d = parseISO(day), sales = orders.filter(isSale);
  const prep = useMemo(() => {
    const m = new Map<string, { name: string; ar: string; img: string; qty: number }>();
    for (const o of orders.filter(isSale)) for (const i of o.order_items ?? []) {
      const p = i.product_id ? dish.get(i.product_id) : undefined, id = i.product_id ?? i.product_name;
      const r = m.get(id) ?? { name: i.product_name, ar: p?.name_ar ?? "", img: p?.image_url ?? "", qty: 0 };
      r.qty += i.quantity - (i.refunded_qty ?? 0); m.set(id, r);
    }
    return [...m.values()].filter((r) => r.qty > 0).sort((a, b) => b.qty - a.qty);
  }, [orders, dish]);
  return (
    <section aria-label="Orders of the day" className="space-y-3">
      <div className="rounded-2xl bg-teal-800 px-5 py-3 text-white">
        <h2 className="flex flex-wrap items-baseline justify-between gap-x-4 font-display text-2xl font-semibold leading-tight"><span>{format(d, "EEEE, MMM d")}</span><span dir="rtl" lang="ar">{dayAr(d)}</span></h2>
        <p className="text-sm">{sales.length ? <>{sales.length} order{sales.length === 1 ? "" : "s"} · <b>{fmt(sum(sales.map(received)))}</b> paid by customers</> : "No confirmed orders"}</p>
      </div>
      {!orders.length && <div className="card flex flex-col items-center gap-2 px-6 py-8 text-center text-charcoal/70"><CalendarDays size={30} /><p className="text-sm">Nothing on this day. Tap a coloured day to see its orders.</p></div>}
      {orders.length > 1 && prep.length > 0 && (
        <div className="card px-4 py-3">
          <h3 className="mb-2 flex items-center gap-2 text-lg font-semibold text-teal-900"><ChefHat size={18} className="text-gold" />To prepare</h3>
          <ul className="flex flex-wrap gap-2">{prep.map((r, i) => (
            <li key={r.name} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm" style={{ background: DISH[i % 7].tint, color: DISH[i % 7].ink }}>
              <span className="grid h-7 min-w-7 place-items-center rounded-full px-1 font-bold text-white" style={{ background: DISH[i % 7].from }}>{r.qty}</span>
              <span dir="auto">{r.ar || r.name}</span>
            </li>))}</ul>
        </div>
      )}
      {orders.map((o) => <OrderCard key={o.id} o={o} dish={dish} onMoved={onMoved} />)}
    </section>
  );
}

function OrderCard({ o, dish, onMoved }: { o: Order; dish: Map<string, Product>; onMoved: (day: string) => void }) {
  const [editTime, setEditTime] = useState(false), noTime = timeMissing(o);
  const delivery = o.delivery_method === "delivery", slot = deliverySlot(o), note = plainNote(o.delivery_instructions);
  const address = [o.address_street, o.address_apt, o.address_city, o.address_state, o.address_zip].filter(Boolean).join(", ");
  const money = [
    ["Dishes", toCents(o.subtotal)], ["Discount", -toCents(o.discount)], ["Delivery", o.delivery_fee_customer_paid ? toCents(o.delivery_fee) : 0],
    ["Sales tax", toCents(o.tax_amount)], ["Tip", o.tip_cents ?? 0],
  ].filter(([n, v]) => n === "Dishes" || v !== 0) as [string, number][];
  const act = "flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-medium text-white";
  return (
    <article className="card overflow-hidden !p-0">
      <header className="flex items-start justify-between gap-3 px-4 py-3 text-white" style={{ background: grad(delivery ? DELIVERY : PICKUP) }}>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-medium">{delivery ? <Bike size={17} /> : <ShoppingBag size={16} />}{delivery ? "Delivery" : "Pickup"}</p>
          <h3 className="text-2xl font-semibold leading-tight"><CustomerName o={o} className="min-h-11 truncate" /></h3>
          <button type="button" onClick={() => setEditTime(true)} aria-label={`Change time for ${o.customer_name}`}
            className={`mt-1.5 flex min-h-11 items-center gap-2 rounded-xl px-3 text-base font-semibold ${noTime ? "bg-amber-300 text-charcoal" : "bg-white/20 text-white hover:bg-white/30"}`}>
            <Clock size={17} className="shrink-0" />{noTime ? "Set time" : slot!.window}<Pencil size={15} className="shrink-0 opacity-80" />
          </button>
        </div>
        <div className="shrink-0 text-right"><p className="text-2xl font-bold">{fmt(toCents(o.total))}</p><p className="font-mono text-xs">{o.order_number}</p></div>
      </header>
      <div className="space-y-3 px-4 py-3">
        <div className="flex flex-wrap gap-2">
          <Badge className={cls(ORDER_STATUSES, o.status)}>{label(ORDER_STATUSES, o.status)}</Badge>
          <Badge className={cls(PAYMENT_STATUSES, o.payment_status)}>{label(PAYMENT_STATUSES, o.payment_status)}</Badge>
        </div>
        <ul className="space-y-2">{(o.order_items ?? []).map((i, n) => {
          const p = i.product_id ? dish.get(i.product_id) : undefined, t = DISH[n % 7];
          return (
            <li key={i.id} className="flex items-center gap-3 rounded-2xl p-2" style={{ background: t.tint }}>
              {p?.image_url ? <img src={p.image_url} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" /> : <span className="h-14 w-14 shrink-0 rounded-xl" style={{ background: grad(t) }} />}
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{i.product_name}</p>
                {p?.name_ar && <p dir="rtl" lang="ar" className="text-left text-charcoal/75">{p.name_ar}</p>}
                {i.options && <p className="text-xs text-charcoal/70">{i.options}</p>}
              </div>
              <div className="shrink-0 text-right"><span className="inline-block rounded-full px-2.5 py-0.5 text-sm font-bold text-white" style={{ background: t.from }}>× {i.quantity}</span><p className="mt-0.5 text-xs">{fmt(toCents(i.line_total))}</p></div>
            </li>);
        })}</ul>
        {note && <p className="flex gap-2 rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-950"><StickyNote size={16} className="mt-0.5 shrink-0" /><span className="min-w-0 break-words">{note}</span></p>}
        {delivery && address && <p className="flex gap-2 text-sm"><MapPin size={16} className="mt-0.5 shrink-0 text-blue-700" />{address}</p>}
        <dl className="space-y-1 border-t border-ivory-200 pt-2 text-sm">
          {money.map(([n, v]) => <div key={n} className="flex justify-between"><dt className="text-charcoal/70">{n}</dt><dd>{fmt(v)}</dd></div>)}
          <div className="flex justify-between text-base font-bold text-teal-900"><dt>Total</dt><dd>{fmt(toCents(o.total))}</dd></div>
        </dl>
        <div className={`grid gap-2 ${delivery ? "grid-cols-3" : "grid-cols-2"}`}>
          <a className={act} style={{ background: "#15803D" }} href={waLink(o.customer_phone)} target="_blank" rel="noopener"><MessageCircle size={16} />WhatsApp</a>
          <a className={act} style={{ background: "#7E22CE" }} href={`tel:${o.customer_phone}`}><Phone size={16} />Call</a>
          {delivery && <a className={act} style={{ background: "#1D4ED8" }} href={mapsLink({ street: o.address_street, apt: o.address_apt, city: o.address_city, state: o.address_state, zip: o.address_zip })} target="_blank" rel="noopener"><MapPin size={16} />Map</a>}
        </div>
        <TimeEditor o={o} open={editTime} onClose={() => setEditTime(false)} onSaved={onMoved} />
        <Link to={`/orders/${o.id}`} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-900 text-sm font-medium text-white">Open or edit order <ArrowRight size={16} /></Link>
      </div>
    </article>
  );
}
