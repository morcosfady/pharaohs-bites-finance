import type { LucideIcon } from "lucide-react";
import { Calculator, ContactRound, LayoutDashboard, ShoppingBag, TrendingUp, Wallet, CalendarDays, Activity, TicketPercent, ChefHat, CircleDollarSign, Users, Receipt, FileText, Trophy, CreditCard, Truck, Landmark, Lightbulb, Database, Settings } from "lucide-react";
import type { Tone } from "./icons";

/* Every page: its menu label, icon and colour. The sidebar, the phone bar and each page header read this list. */
export type NavItem = { to: string; label: string; icon: LucideIcon; tone: Tone; end?: boolean; advanced?: boolean };

export const NAV: NavItem[] = [
  { to: "/", label: "Home", icon: LayoutDashboard, tone: "teal", end: true },
  { to: "/orders", label: "Orders", icon: ShoppingBag, tone: "gold" },
  { to: "/profiles", label: "Profiles", icon: ContactRound, tone: "purple" },
  { to: "/sales-trends", label: "Sales", icon: TrendingUp, tone: "green" },
  { to: "/salary", label: "Salary", icon: Wallet, tone: "purple" },
  { to: "/taxes", label: "Taxes", icon: Calculator, tone: "orange" },
  { to: "/calendar", label: "Kitchen Calendar", icon: CalendarDays, tone: "blue" },
  { to: "/pulse", label: "Website Pulse", icon: Activity, tone: "orange" },
  { to: "/promos", label: "Promos", icon: TicketPercent, tone: "pink" },
  { to: "/menu", label: "Menu & Profit", icon: ChefHat, tone: "gold" },
  { to: "/sales", label: "Sales by Dish", icon: CircleDollarSign, tone: "green" },
  { to: "/customers", label: "Customers", icon: Users, tone: "blue" },
  { to: "/expenses", label: "Expenses", icon: Receipt, tone: "red" },
  { to: "/reports", label: "Reports", icon: FileText, tone: "slate" },
  { to: "/performance", label: "Best Sellers", icon: Trophy, tone: "gold", advanced: true },
  { to: "/payments", label: "Payments", icon: CreditCard, tone: "teal", advanced: true },
  { to: "/deliveries", label: "Deliveries", icon: Truck, tone: "orange", advanced: true },
  { to: "/tax", label: "Sales Tax", icon: Landmark, tone: "purple", advanced: true },
  { to: "/insights", label: "Insights", icon: Lightbulb, tone: "gold", advanced: true },
  { to: "/data", label: "Import / Export", icon: Database, tone: "slate", advanced: true },
  { to: "/settings", label: "Settings", icon: Settings, tone: "slate" },
];
export const MOBILE = ["/", "/orders", "/sales-trends", "/menu", "/expenses"];

const EXTRA: Record<string, string> = { "/products": "/menu" };
/** The menu entry for a path (longest match), e.g. /orders/abc -> Orders. */
export function navFor(path: string): NavItem | undefined {
  const base = "/" + (path.replace(/^#?\/?/, "").split(/[/?]/)[0] ?? "");
  const key = EXTRA[base] ?? base;
  return NAV.find((n) => n.to === key);
}
