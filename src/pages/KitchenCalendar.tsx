import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, addMonths, endOfMonth, format, startOfMonth, startOfWeek, isBefore, startOfDay } from "date-fns";
import { Check, ChevronLeft, ChevronRight, Copy, KeyRound } from "lucide-react";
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

function useClosedDays() {
  return useQuery({ queryKey: ["closed_days"], queryFn: async () => unwrap(await supabase.from("closed_days").select("day, reason, kind").order("day")) as ClosedDay[] });
}

/** Same rule as norm_passcode() in the database: capitals, spaces and symbols do not matter. */
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The passcode customers type for blue days. Saved in day_passcode; the website and create-order check it live. */
function PasscodeCard() {
  const q = useQuery({ queryKey: ["day_passcode"], queryFn: async () => unwrap(await supabase.from("day_passcode").select("passcode, updated_at").eq("id", 1).single()) as { passcode: string; updated_at: string } });
  const write = useWrite();
  const toast = useToast();
  const [next, setNext] = useState("");
  const [copied, setCopied] = useState(false);
  const now = q.data?.passcode ?? "", typed = next.trim();
  const problem = !typed ? "" : !/^[ -~]+$/.test(typed) ? "Use English letters and numbers only." : plain(typed).length < 3 ? "Use at least 3 letters or numbers." : plain(typed) === plain(now) ? "This is already the passcode." : "";
  const save = async () => {
    if (!typed || problem || write.isPending) return;
    try {
      await write.mutateAsync(async () => {
        const rows = unwrap(await supabase.from("day_passcode").update({ passcode: typed, updated_at: new Date().toISOString() }).eq("id", 1).select()) as unknown[];
        if (!rows?.length) throw new Error("The passcode was not saved. Please sign in again.");
      });
      setNext(""); toast.push(`Passcode is now ${typed}. It works on the website right away.`);
    } catch (e) { toast.push((e as Error).message, "err"); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(now); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { toast.push("Could not copy", "err"); }
  };
  return (
    <section className="card h-fit p-4" aria-labelledby="pc-title">
      <h2 id="pc-title" className="mb-3 flex items-center gap-2 font-display text-lg font-semibold text-teal-900"><KeyRound size={18} className="text-[#1d4ed8]" aria-hidden="true" /> Passcode for blue days</h2>
      {q.isLoading ? <Skeleton rows={2} /> : q.error ? <ErrorBox error={q.error} /> : <>
        <div className="flex items-center justify-between gap-2 rounded-xl bg-gradient-to-br from-[#60a5fa] to-[#1d4ed8] p-4 text-white shadow-sm">
          <div className="min-w-0">
            <div className="text-[11px] font-medium uppercase tracking-wide text-white/80">Current passcode</div>
            <div className="break-words text-2xl font-semibold" data-testid="passcode">{now}</div>
          </div>
          <button type="button" onClick={copy} aria-label="Copy passcode" className="shrink-0 rounded-lg bg-white/20 p-2.5 hover:bg-white/30">{copied ? <Check size={18} /> : <Copy size={18} />}</button>
        </div>
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <label htmlFor="new-pc" className="text-xs text-charcoal/60">New passcode</label>
          <div className="mt-1 flex gap-2">
            <input id="new-pc" value={next} onChange={(e) => setNext(e.target.value)} maxLength={40} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="e.g. HappyNewYear" className="min-w-0 flex-1 rounded-lg border border-ivory-200 bg-white px-3 py-2 text-base" />
            <button type="submit" disabled={!typed || !!problem || write.isPending} className="shrink-0 rounded-lg bg-[#1d4ed8] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{write.isPending ? "Saving..." : "Save"}</button>
          </div>
          <p role="status" className="mt-1 min-h-4 text-xs text-negative">{problem}</p>
        </form>
        <p className="mt-1 text-xs text-charcoal/60">Works on the website as soon as you save. The old passcode stops working, also for customers who used it before. Capital letters, spaces and symbols do not matter.</p>
      </>}
    </section>
  );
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

          <PasscodeCard />
        </div>
      )}
    </div>
  );
}
