import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { differenceInCalendarDays, format } from "date-fns";
import { ArrowDownCircle, ArrowUpCircle, Calculator, CalendarClock, FileText, Landmark, PiggyBank, Scale, TrendingDown, TrendingUp } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ErrorBox, PageHeader, Section, Skeleton } from "../components/ui";
import { useAllOrderFinancials, useExpenses, useExpenseSettings, useMileageLogs, useOrders, usePayments, useProducts, useRefunds, useSettings, useTaxAdjustments, useTaxRows, useTaxSettings, useTaxSummaries } from "../hooks/queries";
import { estimateFederal } from "../lib/incomeTax";
import { summarizeMileage } from "../lib/mileage";
import { fmt, sum, toCents } from "../lib/money";
import { profitBetween } from "../lib/salary";
import { periodRows, salesTaxDue, taxNotCollected } from "../lib/salesTax";
import type { DateRange } from "../lib/dates";

/* Taxes: the short version. Money in, money out, profit, and what to keep aside. Everything is computed live from the
   same rows as Home, Salary, Sales Tax and the Tax Pack, so the numbers always agree. */

const RATES = [0.1, 0.12, 0.22];
const FIRST_YEAR = 2026;

function Tile({ icon: Icon, label, value, note, color, bad }: { icon: LucideIcon; label: string; value: string; note: string; color: string; bad?: boolean }) {
  return (
    <div className="card relative overflow-hidden p-4">
      <i aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: color }} />
      <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-10" style={{ background: color }} />
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color }}><Icon size={14} aria-hidden /> {label}</div>
      <div className={`mt-1 font-display text-3xl font-bold tabular-nums ${bad ? "text-negative" : "text-teal-900"}`}>{value}</div>
      <div className="mt-0.5 text-xs text-charcoal/55">{note}</div>
    </div>
  );
}

const Line = ({ label, hint, value, strong }: { label: string; hint?: string; value: string; strong?: boolean }) => (
  <li className={`flex items-start justify-between gap-3 py-2.5 ${strong ? "font-semibold text-teal-900" : ""}`}>
    <span className="min-w-0">{label}{hint && <span className="block text-xs font-normal text-charcoal/55">{hint}</span>}</span>
    <b className="shrink-0 tabular-nums">{value}</b>
  </li>
);

export function TaxesPage() {
  const now = useMemo(() => new Date(), []);
  // until the April filing date people look at last year; after it, at this year
  const [year, setYear] = useState(() => now.getMonth() < 3 || (now.getMonth() === 3 && now.getDate() <= 15) ? Math.max(FIRST_YEAR, now.getFullYear() - 1) : now.getFullYear());
  const [rate, setRate] = useState(() => { try { const r = Number(localStorage.getItem("pb.taxRate")); return RATES.includes(r) ? r : 0.12; } catch { return 0.12; } });
  const pickRate = (r: number) => { setRate(r); try { localStorage.setItem("pb.taxRate", String(r)); } catch { /* private mode */ } };
  const range = useMemo<DateRange>(() => ({ key: "custom", from: new Date(year, 0, 1), to: new Date(year, 11, 31, 23, 59, 59) }), [year]);

  const fin = useAllOrderFinancials(); const expenses = useExpenses(); const payments = usePayments(); const refunds = useRefunds(); const settings = useSettings();
  const rows = useTaxRows(year); const es = useExpenseSettings(); const miles = useMileageLogs(range);
  const ts = useTaxSettings(); const adj = useTaxAdjustments(); const saved = useTaxSummaries(); const orders = useOrders(); const products = useProducts();
  const all = [fin, expenses, payments, refunds, settings, rows, es, miles, ts, adj, saved, orders, products];

  const money = useMemo(() => fin.data && expenses.data && payments.data && refunds.data
    ? profitBetween({ orders: fin.data, expenses: expenses.data, payments: payments.data, refunds: refunds.data, includeLabor: settings.data?.include_owner_labor ?? false }, range.from, range.to)
    : null, [fin.data, expenses.data, payments.data, refunds.data, settings.data, range]);
  const mileage = useMemo(() => summarizeMileage(miles.data ?? []), [miles.data]);
  const fed = useMemo(() => estimateFederal({ income: money?.sales ?? 0, rows: rows.data ?? [], startupLimit: toCents(es.data?.startup_limit ?? 5000), mileage: toCents(mileage.deduction), rate }), [money, rows.data, es.data, mileage, rate]);

  // sales tax is owed until its return is filed, whatever year is selected
  const sales = useMemo(() => {
    const s = ts.data; if (!s) return null;
    const start = new Date(s.tax_start_date + "T00:00:00");
    const monthly = s.filing_frequency === "monthly";
    const missed = taxNotCollected(orders.data ?? [], products.data ?? [], s);
    const periods = periodRows(monthly ? "month" : "quarter", monthly ? 24 : 12, fin.data ?? [], refunds.data ?? [], adj.data ?? [], saved.data ?? []).filter((p) => p.end >= start)
      .map((p) => ({ ...p, due: salesTaxDue(p.end, s.filing_frequency), filed: !!p.saved?.filed_at,
        // the early orders with no tax belong to the period the permit started in; a manual adjustment there means they were already added
        missed: p.start <= start && p.manual === 0 ? missed.tax : 0 }));
    const open = periods.filter((p) => !p.filed);
    return { periods, collected: sum(open.map((p) => p.liability)), missed: sum(open.map((p) => p.missed)), next: open[open.length - 1] };
  }, [ts.data, orders.data, products.data, fin.data, refunds.data, adj.data, saved.data]);

  if (all.some((q) => q.isLoading)) return <Skeleton rows={8} className="card p-5" />;
  const err = all.find((q) => q.error)?.error;
  if (err || !money || !sales) return <ErrorBox error={err ?? "Could not load the numbers"} />;

  const salesOwed = sales.collected + sales.missed, total = salesOwed + fed.total, loss = money.profit < 0;
  const years = Array.from({ length: Math.max(1, now.getFullYear() - FIRST_YEAR + 1) }, (_, i) => FIRST_YEAR + i).reverse();
  const fedDue = new Date(year + 1, 3, 15);
  const inDays = (d: Date) => { const n = differenceInCalendarDays(d, now); return n < 0 ? "date passed" : n === 0 ? "today" : `in ${n} day${n === 1 ? "" : "s"}`; };

  return (
    <div className="space-y-5">
      <PageHeader title="Taxes" crumbs={["Home", "Taxes"]} actions={
        <div role="group" aria-label="Tax year" className="inline-flex rounded-full border border-ivory-200 bg-white p-1 shadow-sm">
          {years.map((y) => <button key={y} type="button" aria-pressed={y === year} onClick={() => setYear(y)} className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${y === year ? "bg-teal-900 text-white shadow" : "text-teal-900/70 hover:text-teal-900"}`}>{y}</button>)}
        </div>} />

      <div className="relative overflow-hidden rounded-[26px] px-6 py-7 text-white md:px-8" style={{ background: "linear-gradient(125deg,#083838 0%,#0F4C4C 45%,#1c7575 75%,#D4A72C 140%)" }}>
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 right-24 h-56 w-56 rounded-full bg-gold/20" />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[.16em]"><PiggyBank size={13} aria-hidden /> Keep aside for taxes</span>
          <div className="mt-3 font-display text-[clamp(2.6rem,8vw,4.2rem)] font-bold leading-none tabular-nums" data-testid="tax-total">{fmt(total)}</div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-white/15 px-3 py-1">Texas sales tax <b>{fmt(salesOwed)}</b></span>
            <span className="rounded-full bg-white/15 px-3 py-1">Federal {year} (estimate) <b>{fmt(fed.total)}</b></span>
          </div>
          {sales.next && <p className="mt-3 text-sm text-white/85">Next: sales tax return for {sales.next.label}, due <b>{format(sales.next.due, "MMM d, yyyy")}</b> ({inDays(sales.next.due)}).</p>}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Tile icon={ArrowDownCircle} label="Income" value={fmt(money.sales)} note={`${money.orders} orders: food + delivery fees`} color="#15803d" />
        <Tile icon={ArrowUpCircle} label="Expenses" value={fmt(money.costs)} note="Everything the business paid" color="#c2410c" />
        <Tile icon={loss ? TrendingDown : TrendingUp} label={loss ? "Loss" : "Profit"} value={fmt(money.profit)} note="Same as Profit on Home" color={loss ? "#b91c1c" : "#0F4C4C"} bad={loss} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section icon={Landmark} tone="purple" title="Texas sales tax">
          <ul className="divide-y divide-ivory-200 text-sm">
            <Line label="Collected from customers" hint="Not your money: it goes to the state" value={fmt(sales.collected)} />
            {sales.missed > 0 && <Line label="Early October orders (estimate)" hint="The website did not charge tax yet, so it comes out of the business" value={fmt(sales.missed)} />}
            <Line label="To pay" value={fmt(salesOwed)} strong />
          </ul>
          <p className="mt-2 text-xs text-charcoal/55">File every return on time, even when the tax is $0. After filing, press Mark filed on the <Link className="text-teal-700 underline" to="/tax">Sales Tax page</Link>.</p>
        </Section>

        <Section icon={Calculator} tone="orange" title={`Federal tax ${year} (estimate)`}>
          <ul className="divide-y divide-ivory-200 text-sm">
            <Line label="Self-employment tax" hint={fed.selfEmployment ? "Social Security and Medicare, 15.3%" : "Starts at $400 of net earnings"} value={fmt(fed.selfEmployment)} />
            <Line label={`Income tax at ${Math.round(rate * 100)}%`} hint={fed.taxProfit > 0 ? "Depends on the owner's whole tax return" : "No taxable profit so far"} value={fmt(fed.incomeTax)} />
            <Line label="Texas income tax" hint="Texas has none" value={fmt(0)} />
            <Line label="Expected" value={fmt(fed.total)} strong />
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-charcoal/60"><span>Income tax rate:</span>
            {RATES.map((r) => <button key={r} type="button" aria-pressed={r === rate} onClick={() => pickRate(r)} className={`rounded-full border px-3 py-1 font-semibold ${r === rate ? "border-teal-900 bg-teal-900 text-white" : "border-ivory-200 bg-white text-teal-900"}`}>{Math.round(r * 100)}%</button>)}
          </div>
        </Section>

        <Section icon={Scale} tone="teal" title="How taxable profit is counted">
          <ul className="divide-y divide-ivory-200 text-sm">
            <Line label="Income" value={fmt(fed.income)} />
            <Line label="Deductible expenses" value={fmt(-fed.expenses)} />
            {fed.startup > 0 && <Line label="Startup costs" hint="Paid before the business opened" value={fmt(-fed.startup)} />}
            {fed.mileage > 0 && <Line label="Mileage" hint={`${mileage.miles.toFixed(1)} business miles`} value={fmt(-fed.mileage)} />}
            <Line label={fed.taxProfit < 0 ? "Loss for tax" : "Taxable profit"} value={fmt(fed.taxProfit)} strong />
          </ul>
        </Section>

        <Section icon={CalendarClock} tone="blue" title="Dates">
          <ul className="divide-y divide-ivory-200 text-sm">
            {sales.periods.filter((p) => !p.filed).slice().reverse().map((p) => <Line key={p.label} label={format(p.due, "MMM d, yyyy")} hint={`Texas sales tax, ${p.label} · ${inDays(p.due)}`} value={fmt(p.liability + p.missed)} />)}
            <Line label={format(fedDue, "MMM d, yyyy")} hint={`Federal tax return for ${year} · ${inDays(fedDue)}`} value={fmt(fed.total)} />
          </ul>
        </Section>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link to="/expenses?tab=tax" className="btn-gold btn-sm"><FileText size={14} aria-hidden /> Tax Pack for the accountant</Link>
        <Link to="/tax" className="btn-ghost btn-sm"><Landmark size={14} aria-hidden /> Sales tax details</Link>
      </div>
      <p className="rounded-lg bg-ivory-50 px-4 py-2.5 text-xs text-charcoal/70"><b>Estimate, not tax advice.</b> Tips are not counted as income here: ask the accountant how to report the tips that Fady receives, and how his 60% share is paid.</p>
    </div>
  );
}
