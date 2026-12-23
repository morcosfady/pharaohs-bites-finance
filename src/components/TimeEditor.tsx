import { useEffect, useState } from "react";
import { addDays, format, parse, parseISO } from "date-fns";
import { Check } from "lucide-react";
import type { Order } from "../lib/types";
import { useWrite } from "../hooks/queries";
import { supabase, unwrap } from "../lib/supabase";
import { deliverySlot, slotPatch, timeMissing } from "../lib/slot";
import { Modal, useToast } from "./ui";

const HOURS = ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00"];
const at = (day: string, time: string) => new Date(`${day}T${time}:00`);

/** Change the day and hour of one order: tap a day, tap an hour, Save. */
export function TimeEditor({ o, open, onClose, onSaved }: { o: Order; open: boolean; onClose: () => void; onSaved?: (day: string) => void }) {
  const write = useWrite(), toast = useToast();
  const [day, setDay] = useState(""), [time, setTime] = useState("");
  useEffect(() => {
    if (!open) return;
    const d = o.requested_at ? parseISO(o.requested_at) : new Date();
    setDay(format(d, "yyyy-MM-dd")); // start from the hour written on the card ("10:00 AM–11:00 AM" opens on 10 AM)
    const first = deliverySlot(o)?.window.match(/\d{1,2}:\d{2} [AP]M/)?.[0];
    setTime(timeMissing(o) ? "" : format(first ? parse(first, "h:mm a", d) : d, "HH:mm"));
  }, [open, o.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = new Date(), quick = [["Today", format(today, "yyyy-MM-dd")], ["Tomorrow", format(addDays(today, 1), "yyyy-MM-dd")]];
  const when = day && time ? at(day, time) : null, ok = !!when && !isNaN(when.getTime());
  const save = async () => {
    if (!ok) return;
    try {
      await write.mutateAsync(async () => unwrap(await supabase.from("orders").update(slotPatch(o, when!)).eq("id", o.id).select("id")));
      toast.push(`${o.customer_name}: ${format(when!, "EEE, MMM d, h:mm a")}`); onClose(); onSaved?.(day);
    } catch (e) { toast.push((e as Error).message, "err"); }
  };
  const chip = (on: boolean) => `min-h-11 rounded-xl border text-sm font-medium transition ${on ? "border-teal-900 bg-teal-900 text-white" : "border-ivory-300 bg-white text-charcoal hover:border-teal-700"}`;
  return (
    <Modal open={open} onClose={onClose} title={`${o.delivery_method === "pickup" ? "Pickup" : "Delivery"} time: ${o.customer_name}`}>
      <div className="space-y-5">
      <div>
        <p className="label mb-1.5">Day</p>
        <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-2">
          {quick.map(([n, k]) => <button key={n} type="button" aria-pressed={day === k} className={`${chip(day === k)} px-3`} onClick={() => setDay(k)}>{n}</button>)}
          <input className="input min-h-11 min-w-0" type="date" aria-label="Day" value={day} onChange={(e) => setDay(e.target.value)} />
        </div>
      </div>
      <div>
        <p className="label mb-1.5">Time</p>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {HOURS.map((h) => <button key={h} type="button" aria-pressed={time === h} className={chip(time === h)} onClick={() => setTime(h)}>{format(at("2026-01-01", h), "h a")}</button>)}
        </div>
        <label className="mt-3 flex items-center gap-3 text-sm text-charcoal/80">Other time<input className="input min-h-11 flex-1" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} /></label>
      </div>
      <button type="button" className="btn-primary min-h-12 w-full justify-center text-base" disabled={!ok || write.isPending} onClick={save}><Check size={18} />{write.isPending ? "Saving…" : ok ? `Save ${format(when!, "EEE, MMM d")} at ${format(when!, "h:mm a")}` : "Pick a time"}</button>
      <p className="text-center text-xs text-charcoal/60">The customer is not messaged automatically.</p>
      </div>
    </Modal>
  );
}
