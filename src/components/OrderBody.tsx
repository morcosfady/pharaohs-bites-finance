import { MapPin, StickyNote } from "lucide-react";
import type { Order, Product } from "../lib/types";
import { fmt, toCents } from "../lib/money";
import { ORDER_STATUSES, PAYMENT_STATUSES, cls, label } from "../lib/status";
import { plainNote } from "../lib/slot";
import { Badge } from "./ui";

/** Row colours for the dishes inside an order (the calendar itself does not use them). */
export const DISH = [
  { from: "#BE123C", to: "#FB7185", tint: "#FFE9ED", ink: "#9F1239" },
  { from: "#C2410C", to: "#FB923C", tint: "#FFEFE0", ink: "#9A3412" },
  { from: "#A16207", to: "#EAB308", tint: "#FFF7D1", ink: "#854D0E" },
  { from: "#047857", to: "#34D399", tint: "#DDF8EA", ink: "#065F46" },
  { from: "#0E7490", to: "#22D3EE", tint: "#DBF6FB", ink: "#155E75" },
  { from: "#1D4ED8", to: "#60A5FA", tint: "#E2EDFF", ink: "#1E40AF" },
  { from: "#7E22CE", to: "#C084FC", tint: "#F3E7FF", ink: "#6B21A8" },
];
const grad = (c: { from: string; to: string }) => `linear-gradient(140deg, ${c.from}, ${c.to})`;

/** What is inside an order: status, dishes with their photos, note, address and money. Used by the orders calendar and the client profiles. */
export function OrderBody({ o, dish }: { o: Order; dish: Map<string, Product> }) {
  const delivery = o.delivery_method === "delivery", note = plainNote(o.delivery_instructions);
  const address = [o.address_street, o.address_apt, o.address_city, o.address_state, o.address_zip].filter(Boolean).join(", ");
  const money = [
    ["Dishes", toCents(o.subtotal)], ["Discount", -toCents(o.discount)], ["Delivery", o.delivery_fee_customer_paid ? toCents(o.delivery_fee) : 0],
    ["Sales tax", toCents(o.tax_amount)], ["Tip", o.tip_cents ?? 0],
  ].filter(([n, v]) => n === "Dishes" || v !== 0) as [string, number][];
  return (
    <>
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
    </>
  );
}
