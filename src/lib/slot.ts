import { format, isValid, parseISO } from "date-fns";

/** The website stores the chosen delivery window inside the delivery instructions as
 *  "Delivery window: 9:00 AM-12:00 PM on Fri, Oct 2 | customer note". These helpers read
 *  that back so the dashboard can show WHEN an order has to be delivered. */
const TAG = /^(?:Delivery|Pickup) window: ([^|]+?) on [^|]*\|?\s*/;

export interface Slot { date: string; window: string; dateShort: string; sortKey: string }

export function deliverySlot(o: { requested_at: string | null; delivery_instructions?: string | null }): Slot | null {
  if (!o.requested_at) return null;
  const d = parseISO(o.requested_at);
  if (!isValid(d)) return null;
  const m = /(?:Delivery|Pickup) window: ([^|]+?) on (?=[A-Z][a-z]{2}, )/.exec(o.delivery_instructions ?? "");
  return { date: format(d, "EEE, MMM d"), dateShort: format(d, "MMM d"), window: m ? m[1].trim().replace("-", "–") : format(d, "h:mm a"), sortKey: o.requested_at };
}

/** Customer note without the machine-written window tag. */
export function plainNote(instructions: string | null | undefined): string {
  return (instructions ?? "").replace(TAG, "").trim();
}

/** The order has a day but no real hour yet ("Time arranged on Instagram" / "in our chat"). */
export function timeMissing(o: { requested_at: string | null; delivery_instructions?: string | null }): boolean {
  const s = deliverySlot(o);
  return !s || !/\d/.test(s.window);
}

/** What to save when the owner sets a new day and hour: the moment itself, plus the window text
 *  inside the instructions, so every page, receipt and alert reads the same time. Notes are kept. */
export function slotPatch(o: { delivery_method: string; delivery_instructions?: string | null }, when: Date): { requested_at: string; delivery_instructions: string } {
  const tag = `${o.delivery_method === "pickup" ? "Pickup" : "Delivery"} window: ${format(when, "h:mm a")} on ${format(when, "EEE, MMM d")}`;
  const old = (o.delivery_instructions ?? "").trim(), any = /(?:Delivery|Pickup) window: [^|]*/;
  const text = any.test(old) ? old.replace(any, old.match(any)![0].endsWith(" ") ? `${tag} ` : tag) : [tag, old].filter(Boolean).join(" | ");
  return { requested_at: when.toISOString(), delivery_instructions: text };
}
