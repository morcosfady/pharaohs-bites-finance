import { useMemo, useState } from "react";
import { Wallet, TrendingUp, TrendingDown, Info, Plus, Trash2, HandCoins, Scale, CalendarRange } from "lucide-react";
import { Section, Skeleton, ErrorBox, Modal, Field } from "../components/ui";
import { useAllOrderFinancials, useExpenses, usePayments, useRefunds, useSettings, useSalaryPayouts, useWrite } from "../hooks/queries";
import { supabase, unwrap } from "../lib/supabase";
import { toCents } from "../lib/money";
import type { SalaryPayout } from "../lib/types";
import { PEOPLE, splitProfit, profitBetween, monthlyRows, type SalaryData } from "../lib/salary";
import { fmt } from "../lib/money";

/* Salary: the estimated net profit (same as Home's Profit) split 60% Fady / 40% Howaida.
   Recalculates by itself whenever an order or expense changes. */

type Scope = "month" | "year" | "all";
const SCOPES: { key: Scope; label: string }[] = [{ key: "month", label: "This month" }, { key: "year", label: "This year" }, { key: "all", label: "All time" }];
const TEAL = "#0F4C4C";
const COLORS = { fady: { from: "#0F4C4C", to: "#1c7575", soft: "#e3efee" }, howaida: { from: "#b8860b", to: "#D4A72C", soft: "#f7efd6" } };

export function SalaryPage() {
  const [scope, setScope] = useState<Scope>(() => { try { return (localStorage.getItem("pb.salaryScope") as Scope) || "year"; } catch { return "year"; } });
  const pick = (s: Scope) => { setScope(s); try { localStorage.setItem("pb.salaryScope", s); } catch { /* private mode */ } };
  const orders = useAllOrderFinancials();
  const expenses = useExpenses();
  const payments = usePayments();
  const refunds = useRefunds();
  const settings = useSettings();
  const now = useMemo(() => new Date(), []);

  const data = useMemo<SalaryData | null>(() => orders.data && expenses.data && payments.data && refunds.data
    ? { orders: orders.data, expenses: expenses.data, payments: payments.data, refunds: refunds.data, includeLabor: settings.data?.include_owner_labor ?? false }
    : null, [orders.data, expenses.data, payments.data, refunds.data, settings.data]);

  const result = useMemo(() => {
    if (!data) return null;
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const from = scope === "month" ? new Date(now.getFullYear(), now.getMonth(), 1) : scope === "year" ? new Date(now.getFullYear(), 0, 1) : new Date(2020, 0, 1);
    const r = profitBetween(data, from, end);
    return { ...r, ...splitProfit(r.profit) };
  }, [data, scope, now]);
  const payouts = useSalaryPayouts();
  const allTime = useMemo(() => data ? splitProfit(profitBetween(data, new Date(2020, 0, 1), new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)).profit) : null, [data, now]);
  const rows = useMemo(() => {
    if (!data) return [];
    const all = monthlyRows(data, now.getFullYear(), now);
    const first = all.findIndex((r) => r.sales !== 0 || r.costs !== 0); // skip empty months before the business started
    return (first < 0 ? all.slice(-1) : all.slice(first)).reverse();
  }, [data, now]);

  const q = [orders, expenses, payments, refunds];
  if (q.some((x) => x.isLoading)) return <Skeleton rows={8} />;
  const err = q.find((x) => x.error)?.error;
  if (err || !result) return <ErrorBox error={err} />;

  const loss = result.profit < 0;
  const label = SCOPES.find((s) => s.key === scope)!.label.toLowerCase();
  const includeLabor = settings.data?.include_owner_labor ?? false;

  return (
    <div className="space-y-5">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-[26px] px-6 py-7 text-white md:px-8" style={{ background: loss ? "linear-gradient(125deg,#3a1d1d 0%,#5c2a2a 45%,#0F4C4C 110%)" : "linear-gradient(125deg,#083838 0%,#0F4C4C 45%,#1c7575 75%,#D4A72C 140%)" }}>
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 right-24 h-56 w-56 rounded-full bg-gold/20" />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[.16em]"><Wallet size={13} /> Salary · {label}</span>
          <div className="mt-3 text-sm text-white/75">{loss ? "Estimated loss to share" : "Estimated profit to share"}</div>
          <div className="font-display text-[clamp(2.6rem,8vw,4.2rem)] font-bold leading-none tabular-nums">{fmt(result.profit)}</div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-white/15 px-3 py-1">Money in <b>{fmt(result.sales)}</b></span>
            <span className="rounded-full bg-white/15 px-3 py-1">Costs <b>{fmt(result.costs)}</b></span>
            <span className="rounded-full bg-white/15 px-3 py-1"><b>{result.orders}</b> orders</span>
          </div>
          {loss && <p className="mt-3 max-w-xl text-sm text-white/85">Nothing to pay out yet. The business needs <b>{fmt(-result.profit)}</b> more profit {scope === "month" ? "this month" : scope === "year" ? "this year" : "overall"} to break even, then the split starts paying.</p>}
        </div>
      </div>

      {/* Scope switch */}
      <div role="tablist" aria-label="Period" className="inline-flex rounded-full border border-ivory-200 bg-white p-1 shadow-sm">
        {SCOPES.map((s) => (
          <button key={s.key} role="tab" aria-selected={scope === s.key} onClick={() => pick(s.key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${scope === s.key ? "text-white shadow" : "text-teal-900/70 hover:text-teal-900"}`}
            style={scope === s.key ? { background: `linear-gradient(120deg,${TEAL},#1c7575)` } : undefined}>{s.label}</button>
        ))}
      </div>

      {/* Two profiles */}
      <div className="grid gap-4 sm:grid-cols-2">
        {PEOPLE.map((p) => {
          const amt = result[p.key];
          const c = COLORS[p.key];
          return (
            <div key={p.key} className="card relative overflow-hidden p-5">
              <i aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: `linear-gradient(90deg,${c.from},${c.to})` }} />
              <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full" style={{ background: c.soft }} />
              <div className="relative flex items-center gap-3">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full font-display text-2xl font-bold text-white shadow" style={{ background: `linear-gradient(135deg,${c.from},${c.to})` }}>{p.name[0]}</span>
                <div className="min-w-0">
                  <div className="font-display text-xl font-semibold text-teal-900">{p.name}</div>
                  <div className="text-xs text-charcoal/55">{p.role}</div>
                </div>
                <span className="ml-auto rounded-full px-3 py-1 text-sm font-bold text-white" style={{ background: `linear-gradient(120deg,${c.from},${c.to})` }}>{Math.round(p.share * 100)}%</span>
              </div>
              <div className="relative mt-4">
                <div className="text-xs font-medium uppercase tracking-wider text-charcoal/50">{amt < 0 ? "Share of the loss" : `Earned ${label}`}</div>
                <div className={`font-display text-4xl font-bold tabular-nums ${amt < 0 ? "text-negative" : "text-teal-900"}`}>{fmt(amt)}</div>
                <div className="mt-1 text-xs text-charcoal/55">{amt < 0 ? "Nothing to pay out yet" : `${Math.round(p.share * 100)}% of ${fmt(result.profit)} profit`}</div>
              </div>
              <PaidBox person={p.key} name={p.name} payouts={(payouts.data ?? []).filter((x) => x.person === p.key)} earnedAllTime={allTime ? allTime[p.key] : 0} color={c} />
            </div>
          );
        })}
      </div>

      {/* Split bar */}
      <Section icon={Scale} tone="purple" title="The split">
        <div className="flex h-9 overflow-hidden rounded-full text-sm font-semibold text-white">
          <div className="flex items-center justify-center" style={{ width: "60%", background: `linear-gradient(90deg,${COLORS.fady.from},${COLORS.fady.to})` }}>Fady 60%</div>
          <div className="flex items-center justify-center" style={{ width: "40%", background: `linear-gradient(90deg,${COLORS.howaida.from},${COLORS.howaida.to})` }}>Howaida 40%</div>
        </div>
        <p className="mt-3 text-xs text-charcoal/55">Profit = money in (food sales + delivery fees) minus all costs (ingredients, packaging, delivery, fees, ads and other expenses). Same number as Profit on Home. Sales tax and tips are never counted.</p>
      </Section>

      {/* Month by month */}
      <Section icon={CalendarRange} tone="teal" title={`Month by month · ${now.getFullYear()}`}>
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="bg-ivory-50 text-left text-[11px] uppercase tracking-wider text-teal-900/60">
              <th className="px-5 py-2 font-semibold">Month</th><th className="px-2 py-2 text-right font-semibold">Profit</th><th className="px-2 py-2 text-right font-semibold">Fady</th><th className="px-5 py-2 text-right font-semibold">Howaida</th>
            </tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.month.toISOString()} className="border-t border-ivory-200/70 hover:bg-ivory-50">
                  <td className="px-5 py-2 font-medium text-teal-900">{r.month.toLocaleString("en-US", { month: "short" })}{i === 0 && <span className="ml-1.5 rounded-full bg-gold-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#8a6a10]">so far</span>}</td>
                  <td className={`px-2 py-2 text-right font-semibold tabular-nums ${r.profit < 0 ? "text-negative" : "text-teal-900"}`}>
                    <span className="inline-flex items-center gap-1">{r.profit > 0 ? <TrendingUp size={12} className="text-positive" /> : r.profit < 0 ? <TrendingDown size={12} /> : null}{fmt(r.profit)}</span>
                  </td>
                  <td className={`px-2 py-2 text-right tabular-nums ${r.fady < 0 ? "text-negative/80" : ""}`}>{fmt(r.fady)}</td>
                  <td className={`px-5 py-2 text-right tabular-nums ${r.howaida < 0 ? "text-negative/80" : ""}`}>{fmt(r.howaida)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <p className="flex gap-2 text-xs text-charcoal/50"><Info size={14} className="mt-0.5 shrink-0" />
        <span>Each person's share of the estimated profit, not payroll or a tax figure. Howaida is the legal owner, so ask the accountant how Fady's share should be paid and reported.{includeLabor && " Owner labor is turned on in Settings, so profit already has labor taken out: this split comes on top of it."}</span>
      </p>
    </div>
  );
}

/* "Paid" box under each profile: total paid so far (all time), what is still owed, and + Add payment. */
function PaidBox({ person, name, payouts, earnedAllTime, color }: { person: "fady" | "howaida"; name: string; payouts: SalaryPayout[]; earnedAllTime: number; color: { from: string; to: string; soft: string } }) {
  const write = useWrite();
  const [open, setOpen] = useState(false);
  const [show, setShow] = useState(false);
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const [f, setF] = useState({ amount: "", paid_on: iso, note: "" });
  const [err, setErr] = useState("");
  const paid = payouts.reduce((s, x) => s + toCents(x.amount), 0);
  const owed = Math.max(0, earnedAllTime) - paid;

  const save = async () => {
    const amount = Number(f.amount);
    if (!(amount > 0)) { setErr("Enter an amount above $0."); return; }
    setErr("");
    try {
      await write.mutateAsync(async () => unwrap(await supabase.from("salary_payouts").insert({ person, amount: Math.round(amount * 100) / 100, paid_on: f.paid_on, note: f.note.trim() }).select("id")));
      setOpen(false); setF({ amount: "", paid_on: iso, note: "" });
    } catch (e) { setErr((e as Error).message); }
  };
  const remove = async (x: SalaryPayout) => {
    if (!window.confirm(`Remove the ${fmt(toCents(x.amount))} payment of ${x.paid_on}?`)) return;
    await write.mutateAsync(async () => unwrap(await supabase.from("salary_payouts").update({ deleted_at: new Date().toISOString() }).eq("id", x.id).select("id")));
  };

  return (
    <div className="relative mt-4 rounded-2xl border p-3" style={{ background: color.soft, borderColor: "rgba(15,76,76,.08)" }}>
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white" style={{ background: `linear-gradient(135deg,${color.from},${color.to})` }}><HandCoins size={17} /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-charcoal/60">Paid so far</div>
          <div className="font-display text-2xl font-bold leading-tight tabular-nums text-teal-900">{fmt(paid)}</div>
        </div>
        <button type="button" className="btn-gold btn-sm" onClick={() => setOpen(true)} aria-label={`Add a payment to ${name}`}><Plus size={15} /> Add</button>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-charcoal/60">
        <span>{owed > 0 ? <>Still owed <b className="text-teal-900">{fmt(owed)}</b> (all time)</> : owed < 0 ? <>Paid <b className="text-negative">{fmt(-owed)}</b> more than earned</> : earnedAllTime > 0 ? "All paid up" : "Nothing earned yet (loss so far)"}</span>
        {payouts.length > 0 && <button type="button" className="font-medium text-teal-800 underline" onClick={() => setShow((v) => !v)}>{show ? "Hide" : `${payouts.length} payment${payouts.length === 1 ? "" : "s"}`}</button>}
      </div>
      {show && (
        <ul className="mt-2 divide-y divide-ivory-200 rounded-xl bg-white/80 text-sm">
          {payouts.map((x) => (
            <li key={x.id} className="flex items-center gap-2 px-3 py-2">
              <span className="w-20 shrink-0 text-xs text-charcoal/60">{x.paid_on}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-charcoal/70">{x.note}</span>
              <b className="tabular-nums text-teal-900">{fmt(toCents(x.amount))}</b>
              <button type="button" className="p-1 text-charcoal/40 hover:text-negative" aria-label="Remove payment" onClick={() => remove(x)}><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={`Add a payment to ${name}`}>
        <div className="space-y-3">
          <Field label="Amount paid ($)"><input className="input" type="number" inputMode="decimal" min="0" step="0.01" autoFocus value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Date"><input className="input" type="date" value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} /></Field>
          <Field label="Note (optional)" hint="For example: Zelle, cash, December share"><input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
          {err && <p className="text-sm text-negative">{err}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className="btn-gold btn-sm" disabled={write.isPending} onClick={save}>{write.isPending ? "Saving…" : "Save payment"}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
