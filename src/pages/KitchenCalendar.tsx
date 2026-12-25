import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, addMonths, endOfMonth, format, startOfMonth, startOfWeek, isBefore, startOfDay } from "date-fns";
import { ChevronLeft, ChevronRight, KeyRound } from "lucide-react";
import { supabase, unwrap } from "../lib/supabase";
import { useOrders, useWrite } from "../hooks/queries";
import { PageHeader, Skeleton, ErrorBox, useToast } from "../components/ui";

/** Accent colour of this tab. Closed days are red and open days are green, so the tab itself is violet. */
export const CALENDAR_COLOR = "#7c5cb0";

type Kind = "closed" | "passcode";
type DayState = "open" | Kind;
type ClosedDay = { day: string; reason: string; kind: Kind };
/** One tap moves a day to the next state: open, then blue (passcode), then red (closed), then open again. */
const NEXT: Record<DayState, DayState> = { open: "passcode", passcode: "closed", closed: "open" };
const SAID: Record<DayState, string> = { open: "is open again", passcode: "is blue: customers need the passcode", closed: "is closed on the website" };
const LOOK: Record<DayState, string> = {
  open: "bg-positive/10 text-teal-900 hover:bg-positive/20",
  passcode: "bg-gradient-to-br from-[#60a5fa] to-[#1d4ed8] text-white shadow-sm hover:brightness-110",
  closed: "bg-negative text-white shadow-sm hover:brightness-110",
};
const key = (d: Date) => format(d, "yyyy-MM-dd");
const noon = (day: string) => new Date(`${day}T12:00:00`);

function useClosedDays() {
  return useQuery({ queryKey: ["closed_days"], queryFn: async () => unwrap(await supabase.from("closed_days").select("day, reason, kind").order("day")) as ClosedDay[] });
}

export function KitchenCalendarPage() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [reason, setReason] = useState("");
  const closedQ = useClosedDays();
  const ordersQ = useOrders({ limit: 500 });
  const write = useWrite();
  const toast = useToast();
  const qc = useQueryClient();
  // Taps show at once and are saved one after the other, so tapping twice quickly really means "red".
  const [draft, setDraft] = useState<Record<string, DayState>>({});
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef<Record<string, number>>({});
  const taps = useRef(0);

  const today = startOfDay(new Date());
  const closed = useMemo(() => new Map((closedQ.data ?? []).map((c) => [c.day, c])), [closedQ.data]);
  const booked = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of ordersQ.data ?? []) {
      if (!o.requested_at || o.status === "cancelled") continue;
      const k = key(new Date(o.requested_at));
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  }, [ordersQ.data]);

  const first = startOfWeek(month);
  const weeks: Date[][] = [];
  for (let d = first; d <= endOfMonth(month); d = addDays(d, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));

  const shown = useRef(draft); shown.current = draft;
  const stateOf = (k: string): DayState => shown.current[k] ?? closed.get(k)?.kind ?? "open";
  const setDays = (days: Date[], to: DayState, msg: string) => {
    const keys = days.filter((d) => !isBefore(d, today)).map(key), tap = ++taps.current, why = reason.trim();
    if (!keys.length) return;
    shown.current = { ...shown.current, ...Object.fromEntries(keys.map((k) => [k, to])) };
    setDraft(shown.current);
    for (const k of keys) latest.current[k] = tap;
    queue.current = queue.current.then(async () => {
      const mine = () => keys.filter((k) => latest.current[k] === tap);
      let err = "";
      try {
        await write.mutateAsync(async () => {
          if (to === "open") unwrap(await supabase.from("closed_days").delete().in("day", keys).select());
          else unwrap(await supabase.from("closed_days").upsert(keys.map((day) => ({ day, kind: to, reason: why })), { onConflict: "day" }).select());
        });
      } catch (e) { err = (e as Error).message; }
      if (!mine().length) return; // tapped again meanwhile: the next save speaks for this day
      await qc.refetchQueries({ queryKey: ["closed_days"] });
      const done = mine();
      setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !done.includes(k))));
      if (err) toast.push(err, "err"); else if (done.length) toast.push(msg);
    });
  };
  const toggle = (d: Date) => {
    const to = NEXT[stateOf(key(d))];
    setDays([d], to, `${format(d, "EEE, MMM d")} ${SAID[to]}`);
  };

  const upcoming = (closedQ.data ?? []).filter((c) => c.day >= key(today));

  return (
    <div>
      <PageHeader title="Kitchen Calendar" crumbs={["Home", "Kitchen Calendar"]} />
      <p className="mb-4 max-w-2xl text-sm text-charcoal/70">Tap a day to change it on the website. <b className="text-[#1d4ed8]">1 tap: blue</b>, customers need the passcode. <b className="text-negative">2 taps: red</b>, fully booked. <b className="text-positive">3 taps: open again.</b> Orders already placed are not touched.</p>
      {closedQ.isLoading ? <Skeleton rows={6} /> : closedQ.error ? <ErrorBox error={closedQ.error} /> : (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <section className="card p-4">
            <div className="mb-3 flex items-center justify-between">
              <button className="rounded-lg p-2 hover:bg-ivory-200" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"><ChevronLeft size={20} /></button>
              <h2 className="font-display text-xl font-semibold" style={{ color: CALENDAR_COLOR }}>{format(month, "MMMM yyyy")}</h2>
              <button className="rounded-lg p-2 hover:bg-ivory-200" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"><ChevronRight size={20} /></button>
            </div>
            <div className="mb-3 flex items-center gap-2 text-xs">
              <label className="shrink-0 text-charcoal/60" htmlFor="why">Note (only you see it)</label>
              <input id="why" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. travelling" maxLength={80} className="min-w-0 flex-1 rounded-lg border border-ivory-200 bg-white px-2 py-1.5 text-sm" />
            </div>
            <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_3rem] gap-1 text-center text-[11px] uppercase tracking-wide text-charcoal/50 sm:grid-cols-[repeat(7,minmax(0,1fr))_4rem]">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d}>{d}</div>)}<div />
            </div>
            <div className="mt-1 flex flex-col gap-1">
              {weeks.map((w) => {
                const future = w.filter((d) => !isBefore(d, today) && d.getMonth() === month.getMonth());
                const allClosed = future.length > 0 && future.every((d) => stateOf(key(d)) === "closed");
                return (
                  <div key={key(w[0])} className="grid grid-cols-[repeat(7,minmax(0,1fr))_3rem] items-stretch gap-1 sm:grid-cols-[repeat(7,minmax(0,1fr))_4rem]">
                    {w.map((d) => {
                      const k = key(d), inMonth = d.getMonth() === month.getMonth(), past = isBefore(d, today), state = stateOf(k), isClosed = state === "closed", n = booked.get(k) ?? 0, isToday = k === key(today);
                      if (!inMonth) return <div key={k} />;
                      const cls = past ? "bg-ivory-200/40 text-charcoal/30"
                        : LOOK[state];
                      return (
                        <button key={k} disabled={past} onClick={() => toggle(d)}
                          title={past ? "" : `${state === "open" ? "Open. Tap for blue (passcode)." : isClosed ? "Closed. Tap to open." : "Passcode needed. Tap to close."}${closed.get(k)?.reason ? ` Note: ${closed.get(k)!.reason}` : ""}`}
                          aria-label={`${format(d, "EEEE, MMMM d")}, ${past ? "past" : state === "passcode" ? "passcode needed" : state}${n ? `, ${n} order${n > 1 ? "s" : ""}` : ""}`}
                          className={`flex min-h-[3.75rem] flex-col items-center justify-center rounded-lg border text-sm font-medium transition sm:min-h-[4.5rem] ${isToday ? "border-2 border-gold" : "border-transparent"} ${cls}`}>
                          <span>{d.getDate()}</span>
                          {isClosed && !past && <span className="text-[9px] font-semibold uppercase leading-none sm:text-[10px]">Closed</span>}
                          {state === "passcode" && !past && <KeyRound size={12} aria-hidden="true" />}
                          <span title={`${n} order${n === 1 ? "" : "s"}`} className={`mt-0.5 min-w-[1.4rem] rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${n > 0 ? "bg-gold text-charcoal" : state !== "open" && !past ? "bg-white/25 text-white" : "bg-charcoal/10 text-charcoal/40"}`}>{n}</span>
                        </button>
                      );
                    })}
                    <button disabled={!future.length} onClick={() => setDays(future, allClosed ? "open" : "closed", allClosed ? "Week reopened" : "Week closed on the website")}
                      className="rounded-lg px-1 text-[10px] font-medium leading-tight hover:bg-ivory-200 disabled:opacity-30 sm:text-xs" style={{ color: CALENDAR_COLOR }}>
                      {allClosed ? "Open week" : "Close week"}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-4 text-xs text-charcoal/60">
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-positive/20" /> Open</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-full bg-gold" /> Orders placed for that day (grey 0 = none yet)</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-[#1d4ed8]" /> Passcode needed (blue on the website)</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-negative" /> Closed (red on the website)</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded border-2 border-gold" /> Today</span>
            </div>
            <p className="mt-2 text-xs text-charcoal/50">Customers can only book from tomorrow, so changing today does not open or close it on the website; it is there for your own planning.</p>
          </section>

          <section className="card h-fit p-4">
            <h2 className="mb-2 font-display text-lg font-semibold text-teal-900">Blue and red days coming up</h2>
            {upcoming.length === 0 ? <p className="text-sm text-charcoal/60">Every day is open.</p> : (
              <ul className="divide-y divide-ivory-200">
                {upcoming.map((c) => (
                  <li key={c.day} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0"><i className={`mr-2 inline-block h-3 w-3 rounded align-[-1px] ${c.kind === "passcode" ? "bg-[#1d4ed8]" : "bg-negative"}`} /><b>{format(noon(c.day), "EEE, MMM d")}</b> <span className="text-xs text-charcoal/60">{c.kind === "passcode" ? "Passcode" : "Closed"}</span>{c.reason && <span className="block text-xs text-charcoal/50">{c.reason}</span>}</span>
                    <button className="rounded-lg px-2 py-1 text-xs font-medium text-positive hover:bg-positive/10" onClick={() => setDays([noon(c.day)], "open", `${format(noon(c.day), "EEE, MMM d")} is open again`)}>Reopen</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
