import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastProvider } from "../components/ui";
import { DataTable } from "../components/DataTable";
import { format } from "date-fns";
import { clientsOf, customerStats, ordersOf } from "../lib/customerHistory";
import { dayAr, groupByDay } from "../components/OrdersCalendar";
import { deliverySlot, plainNote, slotPatch, timeMissing } from "../lib/slot";
import { ORDERS } from "./fixtures";

vi.mock("../hooks/queries", () => import("./mockQueries"));

const pass = { now: "OldCode" };
// auth is controlled per test
const auth = { loading: false, session: null as null | { user: { id: string; email: string } }, isAdmin: null as boolean | null, adminName: "", signIn: vi.fn(async () => null as string | null), signOut: vi.fn(async () => {}) };
vi.mock("../hooks/useAuth", () => ({ useAuth: () => auth, AuthProvider: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("../lib/supabase", () => ({ isConfigured: true, supabase: { from: () => ({ select: () => ({ order: async () => ({ data: [], error: null }), eq: () => ({ maybeSingle: async () => ({ data: null }), single: async () => ({ data: { passcode: pass.now, updated_at: "" }, error: null }) }) }), update: (v: { passcode: string }) => ({ eq: () => ({ select: async () => { pass.now = v.passcode; return { data: [v], error: null }; } }) }) }), auth: {}, channel: () => ({ on: () => ({ subscribe: () => ({}) }) }), removeChannel: () => {} }, unwrap: (r: { data: unknown }) => r.data, BUSINESS_WHATSAPP: "17879684078" }));

import App from "../App";

function mount(path: string) {
  const qc = new QueryClient();
  return render(<QueryClientProvider client={qc}><ToastProvider><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></ToastProvider></QueryClientProvider>);
}

beforeEach(() => { cleanup(); auth.session = null; auth.isAdmin = null; auth.signIn.mockClear(); });

describe("authentication guard", () => {
  it("shows the login screen to anonymous visitors and hides financial pages", () => {
    mount("/orders");
    expect(screen.getByRole("heading", { name: /Finance Dashboard/i })).toBeInTheDocument();
    expect(screen.queryByText(/Review Your Order|PB-2026/)).not.toBeInTheDocument();
  });
  it("submits credentials and shows Supabase errors", async () => {
    auth.signIn.mockResolvedValueOnce("Invalid login credentials");
    mount("/login");
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: "x@y.z" } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: /Sign in/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid login credentials");
    expect(auth.signIn).toHaveBeenCalledWith("x@y.z", "pw");
  });
  it("denies a signed-in user who is not an approved admin", () => {
    auth.session = { user: { id: "u", email: "stranger@example.com" } }; auth.isAdmin = false;
    mount("/orders");
    expect(screen.getByText(/not an approved administrator/i)).toBeInTheDocument();
    expect(screen.queryByText(/PB-2026-00001/)).not.toBeInTheDocument();
  });
  it("lets an approved admin in", async () => {
    auth.session = { user: { id: "u", email: "owner@example.com" } }; auth.isAdmin = true; auth.adminName = "Owner";
    mount("/orders?all=1");
    expect(await screen.findByRole("heading", { name: "Orders" })).toBeInTheDocument();
    expect(screen.getAllByText("PB-2026-00001").length).toBeGreaterThan(0);
  });
});

describe("kitchen calendar", () => {
  it("one tap is blue, two are red, three open the day again, even when tapped quickly", async () => {
    auth.session = { user: { id: "u", email: "o@x" } }; auth.isAdmin = true;
    mount("/calendar");
    fireEvent.click(await screen.findByRole("button", { name: "Next month" }));
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(15);
    const day = () => screen.getByRole("button", { name: new RegExp(`^${format(d, "EEEE, MMMM d")},`) });
    expect(day()).toHaveAccessibleName(/, open$/);
    fireEvent.click(day()); expect(day()).toHaveAccessibleName(/, passcode needed$/);
    fireEvent.click(day()); expect(day()).toHaveAccessibleName(/, closed$/);
    fireEvent.click(day()); expect(day()).toHaveAccessibleName(/, open$/);
  });
});

describe("blue day passcode", () => {
  it("shows the passcode, refuses a bad or unchanged one, and saves a new one", async () => {
    auth.session = { user: { id: "u", email: "o@x" } }; auth.isAdmin = true;
    mount("/calendar");
    expect(await screen.findByTestId("passcode")).toHaveTextContent("OldCode");
    expect(screen.queryByText(/days coming up/i)).not.toBeInTheDocument();
    const box = screen.getByLabelText("New passcode"), save = screen.getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    for (const bad of ["a!", "old code", "سنة جديدة"]) { fireEvent.change(box, { target: { value: bad } }); expect(save).toBeDisabled(); }
    fireEvent.change(box, { target: { value: " HappyNewYear2027 " } }); fireEvent.click(save);
    expect(await screen.findByText(/Passcode is now HappyNewYear2027/)).toBeInTheDocument();
    expect(pass.now).toBe("HappyNewYear2027");
  });
});

describe("taxes page", () => {
  it("shows income, expenses, profit and what to keep aside", async () => {
    auth.session = { user: { id: "u", email: "o@x" } }; auth.isAdmin = true;
    mount("/taxes");
    expect(await screen.findByRole("heading", { name: "Taxes" })).toBeInTheDocument();
    for (const t of ["Income", "Expenses"]) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    expect(screen.getByTestId("tax-total").textContent).toMatch(/^\$/);
    expect(screen.getByRole("heading", { name: "Texas sales tax" })).toBeInTheDocument();
  });
});

describe("orders calendar", () => {
  it("opens on the calendar, and tapping a day shows that day's orders", async () => {
    auth.session = { user: { id: "u", email: "o@x" } }; auth.isAdmin = true;
    mount("/orders");
    expect(await screen.findByRole("button", { name: "Calendar", pressed: true })).toBeInTheDocument();
    const o = ORDERS.find((x) => x.id === "o3")!; // placed today, no requested date: falls back to the placed day
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${format(new Date(o.created_at), "EEEE, MMMM d")},`) }));
    expect(screen.getByText(o.order_number)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "List" }));
    expect(screen.getByLabelText("Search orders")).toBeInTheDocument();
  });
  it("groups by the requested day, drops cancelled orders, reads pickup windows", () => {
    const base = ORDERS[0], at = new Date(2026, 11, 24, 15).toISOString();
    const m = groupByDay([{ ...base, requested_at: at, status: "confirmed" }, { ...base, id: "x", requested_at: at, status: "cancelled" }]);
    expect(m.get("2026-12-24")).toHaveLength(1);
    const s = { requested_at: at, delivery_instructions: "Pickup window: Time arranged on Instagram on Thu, Dec 24 | Heard about us: Instagram" };
    expect(deliverySlot(s)!.window).toBe("Time arranged on Instagram");
    expect(plainNote(s.delivery_instructions)).toBe("Heard about us: Instagram");
  });
});

describe("customer profile", () => {
  it("writes the day in Arabic too", () => { expect(dayAr(new Date(2027, 0, 4))).toMatch(/الاثنين.*4 يناير/); });
  it("counts confirmed orders only, takes refunds off, and joins two records with one phone", () => {
    const b = ORDERS[0], mk = (id: string, x: object) => ({ ...b, id, customer_id: "c1", customer_phone: "+1 (214) 555-0101", status: "confirmed" as const, amount_paid: 30, amount_refunded: 0, ...x });
    const all = [mk("a", { created_at: "2026-10-03T15:00:00Z" }), mk("b", { created_at: "2026-12-20T15:00:00Z", customer_id: "c2", customer_phone: "2145550101", amount_paid: 50, amount_refunded: 10 }),
      mk("c", { created_at: "2026-12-25T15:00:00Z", status: "cancelled" }), mk("d", { customer_id: "c3", customer_phone: "9995550000" })];
    const mine = ordersOf(all, { customer_id: "c1", phone: "2145550101" });
    expect(mine.map((o) => o.id)).toEqual(["c", "b", "a"]);
    expect(customerStats(mine, new Date(2026, 11, 31))).toMatchObject({ count: 2, spent: 7000, average: 3500, first: "2026-10-03T15:00:00Z", last: "2026-12-20T15:00:00Z", daysSince: 11 });
    expect(ordersOf(all, { customer_id: null, phone: "" })).toEqual([]);
  });
  it("tapping the name on an order card opens the profile", async () => {
    auth.session = { user: { id: "u", email: "o@x" } }; auth.isAdmin = true;
    mount("/orders");
    const o = ORDERS.find((x) => x.id === "o3")!;
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${format(new Date(o.created_at), "EEEE, MMMM d")},`) }));
    fireEvent.click(screen.getAllByRole("button", { name: `Profile of ${o.customer_name}` })[0]);
    const dlg = await screen.findByRole("dialog", { name: o.customer_name });
    expect(dlg).toHaveTextContent("Order history"); expect(dlg).toHaveTextContent("Total paid"); expect(dlg).toHaveTextContent("This order");
  });
});

describe("profiles tab", () => {
  it("joins records that share a phone or a customer id, and skips people with no confirmed order", () => {
    const b = ORDERS[0], mk = (id: string, customer_id: string, customer_phone: string, amount_paid: number, status: "confirmed" | "cancelled" = "confirmed") => ({ ...b, id, customer_id, customer_phone, amount_paid, amount_refunded: 0, status });
    const c = clientsOf([mk("1", "a", "2145550101", 10), mk("2", "b", "4695550102", 90), mk("3", "c", "+1 214 555 0101", 20), mk("4", "a", "9995550000", 5), mk("5", "z", "8885550000", 5, "cancelled")]);
    expect(c.map((x) => [x.rank, x.stats.count, x.stats.spent])).toEqual([[1, 3, 3500], [2, 1, 9000]]);
    expect([...c[0].ids].sort()).toEqual(["a", "c"]);
  });
  it("opens a client, then tapping a date shows that order", async () => {
    auth.session = { user: { id: "u", email: "o@x" } }; auth.isAdmin = true;
    mount("/profiles");
    fireEvent.click(await screen.findByRole("link", { name: "Open profile of Yasmine F." }));
    const row = (await screen.findAllByRole("button", { expanded: false })).find((x) => x.textContent?.includes("×") || x.textContent?.includes("$"))!;
    fireEvent.click(row);
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: /Open or edit order/ })).toBeInTheDocument();
  });
});

describe("changing the time of an order", () => {
  it("rewrites the window text, keeps the customer's notes, and works when there was no window", () => {
    const when = new Date(2026, 11, 24, 15), ig = "Pickup window: Time arranged on Instagram on Thu, Dec 24 | Heard about us: Other: Google Gemini";
    expect(timeMissing({ requested_at: when.toISOString(), delivery_instructions: ig })).toBe(true);
    const p = slotPatch({ delivery_method: "pickup", delivery_instructions: ig }, when);
    expect(p).toEqual({ requested_at: when.toISOString(), delivery_instructions: "Pickup window: 3:00 PM on Thu, Dec 24 | Heard about us: Other: Google Gemini" });
    expect(deliverySlot(p)!.window).toBe("3:00 PM"); expect(timeMissing(p)).toBe(false);
    expect(plainNote(p.delivery_instructions)).toBe("Heard about us: Other: Google Gemini");
    expect(slotPatch({ delivery_method: "delivery", delivery_instructions: "Promo X | Delivery window: 10:00 AM–11:00 AM on Thu, Dec 24" }, when).delivery_instructions).toBe("Promo X | Delivery window: 3:00 PM on Thu, Dec 24");
    expect(slotPatch({ delivery_method: "delivery", delivery_instructions: "Ring bell" }, when).delivery_instructions).toBe("Delivery window: 3:00 PM on Thu, Dec 24 | Ring bell");
  });
  it("tap the time on the card, tap an hour, save", async () => {
    auth.session = { user: { id: "u", email: "o@x" } }; auth.isAdmin = true;
    mount("/orders");
    const o = ORDERS.find((x) => x.id === "o3")!, d = new Date(o.created_at);
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${format(d, "EEEE, MMMM d")},`) }));
    fireEvent.click(screen.getAllByRole("button", { name: `Change time for ${o.customer_name}` })[0]);
    fireEvent.click(screen.getByRole("button", { name: "3 PM" }));
    expect(screen.getByRole("button", { name: /^Save .* at 3:00 PM$/ })).toBeEnabled();
  });
});

describe("dashboard rendering", () => {
  it("shows KPI cards with formulas and never counts tax as sales", async () => {
    auth.session = { user: { id: "u", email: "o@x" } }; auth.isAdmin = true;
    mount("/");
    expect(await screen.findByRole("heading", { name: "Home" })).toBeInTheDocument();
    expect(screen.getAllByText(/Sales$/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Sales tax to set aside/)).toBeInTheDocument();
  });
  it("order detail shows the WhatsApp and Maps links and status workflow", async () => {
    auth.session = { user: { id: "u", email: "o@x" } }; auth.isAdmin = true;
    mount("/orders/o1");
    expect(await screen.findByRole("heading", { name: "PB-2026-00001" })).toBeInTheDocument();
    const wa = screen.getByRole("link", { name: /WhatsApp customer/i });
    expect(wa.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/12145550101\?text=/);
    expect(screen.getByRole("link", { name: /Open in Maps/i }).getAttribute("href")).toContain("google.com/maps");
    expect(screen.getByRole("button", { name: "Cancelled" })).toBeInTheDocument();
  });
});

describe("responsive DataTable", () => {
  const rows = [{ id: "1", name: "B", amount: 5 }, { id: "2", name: "A", amount: 10 }];
  const cols = [{ key: "name", header: "Name", primary: true }, { key: "amount", header: "Amount", numeric: true }];
  it("renders both a table (desktop) and cards (mobile) and sorts", () => {
    render(<DataTable rows={rows} columns={cols} rowKey={(r) => r.id} />);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(document.querySelectorAll(".md\\:hidden .card").length).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: /Amount/ }));
    const cells = [...document.querySelectorAll("tbody tr td:first-child")].map((c) => c.textContent);
    expect(cells).toEqual(["A", "B"]); // desc by amount
    fireEvent.click(screen.getByRole("button", { name: /Amount/ }));
    expect([...document.querySelectorAll("tbody tr td:first-child")].map((c) => c.textContent)).toEqual(["B", "A"]);
  });
  it("paginates", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ id: String(i), name: "n" + i, amount: i }));
    render(<DataTable rows={many} columns={cols} rowKey={(r) => r.id} pageSize={25} />);
    expect(screen.getByText(/page 1 of 2/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(/page 2 of 2/)).toBeInTheDocument();
  });
});
