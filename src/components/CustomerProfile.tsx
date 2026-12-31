import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { ArrowRight, MessageCircle, Phone } from "lucide-react";
import type { Order } from "../lib/types";
import { fmt, toCents } from "../lib/money";
import { fmtDate } from "../lib/dates";
import { customerStats, ordersOf } from "../lib/customerHistory";
import { REVENUE_STATUSES } from "../lib/metrics";
import { ORDER_STATUSES, cls, label } from "../lib/status";
import { waLink } from "../lib/whatsapp";
import { useOrders } from "../hooks/queries";
import { Badge, ErrorBox, Modal, Skeleton } from "./ui";

const ago = (d: number | null) => d == null ? "" : d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;

/** How many times, when and how much: used by the popup and by the full customer page. */
export function CustomerHistory({ orders, currentId }: { orders: Order[]; currentId?: string }) {
  const s = customerStats(orders);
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
      <div><h4 className="mb-1.5 text-sm font-semibold text-teal-900">Order history</h4>
        {orders.length === 0 ? <p className="text-sm text-charcoal/60">No orders yet.</p> : (
          <ul className="space-y-2">{orders.map((o) => (
            <li key={o.id}><Link to={`/orders/${o.id}`} className={`block rounded-xl border bg-white px-3 py-2 text-sm hover:bg-ivory-50 ${o.id === currentId ? "border-blue-600" : "border-ivory-200"}`}>
              <span className="flex items-center justify-between gap-2"><b className="font-semibold">{fmtDate(o.created_at)}</b><b className={REVENUE_STATUSES.includes(o.status) ? "" : "text-charcoal/50 line-through"}>{fmt(toCents(o.total))}</b></span>
              <span className="block text-charcoal/75">{(o.order_items ?? []).map((i) => `${i.quantity} × ${i.product_name}`).join(", ")}</span>
              <span className="mt-1 flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-charcoal/60">{o.order_number}</span>
                {o.id === currentId && <span className="text-xs font-medium text-blue-700">This order</span>}
                {o.status !== "confirmed" && <Badge className={cls(ORDER_STATUSES, o.status)}>{label(ORDER_STATUSES, o.status)}</Badge>}</span>
            </Link></li>))}</ul>)}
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
