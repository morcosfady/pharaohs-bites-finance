import { useMemo, useState } from "react";
import { ResponsiveContainer, ComposedChart, Area, Line, XAxis, YAxis, Tooltip as RTooltip, CartesianGrid, BarChart, Bar, Cell, PieChart, Pie, LabelList } from "recharts";
import { TrendingUp, TrendingDown, Minus, Crown, Users, Truck, CalendarDays, ShoppingBag, ChartLine, Receipt, Trophy } from "lucide-react";
import { KpiCard, Section, Skeleton, ErrorBox } from "../components/ui";
import { useAllOrderFinancials, useRefunds, useProductSales } from "../hooks/queries";
import { buildBuckets, defaultCount, monthsOfYear, byWeekday, customerKey, orderSales, refundSales, type Period, type Bucket } from "../lib/salesTrend";
import { REVENUE_STATUSES } from "../lib/metrics";
import { fmt, toCents, change, pct } from "../lib/money";
import type { DateRange } from "../lib/dates";

/* Sales: everything customers paid, by week / month / year (owner rule 2026-12-22):
   order totals = dishes after discounts + delivery + sales tax + tips, minus refunds. */

const PERIODS: { key: Period; label: string; noun: string }[] = [
  { key: "week", label: "Weekly", noun: "week" },
  { key: "month", label: "Monthly", noun: "month" },
  { key: "year", label: "Yearly", noun: "year" },
];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TEAL = "#0F4C4C", GOLD = "#D4A72C";
// Dollar label above each bar: "$289", "$1.2k"; nothing for empty periods.
const barLabel = (v: unknown) => { const n = Number(v); if (!n) return ""; return n >= 1000 ? `$${(n / 1000).toFixed(1)}k` : `$${Math.round(n)}`; };
const LABEL = { fontSize: 10, fontWeight: 700, fill: "#0F4C4C", stroke: "#fff", strokeWidth: 3, paintOrder: "stroke" } as const;

function Change({ cur, prev }: { cur: number; prev: number }) {
  if (cur === 0 && prev === 0) return <span className="text-charcoal/40">—</span>;
  const ch = change(cur, prev);
  if (ch == null) return <span className="text-charcoal/50">new</span>;
  const Icon = ch > 0 ? TrendingUp : ch < 0 ? TrendingDown : Minus;
  return <span className={`inline-flex items-center gap-1 font-medium ${ch > 0 ? "text-positive" : ch < 0 ? "text-negative" : "text-charcoal/50"}`}><Icon size={12} />{pct(Math.abs(ch), 0)}</span>;
}

export function SalesTrendsPage() {
  const [period, setPeriod] = useState<Period>(() => { try { return (localStorage.getItem("pb.salesPeriod") as Period) || "week"; } catch { return "week"; } });
  const [kind, setKind] = useState<"line" | "bar">(() => { try { return localStorage.getItem("pb.salesChart") === "bar" ? "bar" : "line"; } catch { return "line"; } });
  const pickKind = (k: "line" | "bar") => { setKind(k); try { localStorage.setItem("pb.salesChart", k); } catch { /* private mode */ } };
  const pick = (p: Period) => { setPeriod(p); try { localStorage.setItem("pb.salesPeriod", p); } catch { /* private mode */ } };
  const orders = useAllOrderFinancials();
  const refunds = useRefunds();
  const now = useMemo(() => new Date(), []);

  const buckets = useMemo<Bucket[]>(() => orders.data && refunds.data
    ? buildBuckets(orders.data, refunds.data, period, now, defaultCount(orders.data, period, now)) : [], [orders.data, refunds.data, period, now]);
  const cur = buckets[buckets.length - 1];
  const prev = buckets[buckets.length - 2];
  const noun = PERIODS.find((p) => p.key === period)!.noun;

  // Dishes sold in the current period.
  // Top dishes: all time (owner asked, Dec 12).
  const allRange = useMemo<DateRange>(() => ({ key: "custom", from: new Date(2020, 0, 1), to: new Date(now.getFullYear() + 1, 11, 31) }), [now]);
  const dishes = useProductSales(allRange);
  const topDishes = useMemo(() => {
    const m = new Map<string, { name: string; units: number; sales: number }>();
    for (const s of dishes.data ?? []) {
      if (!REVENUE_STATUSES.includes(s.status)) continue;
      const k = s.product_name ?? "Other";
      const r = m.get(k) ?? { name: k, units: 0, sales: 0 };
      r.units += s.quantity - s.refunded_qty; r.sales += toCents(s.line_total) - toCents(s.line_discount);
      m.set(k, r);
    }
    return [...m.values()].sort((a, b) => b.sales - a.sales).slice(0, 5);
  }, [dishes.data]);

  const year = now.getFullYear();
  const yearLine = useMemo(() => {
    if (!orders.data || !refunds.data) return [];
    const a = monthsOfYear(orders.data, refunds.data, year), b = monthsOfYear(orders.data, refunds.data, year - 1);
    return MONTHS.map((name, i) => ({ name, thisYear: i <= now.getMonth() ? a[i] / 100 : null, lastYear: b[i] / 100 }));
  }, [orders.data, refunds.data, year, now]);

  const chart = buckets.map((b, i) => ({
    name: b.label, sales: b.sales / 100, orders: b.orders,
    // the current period is "so far": draw its segment dashed
    solid: b.partial ? null : b.sales / 100, sofar: i >= buckets.length - 2 ? b.sales / 100 : null,
  }));

  const totals = useMemo(() => {
    const rev = (orders.data ?? []).filter((o) => !o.deleted_at && REVENUE_STATUSES.includes(o.status));
    const ytd = rev.filter((o) => new Date(o.created_at).getFullYear() === year);
    const ytdSales = ytd.reduce((s, o) => s + orderSales(o), 0)
      - (refunds.data ?? []).filter((r) => !r.voided_at && new Date(r.refunded_at).getFullYear() === year).reduce((s, r) => s + refundSales(r), 0);
    const people = new Set(ytd.map(customerKey));
    const counts = new Map<string, number>();
    for (const o of ytd) { const k = customerKey(o); counts.set(k, (counts.get(k) ?? 0) + 1); }
    const repeat = [...counts.values()].filter((n) => n > 1).length;
    const delivery = rev.filter((o) => o.delivery_method !== "pickup").length;
    return { ytdSales, ytdOrders: ytd.length, customers: people.size, repeat, delivery, pickup: rev.length - delivery, all: rev };
  }, [orders.data, refunds.data, year]);

  const best = buckets.reduce<Bucket | null>((b, x) => (!b || x.sales > b.sales ? x : b), null);
  const weekdays = useMemo(() => byWeekday(totals.all), [totals.all]);
  const busiest = weekdays.reduce((b, x) => (x.sales > b.sales ? x : b), weekdays[0]);

  if (orders.isLoading || refunds.isLoading) return <Skeleton rows={8} />;
  if (orders.error || refunds.error) return <ErrorBox error={orders.error ?? refunds.error} />;

  return (
    <div className="space-y-5">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-[26px] px-6 py-7 text-white md:px-8" style={{ background: "linear-gradient(125deg,#083838 0%,#0F4C4C 45%,#1c7575 75%,#D4A72C 140%)" }}>
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 right-24 h-56 w-56 rounded-full bg-gold/20" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[.16em]"><CalendarDays size={13} /> Sales · {year}</span>
            <div className="mt-3 font-display text-[clamp(2.6rem,8vw,4.2rem)] font-bold leading-none tabular-nums">{fmt(totals.ytdSales)}</div>
            <p className="mt-2 text-sm text-white/80">Everything customers paid this year: dishes, delivery, sales tax and tips, after discounts and refunds.</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-white/15 px-3 py-1"><b>{totals.ytdOrders}</b> orders</span>
              <span className="rounded-full bg-white/15 px-3 py-1"><b>{fmt(totals.ytdOrders ? Math.round(totals.ytdSales / totals.ytdOrders) : 0)}</b> avg order</span>
              <span className="rounded-full bg-white/15 px-3 py-1"><b>{totals.customers}</b> customers · <b>{totals.repeat}</b> ordered more than once</span>
            </div>
          </div>
          {cur && (
            <div className="rounded-2xl bg-white/12 px-5 py-4 text-center backdrop-blur-sm" style={{ background: "rgba(255,255,255,.12)" }}>
              <div className="text-[11px] font-semibold uppercase tracking-[.16em] text-white/70">This {noun} so far</div>
              <div className="mt-1 font-display text-3xl font-bold tabular-nums">{fmt(cur.sales)}</div>
              <div className="mt-1 text-xs text-white/80">{cur.orders} order{cur.orders === 1 ? "" : "s"} · last {noun} {fmt(prev?.sales ?? 0)}</div>
            </div>
          )}
        </div>
      </div>

      {/* Week / Month / Year switch */}
      <div role="tablist" aria-label="Group sales by" className="inline-flex rounded-full border border-ivory-200 bg-white p-1 shadow-sm">
        {PERIODS.map((p) => (
          <button key={p.key} role="tab" aria-selected={period === p.key} onClick={() => pick(p.key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${period === p.key ? "text-white shadow" : "text-teal-900/70 hover:text-teal-900"}`}
            style={period === p.key ? { background: `linear-gradient(120deg,${TEAL},#1c7575)` } : undefined}>{p.label}</button>
        ))}
      </div>

      {/* KPI tiles */}
      {cur && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <KpiCard label={`Sales this ${noun}`} value={cur.sales} prev={prev?.sales ?? null} spark={buckets.map((b) => b.sales)} />
          <KpiCard label={`Orders this ${noun}`} value={cur.orders} prev={prev?.orders ?? null} kind="int" spark={buckets.map((b) => b.orders)} />
          <KpiCard label="Average order" value={cur.orders ? cur.aov : null} prev={prev?.orders ? prev.aov : null} />
          <Tile icon={<Crown size={14} />} color={GOLD} label={`Best ${noun}`} value={best && best.sales > 0 ? fmt(best.sales) : "None yet"} caption={best && best.sales > 0 ? `${best.label} · ${best.orders} order${best.orders === 1 ? "" : "s"}` : "No sales in this view"} />
          <Tile icon={<Users size={14} />} color="#534AB7" label={`Customers this ${noun}`} value={String(cur.newCustomers + cur.returning)} caption={`${cur.newCustomers} new · ${cur.returning} returning`} />
          <Tile icon={<CalendarDays size={14} />} color="#D85A30" label="Most orders placed on" value={busiest && busiest.orders ? busiest.day : "None yet"} caption={busiest && busiest.orders ? `${fmt(busiest.sales)} from ${busiest.orders} order${busiest.orders === 1 ? "" : "s"} (all time)` : ""} />
        </div>
      )}

      {/* Main line chart */}
      <Section icon={ChartLine} tone="green" title={period === "year" ? `${year} vs ${year - 1}, month by month` : `Sales ${PERIODS.find((p) => p.key === period)!.label.toLowerCase()}`}
        right={<span className="text-xs text-charcoal/50">{period === "year" ? "" : `last ${buckets.length} ${noun}s`}</span>}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Pills label="Chart type" value={kind} onChange={pickKind} options={[{ key: "line", label: "Line" }, { key: "bar", label: "Bars" }]} />
          <Pills label="Group by" value={period} onChange={pick} options={PERIODS.map((p) => ({ key: p.key, label: p.label }))} />
        </div>
        <div className="h-72 md:h-80">
          <ResponsiveContainer width="100%" height="100%">
            {period === "year" && kind === "bar" ? (
              <ComposedChart data={yearLine} margin={{ left: 0, right: 8, top: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5ddc7" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} width={52} tickFormatter={(v) => "$" + v} />
                <RTooltip cursor={{ fill: "rgba(212,167,44,.08)" }} formatter={(v: unknown, n: unknown) => [v == null ? "—" : fmt(Math.round(Number(v) * 100)), n === "thisYear" ? String(year) : String(year - 1)]} />
                <Bar dataKey="lastYear" fill="#c9d3d1" radius={[4, 4, 0, 0]} name="lastYear" />
                <Bar dataKey="thisYear" fill={GOLD} radius={[4, 4, 0, 0]} name="thisYear"><LabelList dataKey="thisYear" position="top" formatter={barLabel} style={LABEL} /></Bar>
              </ComposedChart>
            ) : period !== "year" && kind === "bar" ? (
              <ComposedChart data={chart} margin={{ left: 0, right: 4, top: 18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5ddc7" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={14} />
                <YAxis yAxisId="s" tick={{ fontSize: 11 }} width={52} tickFormatter={(v) => "$" + v} />
                <YAxis yAxisId="o" orientation="right" tick={{ fontSize: 11 }} width={28} allowDecimals={false} />
                <RTooltip cursor={{ fill: "rgba(212,167,44,.08)" }} formatter={(v: unknown, n: unknown) => n === "orders" ? [Number(v), "Orders"] : n === "sales" ? [fmt(Math.round(Number(v) * 100)), "Sales"] : [null, null]} />
                <Bar yAxisId="s" dataKey="sales" radius={[6, 6, 0, 0]} name="sales">
                  <LabelList dataKey="sales" position="top" formatter={barLabel} style={LABEL} />
                  {chart.map((_, i) => <Cell key={i} fill={GOLD} fillOpacity={i === chart.length - 1 ? 0.45 : 1} />)}
                </Bar>
                <Line yAxisId="o" type="monotone" dataKey="orders" stroke={TEAL} strokeOpacity={0.6} strokeWidth={1.5} dot={{ r: 2.5, fill: TEAL }} name="orders" />
              </ComposedChart>
            ) : period === "year" ? (
              <ComposedChart data={yearLine} margin={{ left: 0, right: 8, top: 10 }}>
                <defs><linearGradient id="sy" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={GOLD} stopOpacity=".45" /><stop offset="100%" stopColor={GOLD} stopOpacity="0" /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5ddc7" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} width={52} tickFormatter={(v) => "$" + v} />
                <RTooltip formatter={(v: unknown, n: unknown) => [v == null ? "—" : fmt(Math.round(Number(v) * 100)), n === "thisYear" ? String(year) : String(year - 1)]} />
                <Line type="monotone" dataKey="lastYear" stroke="#9aa9a6" strokeDasharray="5 5" strokeWidth={2} dot={false} name="lastYear" />
                <Area type="monotone" dataKey="thisYear" stroke={GOLD} fill="url(#sy)" strokeWidth={3} dot={{ r: 4, fill: GOLD, stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 6 }} connectNulls={false} name="thisYear" />
              </ComposedChart>
            ) : (
              <ComposedChart data={chart} margin={{ left: 0, right: 4, top: 18 }}>
                <defs><linearGradient id="ss" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={GOLD} stopOpacity=".5" /><stop offset="100%" stopColor={GOLD} stopOpacity="0" /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5ddc7" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={14} />
                <YAxis yAxisId="s" tick={{ fontSize: 11 }} width={52} tickFormatter={(v) => "$" + v} />
                <YAxis yAxisId="o" orientation="right" tick={{ fontSize: 11 }} width={28} allowDecimals={false} />
                <RTooltip formatter={(v: unknown, n: unknown) => n === "orders" ? [Number(v), "Orders"] : n === "sales" ? [fmt(Math.round(Number(v) * 100)), "Sales"] : [null, null]} />
                <Area yAxisId="s" type="monotone" dataKey="sales" stroke="none" fill="url(#ss)" name="sales" isAnimationActive />
                <Line yAxisId="s" type="monotone" dataKey="solid" stroke={GOLD} strokeWidth={3} dot={{ r: 4, fill: GOLD, stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 6 }} name="solid" connectNulls={false} legendType="none" />
                <Line yAxisId="s" type="monotone" dataKey="sofar" stroke={GOLD} strokeWidth={3} strokeDasharray="6 5" dot={{ r: 4, fill: "#fff", stroke: GOLD, strokeWidth: 2 }} name="sofar" legendType="none" />
                <Line yAxisId="o" type="monotone" dataKey="orders" stroke={TEAL} strokeOpacity={0.45} strokeWidth={1.5} dot={{ r: 2.5, fill: TEAL, fillOpacity: 0.5 }} name="orders" />
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-xs text-charcoal/60">
          {period === "year" ? (<>
            <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-gold" /> {year}</span>
            <span className="inline-flex items-center gap-1.5"><i className="h-0.5 w-4 bg-[#9aa9a6]" /> {year - 1}</span>
          </>) : (<>
            <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-gold" /> Sales</span>
            <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-teal-800" /> Orders (right scale)</span>
            <span className="inline-flex items-center gap-1.5">{kind === "bar" ? <i className="h-2.5 w-2.5 rounded-sm bg-gold/45" /> : <i className="h-0 w-4 border-t-2 border-dashed border-gold" />} This {noun} so far</span>
          </>)}
        </div>
      </Section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Period table */}
        <Section icon={Receipt} tone="gold" title={`${PERIODS.find((p) => p.key === period)!.label} breakdown`}>
          <div className="-mx-5 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-ivory-50 text-left text-[11px] uppercase tracking-wider text-teal-900/60">
                <th className="px-5 py-2 font-semibold">{noun}</th><th className="px-2 py-2 text-right font-semibold">Orders</th><th className="px-2 py-2 text-right font-semibold">Sales</th><th className="hidden px-2 py-2 text-right font-semibold sm:table-cell">Avg</th><th className="px-5 py-2 text-right font-semibold">Change</th>
              </tr></thead>
              <tbody>
                {[...buckets].reverse().map((b, i, arr) => {
                  const before = arr[i + 1];
                  const max = Math.max(1, ...buckets.map((x) => x.sales));
                  return (
                    <tr key={b.key} className="border-t border-ivory-200/70 hover:bg-ivory-50">
                      <td className="px-5 py-2"><div className="font-medium text-teal-900">{b.label}{b.partial && <span className="ml-1.5 rounded-full bg-gold-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#8a6a10]">so far</span>}</div>
                        <div className="mt-1 h-1.5 rounded-full bg-ivory-200"><div className="h-1.5 rounded-full" style={{ width: `${Math.max(0, (b.sales / max) * 100)}%`, background: `linear-gradient(90deg,${GOLD},#E7C76A)` }} /></div></td>
                      <td className="px-2 py-2 text-right tabular-nums">{b.orders}</td>
                      <td className="px-2 py-2 text-right font-semibold tabular-nums text-teal-900">{fmt(b.sales)}</td>
                      <td className="hidden px-2 py-2 text-right tabular-nums text-charcoal/70 sm:table-cell">{b.orders ? fmt(b.aov) : "—"}</td>
                      <td className="px-5 py-2 text-right text-xs">{before ? <Change cur={b.sales} prev={before.sales} /> : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>

        <div className="space-y-5">
          {/* Top dishes, all time */}
          <Section icon={Trophy} tone="gold" title="Top dishes (all time)">
            {dishes.isLoading ? <Skeleton rows={3} /> : topDishes.length === 0 ? <p className="text-sm text-charcoal/50">No dishes sold yet.</p> : (
              <ol className="space-y-2">
                {topDishes.map((d, i) => (
                  <li key={d.name} className="flex items-center gap-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ background: i === 0 ? GOLD : TEAL }}>{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-charcoal">{d.name}</span>
                    <span className="text-xs text-charcoal/50">{d.units}×</span>
                    <span className="w-20 text-right text-sm font-semibold tabular-nums text-teal-900">{fmt(d.sales)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Section>

          {/* Weekday + delivery/pickup */}
          <Section icon={CalendarDays} tone="blue" title="Day orders are placed (all time)">
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekdays.map((w) => ({ ...w, v: w.sales / 100 }))} margin={{ left: 0, right: 0, top: 6 }}>
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis hide />
                  <RTooltip formatter={(v: unknown) => [fmt(Math.round(Number(v) * 100)), "Sales"]} />
                  <Bar dataKey="v" radius={[6, 6, 0, 0]}>{weekdays.map((w) => <Cell key={w.day} fill={w.day === busiest?.day ? GOLD : "#9cc3bf"} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex items-center gap-4 border-t border-ivory-200 pt-3">
              <div className="h-20 w-20 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart><Pie data={[{ v: totals.delivery }, { v: totals.pickup }]} dataKey="v" innerRadius={24} outerRadius={38} stroke="none" isAnimationActive={false}><Cell fill={TEAL} /><Cell fill={GOLD} /></Pie></PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1 text-sm">
                <div className="flex items-center gap-2"><Truck size={14} className="text-teal-800" /> Delivery <b className="tabular-nums">{totals.delivery}</b> <span className="text-charcoal/50">({pct(totals.all.length ? totals.delivery / totals.all.length : 0, 0)})</span></div>
                <div className="flex items-center gap-2"><ShoppingBag size={14} className="text-gold" /> Pickup <b className="tabular-nums">{totals.pickup}</b> <span className="text-charcoal/50">({pct(totals.all.length ? totals.pickup / totals.all.length : 0, 0)})</span></div>
              </div>
            </div>
          </Section>
        </div>
      </div>
      <p className="text-xs text-charcoal/50">Sales = everything customers paid on confirmed orders: dishes after discounts, delivery fees, sales tax and tips, minus refunds. Home still shows food sales only. Updates by itself when an order comes in.</p>
    </div>
  );
}

function Pills<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { key: T; label: string }[] }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-ivory-200 bg-ivory-50 p-0.5">
      {options.map((o) => (
        <button key={o.key} type="button" role="radio" aria-checked={value === o.key} onClick={() => onChange(o.key)}
          className={`rounded-full px-3 py-1 text-xs font-medium transition ${value === o.key ? "text-white shadow-sm" : "text-teal-900/70 hover:text-teal-900"}`}
          style={value === o.key ? { background: `linear-gradient(120deg,${TEAL},#1c7575)` } : undefined}>{o.label}</button>
      ))}
    </div>
  );
}

function Tile({ icon, color, label, value, caption }: { icon: React.ReactNode; color: string; label: string; value: string; caption: string }) {
  return (
    <div className="card relative flex flex-col gap-1 overflow-hidden px-4 py-3">
      <i aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: color }} />
      <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider" style={{ color }}>{icon}{label}</span>
      <span className="font-display text-2xl font-semibold leading-none text-teal-900">{value}</span>
      <span className="text-xs text-charcoal/55">{caption}</span>
    </div>
  );
}
