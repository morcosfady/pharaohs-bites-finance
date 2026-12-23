import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { addDays, addMonths, endOfMonth, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { ArrowRight, Bike, CalendarDays, ChefHat, ChevronLeft, ChevronRight, Clock, HandCoins, MapPin, MessageCircle, Phone, ShoppingBag, StickyNote } from "lucide-react";
import type { Order, Product } from "../lib/types";
import { fmt, toCents, sum } from "../lib/money";
import { REVENUE_STATUSES } from "../lib/metrics";
import { ORDER_STATUSES, PAYMENT_STATUSES, cls, label } from "../lib/status";
import { deliverySlot, plainNote } from "../lib/slot";
import { mapsLink, waLink } from "../lib/whatsapp";
import { Badge } from "./ui";

/** One colour per weekday (Sunday first), so a week reads as a rainbow and a day is recognised at a glance. */
const DAY = [
  { from: "#BE123C", to: "#FB7185", tint: "#FFE9ED", ink: "#9F1239" },
  { from: "#C2410C", to: "#FB923C", tint: "#FFEFE0", ink: "#9A3412" },
  { from: "#A16207", to: "#EAB308", tint: "#FFF7D1", ink: "#854D0E" },
  { from: "#047857", to: "#34D399", tint: "#DDF8EA", ink: "#065F46" },
  { from: "#0E7490", to: "#22D3EE", tint: "#DBF6FB", ink: "#155E75" },
  { from: "#1D4ED8", to: "#60A5FA", tint: "#E2EDFF", ink: "#1E40AF" },
  { from: "#7E22CE", to: "#C084FC", tint: "#F3E7FF", ink: "#6B21A8" },
];
const NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DELIVERY = { from: "#1D4ED8", to: "#0891B2" }, PICKUP = { from: "#C2410C", to: "#DB2777" };
const grad = (c: { from: string; to: string }) => `linear-gradient(140deg, ${c.from}, ${c.to})`;
const key = (d: Date) => format(d, "yyyy-MM-dd");

/** The day an order is FOR (delivery or pickup day), not the day it was placed. */
export function orderDay(o: Pick<Order, "requested_at" | "created_at">): string { return key(parseISO(o.requested_at ?? o.created_at)); }
const isSale = (o: Order) => REVENUE_STATUSES.includes(o.status);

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
  const stats = [
    { icon: ShoppingBag, label: "Orders", value: String(inMonth.length), bg: "linear-gradient(140deg,#7E22CE,#DB2777)" },
    { icon: HandCoins, label: "Customers paid", value: fmt(sum(inMonth.map((o) => toCents(o.total)))), bg: "linear-gradient(140deg,#047857,#0891B2)" },
    { icon: Bike, label: "Delivery", value: String(inMonth.filter((o) => o.delivery_method === "delivery").length), bg: grad(DELIVERY) },
    { icon: ShoppingBag, label: "Pickup", value: String(inMonth.filter((o) => o.delivery_method === "pickup").length), bg: grad(PICKUP) },
  ];
  const arrow = "grid h-11 w-11 place-items-center rounded-full bg-white/20 transition hover:bg-white/35";

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <section className="card overflow-hidden !p-0">
        <div className="flex items-center justify-between gap-2 px-3 py-4 text-white sm:px-5" style={{ background: "linear-gradient(110deg,#6D28D9 0%,#BE185D 50%,#C2410C 100%)" }}>
          <button className={arrow} onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"><ChevronLeft size={22} /></button>
          <div className="text-center">
            <h2 className="font-display text-3xl font-semibold leading-none sm:text-4xl">{format(month, "MMMM yyyy")}</h2>
            <button className="mt-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-medium hover:bg-white/35" onClick={() => { setMonth(startOfMonth(new Date())); setDay(today); }}>Go to today</button>
          </div>
          <button className={arrow} onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"><ChevronRight size={22} /></button>
        </div>

        <div className="grid grid-cols-2 gap-2 p-2 sm:grid-cols-4 sm:p-4 sm:pb-0">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl px-3 py-2.5 text-white shadow-sm" style={{ background: s.bg }}>
              <div className="flex items-center gap-1.5 text-xs text-white/90"><s.icon size={14} />{s.label}</div>
              <div className="text-2xl font-semibold leading-tight">{s.value}</div>
            </div>
          ))}
        </div>

        <div className="p-2 sm:p-4">
          <div className="mb-1 grid grid-cols-7 gap-1 sm:gap-2">
            {NAMES.map((n, i) => <div key={n} className="rounded-lg py-1.5 text-center text-xs font-semibold text-white sm:text-sm" style={{ background: DAY[i].from }}>{n}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {days.map((d) => {
              const k = key(d);
              if (!isSameMonth(d, month)) return <div key={k} />;
              const c = DAY[d.getDay()], list = byDay.get(k) ?? [], sales = list.filter(isSale), open = list.length - sales.length;
              const full = sales.length > 0, on = k === day;
              return (
                <button key={k} onClick={() => pick(k)} aria-pressed={on}
                  aria-label={`${format(d, "EEEE, MMMM d")}, ${sales.length} order${sales.length === 1 ? "" : "s"}${open ? `, ${open} not confirmed` : ""}`}
                  className={`relative flex min-h-[5.75rem] flex-col rounded-xl p-1.5 text-left transition hover:brightness-105 sm:min-h-[8.5rem] sm:rounded-2xl sm:p-2.5 ${full ? "text-white shadow-md" : ""} ${on ? "ring-[3px] ring-charcoal ring-offset-2" : ""}`}
                  style={full ? { background: grad(c) } : { background: c.tint, color: c.ink }}>
                  <span className={`grid h-7 min-w-7 place-items-center self-start rounded-full px-1 text-base font-semibold sm:text-lg ${k === today ? "bg-charcoal text-white" : ""}`}>{d.getDate()}</span>
                  {open > 0 && <span className="absolute -right-1 -top-1.5 z-10 grid sm:right-1 sm:top-1 h-5 min-w-5 place-items-center rounded-full bg-amber-300 px-1 text-[11px] font-bold text-charcoal ring-2 ring-white" title="Not confirmed yet">{open}</span>}
                  {full && <>
                    {/* phone: big count; wider screens: who and when */}
                    <span className="mt-auto self-center text-3xl font-bold leading-none sm:hidden">{sales.length}</span>
                    <span className="mt-1 flex justify-center gap-1 self-center sm:hidden">
                      {sales.some((o) => o.delivery_method === "delivery") && <Bike size={15} />}
                      {sales.some((o) => o.delivery_method === "pickup") && <ShoppingBag size={14} />}
                    </span>
                    <span className="mt-1 hidden min-w-0 flex-col gap-1 sm:flex">
                      {sales.slice(0, 2).map((o) => (
                        <span key={o.id} className="flex items-center gap-1 rounded-md bg-white/90 px-1.5 py-0.5 text-xs font-medium text-charcoal">
                          {o.delivery_method === "delivery" ? <Bike size={12} className="shrink-0 text-blue-700" /> : <ShoppingBag size={12} className="shrink-0 text-pink-700" />}<span className="truncate">{o.customer_name.split(" ")[0]}</span>
                        </span>))}
                      {sales.length > 2 && <span className="text-xs font-semibold">+{sales.length - 2} more</span>}
                    </span>
                    <span className="mt-auto hidden pt-1 text-sm font-semibold sm:block">{fmt(sum(sales.map((o) => toCents(o.total))))}</span>
                  </>}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-xs text-charcoal/70">
            <span className="flex items-center gap-1.5"><Bike size={14} className="text-blue-700" />Delivery</span>
            <span className="flex items-center gap-1.5"><ShoppingBag size={13} className="text-pink-700" />Pickup</span>
            <span className="flex items-center gap-1.5"><i className="h-3.5 w-3.5 rounded-full bg-charcoal" />Today</span>
            <span className="flex items-center gap-1.5"><i className="h-3.5 w-3.5 rounded-full bg-amber-300" />Not confirmed yet</span>
          </div>
        </div>
      </section>

      <div ref={panel} className="scroll-mt-24 xl:sticky xl:top-4"><DayPanel day={day} orders={byDay.get(day) ?? []} dish={dish} /></div>
    </div>
  );
}

function DayPanel({ day, orders, dish }: { day: string; orders: Order[]; dish: Map<string, Product> }) {
  const d = parseISO(day), c = DAY[d.getDay()], sales = orders.filter(isSale);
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
      <div className="rounded-3xl px-5 py-4 text-white shadow-md" style={{ background: grad(c) }}>
        <h2 className="font-display text-3xl font-semibold leading-tight">{format(d, "EEEE, MMM d")}</h2>
        <p className="text-sm">{sales.length ? <>{sales.length} order{sales.length === 1 ? "" : "s"} · <b>{fmt(sum(sales.map((o) => toCents(o.total))))}</b> paid by customers</> : "No confirmed orders"}</p>
      </div>
      {!orders.length && <div className="card flex flex-col items-center gap-2 px-6 py-8 text-center" style={{ color: c.ink }}><CalendarDays size={34} /><p className="text-sm">Nothing on this day. Tap a colourful day to see its orders.</p></div>}
      {orders.length > 1 && prep.length > 0 && (
        <div className="card px-4 py-3">
          <h3 className="mb-2 flex items-center gap-2 text-lg font-semibold text-teal-900"><ChefHat size={18} className="text-gold" />To prepare</h3>
          <ul className="flex flex-wrap gap-2">{prep.map((r, i) => (
            <li key={r.name} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm" style={{ background: DAY[i % 7].tint, color: DAY[i % 7].ink }}>
              <span className="grid h-7 min-w-7 place-items-center rounded-full px-1 font-bold text-white" style={{ background: DAY[i % 7].from }}>{r.qty}</span>
              <span dir="auto">{r.ar || r.name}</span>
            </li>))}</ul>
        </div>
      )}
      {orders.map((o) => <OrderCard key={o.id} o={o} dish={dish} />)}
    </section>
  );
}

function OrderCard({ o, dish }: { o: Order; dish: Map<string, Product> }) {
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
          <h3 className="truncate text-2xl font-semibold leading-tight">{o.customer_name}</h3>
          {slot && <p className="mt-0.5 flex items-center gap-1.5 text-sm"><Clock size={14} className="shrink-0" />{slot.window}</p>}
        </div>
        <div className="shrink-0 text-right"><p className="text-2xl font-bold">{fmt(toCents(o.total))}</p><p className="font-mono text-xs">{o.order_number}</p></div>
      </header>
      <div className="space-y-3 px-4 py-3">
        <div className="flex flex-wrap gap-2">
          <Badge className={cls(ORDER_STATUSES, o.status)}>{label(ORDER_STATUSES, o.status)}</Badge>
          <Badge className={cls(PAYMENT_STATUSES, o.payment_status)}>{label(PAYMENT_STATUSES, o.payment_status)}</Badge>
        </div>
        <ul className="space-y-2">{(o.order_items ?? []).map((i, n) => {
          const p = i.product_id ? dish.get(i.product_id) : undefined, t = DAY[n % 7];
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
        <Link to={`/orders/${o.id}`} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-900 text-sm font-medium text-white">Open or edit order <ArrowRight size={16} /></Link>
      </div>
    </article>
  );
}
