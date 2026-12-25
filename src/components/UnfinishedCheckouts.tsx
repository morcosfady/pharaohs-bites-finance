import { useMemo } from "react";
import { MessageCircle } from "lucide-react";
import { useUnfinishedCheckouts } from "../hooks/queries";
import { fmt, toCents } from "../lib/money";
import { fmtDateTime } from "../lib/dates";
import { waLink } from "../lib/whatsapp";
import { worthFollowUp } from "../lib/unfinished";

/** Customers who reached the card page, did not pay and did not come back: not orders, only a chance to follow up. */
export function UnfinishedCheckouts() {
  const { data } = useUnfinishedCheckouts();
  const rows = useMemo(() => worthFollowUp(data ?? []), [data]);
  if (!rows.length) return null;
  return (
    <section className="card mt-4 px-4 py-3 text-sm">
      <h2 className="font-medium text-teal-900">Started but did not pay ({rows.length})</h2>
      <p className="mb-1 text-xs text-charcoal/60">These are not orders. Nothing to cook. You can message them if you like.</p>
      <ul className="divide-y divide-ivory-200">{rows.map((o) => (
        <li key={o.id} className="flex items-center gap-3 py-2">
          <span className="min-w-0 flex-1"><b className="font-medium">{o.customer_name}</b> · {fmt(toCents(o.total))}<span className="block text-xs text-charcoal/60">{fmtDateTime(o.created_at)} · {(o.order_items ?? []).map((i) => i.product_name).join(", ")}</span></span>
          <a className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-medium text-white" style={{ background: "#15803D" }} href={waLink(o.customer_phone)} target="_blank" rel="noopener"><MessageCircle size={16} />WhatsApp</a>
        </li>))}</ul>
    </section>
  );
}
