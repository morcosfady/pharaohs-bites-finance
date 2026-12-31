import { useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, MessageCircle, Phone } from "lucide-react";
import type { Order, Product } from "../lib/types";
import { fmt, toCents } from "../lib/money";
import { fmtDate } from "../lib/dates";
import { customerStats, ordersOf } from "../lib/customerHistory";
import { REVENUE_STATUSES } from "../lib/metrics";
import { ORDER_STATUSES, cls, label } from "../lib/status";
import { deliverySlot } from "../lib/slot";
import { waLink } from "../lib/whatsapp";
import { useOrders, useProducts } from "../hooks/queries";
import { OrderBody } from "./OrderBody";
import { Badge, ErrorBox, Modal, Skeleton } from "./ui";

export const ago = (d: number | null) => d == null ? "" : d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;

/** Small round photos of the dishes in an order. */
export function DishPhotos({ items, dish, size = 40, max = 4 }: { items: { product_id: string | null }[]; dish: Map<string, Product>; size?: number; max?: number }) {
  const urls = [...new Set(items.map((i) => (i.product_id && dish.get(i.product_id)?.image_url) || "").filter(Boolean))];
  if (!urls.length) return null;
  return <span className="flex shrink-0 items-center" aria-hidden="true">{urls.slice(0, max).map((u, n) => <img key={u} src={u} alt="" loading="lazy" className="rounded-full border-2 border-white object-cover" style={{ width: size, height: size, marginLeft: n ? -size / 4 : 0 }} />)}
    {urls.length > max && <span className="ml-1 text-xs font-semibold">+{urls.length - max}</span>}</span>;
}

/** One past order: tap the date and the order opens in place, with the dish photos, like in the Orders tab. */
function HistoryRow({ o, dish, current }: { o: Order; dish: Map<string, Product>; current: boolean }) {
  const [open, setOpen] = useState(false), slot = deliverySlot(o), delivery = o.delivery_method === "delivery";
  return (
    <li className={`overflow-hidden rounded-2xl border bg-white ${open || current ? "border-blue-600" : "border-ivory-200"}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-ivory-50">
        <DishPhotos items={o.order_items ?? []} dish={dish} max={2} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2"><b className="font-semibold text-blue-700">{fmtDate(o.created_at)}</b><b className={REVENUE_STATUSES.includes(o.status) ? "" : "text-charcoal/50 line-through"}>{fmt(toCents(o.total))}</b></span>
          <span className="block text-charcoal/75">{(o.order_items ?? []).map((i) => `${i.quantity} × ${i.product_name}`).join(", ")}</span>
          {current && <span className="text-xs font-medium text-blue-700">This order</span>}
          {o.status !== "confirmed" && <Badge className={cls(ORDER_STATUSES, o.status)}>{label(ORDER_STATUSES, o.status)}</Badge>}
        </span>
        <ChevronDown size={18} className={`shrink-0 text-charcoal/60 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="space-y-3 border-t border-ivory-200 px-3 pb-3 pt-3">
        <p className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium text-white" style={{ background: delivery ? "#1D4ED8" : "#C2410C" }}>
          <span>{delivery ? "Delivery" : "Pickup"}{slot ? `: ${slot.date}, ${slot.window}` : ""}</span><span className="shrink-0 font-mono text-xs">{o.order_number}</span></p>
        <OrderBody o={o} dish={dish} />
        <Link to={`/orders/${o.id}`} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-900 text-sm font-medium text-white">Open or edit order <ArrowRight size={16} /></Link>
      </div>}
    </li>
  );
}

/** How many times, when and how much: used by the popup and by the full customer page. */
export function CustomerHistory({ orders, currentId }: { orders: Order[]; currentId?: string }) {
  const s = customerStats(orders), products = useProducts();
  const dish = useMemo(() => new Map((products.data ?? []).map((p) => [p.id, p])), [products.data]);
  const tiles: [string, string, string, string][] = [
    ["Orders", String(s.count), s.count > 1 ? "Returning customer" : s.count ? "First order" : "None confirmed", "#1D4ED8"],
    ["Total paid", fmt(s.spent), "Tax, delivery, tip in", "#15803D"],
    ["Average order", fmt(s.average), "Per order", "#7E22CE"],
    ["Last order", s.last ? fmtDate(s.last) : "None", ago(s.daysSince), "#C2410C"],
  ];
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-2">{tiles.map(([n, v, hint, color]) => (
        <div key={n} className="rounded-2xl px-3 py-2.5 text-white" style={{ background: color }}>
          <dt className="text-xs font-medium">{n}</dt><dd className="text-xl font-bold leading-tight">{v}<span className="block text-xs font-normal">{hint}</span></dd>
        </div>))}</dl>
      {s.top.length > 0 && <div><h4 className="mb-1.5 text-sm font-semibold text-teal-900">Orders most</h4>
        <ul className="flex flex-wrap gap-2 text-sm">{s.top.map((t) => <li key={t.name} className="rounded-full bg-amber-100 px-3 py-1 text-amber-950">{t.name} <b>× {t.qty}</b></li>)}</ul></div>}
      <div><h4 className="mb-1.5 text-sm font-semibold text-teal-900">Order history <span className="font-normal text-charcoal/60">(tap a date to see the order)</span></h4>
        {orders.length === 0 ? <p className="text-sm text-charcoal/60">No orders yet.</p> : (
          <ul className="space-y-2">{orders.map((o) => <HistoryRow key={o.id} o={o} dish={dish} current={o.id === currentId} />)}</ul>)}
      </div>
    </div>
  );
}

function ProfileBody({ o }: { o: Order }) {
  const q = useOrders();
  if (q.isLoading) return <Skeleton rows={6} />;
  if (q.error) return <ErrorBox error={q.error} />;
  const act = "flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-medium text-white";
  return (
    <div className="space-y-4">
      <CustomerHistory orders={ordersOf(q.data ?? [], { customer_id: o.customer_id, phone: o.customer_phone })} currentId={o.id} />
      {o.customer_phone && <div className="grid grid-cols-2 gap-2">
        <a className={act} style={{ background: "#15803D" }} href={waLink(o.customer_phone)} target="_blank" rel="noopener"><MessageCircle size={16} />WhatsApp</a>
        <a className={act} style={{ background: "#7E22CE" }} href={`tel:${o.customer_phone}`}><Phone size={16} />Call</a>
      </div>}
      {o.customer_id && <Link to={`/customers/${o.customer_id}`} className={`${act} bg-teal-900`}>Full profile, notes and address <ArrowRight size={16} /></Link>}
    </div>
  );
}

/** A customer name that opens the profile popup. Clicks stay here, so it is safe inside a clickable table row. */
export function CustomerName({ o, className = "", children }: { o: Order; className?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="block min-w-0" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Profile of ${o.customer_name}`} className={`max-w-full text-left underline decoration-dotted underline-offset-4 ${className}`}>{children ?? o.customer_name}</button>
      {open && createPortal(<Modal open onClose={() => setOpen(false)} title={o.customer_name}><ProfileBody o={o} /></Modal>, document.body)}
    </span>
  );
}
