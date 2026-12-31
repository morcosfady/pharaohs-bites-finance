import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Crown, MapPin, MessageCircle, Phone, Search } from "lucide-react";
import { useOrders, useProducts } from "../hooks/queries";
import { clientsOf, type Client } from "../lib/customerHistory";
import { CustomerHistory, DishPhotos, ago } from "../components/CustomerProfile";
import { EmptyState, ErrorBox, PageHeader, Skeleton } from "../components/ui";
import { fmt, sum } from "../lib/money";
import { fmtDate } from "../lib/dates";
import { waLink } from "../lib/whatsapp";

const COLORS = [["#1E3A8A", "#2563EB"], ["#6B21A8", "#9333EA"], ["#065F46", "#0B7A5C"], ["#9F1239", "#D61F4B"], ["#9A3412", "#C2410C"], ["#155E75", "#0E7490"]];
const MEDAL: Record<number, string> = { 1: "#F5C542", 2: "#D5DAE1", 3: "#E7A66B" };
const colorOf = (c: Client) => { let h = 0; for (const ch of c.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const [a, b] = COLORS[h % COLORS.length]; return `linear-gradient(135deg, ${a}, ${b})`; };
const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase() || "?";
const times = (n: number) => `${n} order${n === 1 ? "" : "s"}`;

const SORTS = { count: "Most orders", spent: "Paid most", last: "Latest", name: "A to Z" } as const;
type Sort = keyof typeof SORTS;
const by: Record<Sort, (a: Client, b: Client) => number> = {
  count: (a, b) => a.rank - b.rank, spent: (a, b) => b.stats.spent - a.stats.spent,
  last: (a, b) => (b.stats.last ?? "").localeCompare(a.stats.last ?? ""), name: (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
};

function useClients() {
  const orders = useOrders(), products = useProducts();
  const clients = useMemo(() => clientsOf(orders.data ?? []), [orders.data]);
  const dish = useMemo(() => new Map((products.data ?? []).map((p) => [p.id, p])), [products.data]);
  return { orders, clients, dish };
}

function Avatar({ c, size, crown }: { c: Client; size: number; crown?: boolean }) {
  return (
    <span className="relative grid shrink-0 place-items-center rounded-full border-[3px] bg-white font-display font-bold text-teal-900 shadow-lg" style={{ width: size, height: size, fontSize: size * 0.36, borderColor: (crown && MEDAL[c.rank]) || "#fff" }}>
      {initials(c.name)}
      {crown && MEDAL[c.rank] && <span className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full font-sans text-xs font-bold text-charcoal" style={{ background: MEDAL[c.rank] }}>{c.rank === 1 ? <Crown size={14} aria-label="Top client" /> : c.rank}</span>}
    </span>
  );
}

export function ProfilesPage() {
  const { orders, clients, dish } = useClients();
  const [q, setQ] = useState(""), [sort, setSort] = useState<Sort>("count"), [back, setBack] = useState(false);
  if (orders.isLoading) return <Skeleton rows={10} className="card p-5" />;
  if (orders.error) return <ErrorBox error={orders.error} />;
  const returning = clients.filter((c) => c.stats.count > 1);
  const digits = q.replace(/\D/g, "");
  const list = (back ? returning : clients).filter((c) => !q.trim() || c.name.toLowerCase().includes(q.trim().toLowerCase()) || (digits.length > 2 && c.phone.replace(/\D/g, "").includes(digits))).sort(by[sort]);
  const pill = (on: boolean) => `min-h-10 rounded-full px-3.5 text-sm font-medium ${on ? "bg-teal-900 text-white" : "border border-ivory-200 bg-white text-charcoal"}`;
  return (
    <div>
      <PageHeader title="Profiles" crumbs={["Home", "Profiles"]} />
      <section className="relative mb-4 overflow-hidden rounded-[26px] px-5 py-5 text-white" style={{ background: "linear-gradient(130deg, #4C1D95, #1D4ED8 60%, #0E7490)" }}>
        <span className="absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/10" /><span className="absolute -bottom-16 right-24 h-36 w-36 rounded-full bg-white/10" />
        <h2 className="relative font-display text-3xl font-semibold leading-tight">Our clients</h2>
        <dl className="relative mt-3 grid grid-cols-3 gap-2 text-center">{[["Clients", String(clients.length)], ["Came back", String(returning.length)], ["Total paid", fmt(sum(clients.map((c) => c.stats.spent)))]].map(([n, v]) => (
          <div key={n} className="rounded-2xl bg-black/25 px-1 py-2.5"><dd className="text-lg font-bold leading-tight sm:text-2xl">{v}</dd><dt className="text-xs">{n}</dt></div>))}</dl>
      </section>
      <label className="relative mb-3 block"><Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-charcoal/50" /><input className="input !pl-10" type="search" placeholder="Search name or phone" aria-label="Search clients" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(SORTS) as Sort[]).map((k) => <button key={k} type="button" aria-pressed={sort === k} className={pill(sort === k)} onClick={() => setSort(k)}>{SORTS[k]}</button>)}
        <button type="button" aria-pressed={back} className={pill(back)} onClick={() => setBack(!back)}>Came back only</button>
      </div>
      {!list.length ? <div className="card"><EmptyState title="No clients found" hint="Try another name or phone number." /></div> : (
        <ol className="mx-auto max-w-3xl space-y-3">{list.map((c, n) => (
          <li key={c.id}><Link to={`/profiles/${c.id}`} aria-label={`Open profile of ${c.name}`} className="card block overflow-hidden !p-0 transition hover:-translate-y-0.5 hover:shadow-lg">
            <span className="flex items-center gap-3 px-4 py-3.5 text-white" style={{ background: colorOf(c) }}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-base font-bold" style={MEDAL[n + 1] ? { background: MEDAL[n + 1], color: "#242424" } : { background: "rgba(0,0,0,.28)" }}>{n + 1}</span>
              <Avatar c={c} size={50} />
              <span className="min-w-0 flex-1"><b className="block truncate font-display text-xl font-semibold leading-tight">{c.name}</b><span className="block text-sm">{c.city || "Pickup"}</span></span>
              <span className="shrink-0 text-right"><b className="block text-lg font-bold leading-tight">{times(c.stats.count)}</b><span className="text-sm">{fmt(c.stats.spent)}</span></span>
            </span>
            <span className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span><span className="block text-charcoal/70">Last order {ago(c.stats.daysSince)}</span><b className="font-semibold">{fmtDate(c.stats.last)}</b></span>
              <span className="flex items-center gap-2"><DishPhotos items={c.orders.flatMap((o) => o.order_items ?? [])} dish={dish} max={3} /><ArrowRight size={18} className="text-charcoal/60" /></span>
            </span>
          </Link></li>))}</ol>)}
      <p className="mt-4 text-xs text-charcoal/60">Confirmed orders only. Total paid includes tax, delivery and tip, minus refunds.</p>
    </div>
  );
}

export function ProfilePage() {
  const { id } = useParams();
  const { orders, clients } = useClients();
  if (orders.isLoading) return <Skeleton rows={10} className="card p-5" />;
  if (orders.error) return <ErrorBox error={orders.error} />;
  const c = clients.find((x) => x.ids.includes(id ?? ""));
  const back = <Link to="/profiles" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-teal-900"><ArrowLeft size={18} />All profiles</Link>;
  if (!c) return <div>{back}<div className="card"><EmptyState title="Client not found" hint="This client has no confirmed orders." /></div></div>;
  const act = "flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-2 text-sm font-semibold text-teal-900";
  return (
    <div className="mx-auto max-w-2xl">
      {back}
      <section className="relative mb-4 overflow-hidden rounded-[26px] px-5 py-5 text-white" style={{ background: colorOf(c) }}>
        <span className="absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/10" /><span className="absolute -bottom-20 -left-8 h-40 w-40 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-4"><Avatar c={c} size={76} crown />
          <div className="min-w-0"><h1 className="break-words font-display text-3xl font-semibold leading-tight">{c.name}</h1>
            <p className="mt-0.5 text-sm">{c.stats.count > 1 ? "Returning client" : "New client"} · #{c.rank} of {clients.length} by number of orders</p>
            <p className="text-sm">Client since {fmtDate(c.stats.first)}</p>
            {c.city && <p className="flex items-center gap-1 text-sm"><MapPin size={14} />{c.city}</p>}</div>
        </div>
        {c.phone && <div className="relative mt-4 grid grid-cols-2 gap-2">
          <a className={act} href={waLink(c.phone)} target="_blank" rel="noopener"><MessageCircle size={16} />WhatsApp</a>
          <a className={act} href={`tel:${c.phone}`}><Phone size={16} />Call</a></div>}
      </section>
      <CustomerHistory orders={c.orders} />
      {c.orders[0].customer_id && <Link to={`/customers/${c.orders[0].customer_id}`} className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-teal-900 text-sm font-medium text-teal-900">Notes, address and edit <ArrowRight size={16} /></Link>}
    </div>
  );
}
