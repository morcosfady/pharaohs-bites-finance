/**
 * Financial formulas. Pure functions over view rows so they are testable and
 * the same numbers appear on the dashboard, the reports and the exports.
 *
 * Gross product revenue  = Σ line totals (before discount, tax, delivery)
 * Net product sales      = gross − discounts − product refunds
 * Total revenue          = net product sales + delivery fees retained
 * Purchases              = real ingredient/packaging purchases (expenses not tied to an order). These ARE
 *                           the cost of goods, so profit uses them instead of the recipe-based COGS estimate
 *                           (which would count the same food twice). Same number the Expenses page shows.
 * COGS                   = recipe cost snapshot of orders sold (menu analysis only, not used in profit)
 * Gross profit           = net product sales − purchases (− labor when enabled)
 * Contribution profit    = total revenue − purchases − labor − delivery cost − processing fees − other variable
 * Est. net profit        = contribution − operating expenses
 * Cash collected         = payments received (includes tax + delivery)
 * Sales-tax liability    = tax collected − adjustments/refunded tax
 * Sales tax is NEVER counted in revenue or profit.
 * Driver tips            = a pass-through to the driver (orders.tip_cents). They are NOT revenue, NOT in net
 *                          sales, average order value, profit, or the $150,000 cottage-food sales total
 *                          (the view's net_product_sales / delivery_revenue never include them). They are only
 *                          inside "cash collected" because the customer paid them with the order.
 */
import { toCents, sum, ratio, type Cents } from "./money";
import type { OrderFinancial, Expense, Payment, Refund, OrderStatus } from "./types";

export const REVENUE_STATUSES: OrderStatus[] = ["confirmed", "preparing", "ready", "out_for_delivery", "completed", "refunded"];
export const OPEN_STATUSES: OrderStatus[] = ["pending_whatsapp_confirmation", "contacted", "delivery_fee_pending", "awaiting_customer_approval", "confirmed", "preparing", "ready", "out_for_delivery"];

export interface Kpis {
  completedOrders: number; pendingOrders: number; cancelledOrders: number; revenueOrders: number;
  grossSales: Cents; discounts: Cents; refunds: Cents; netSales: Cents; deliveryFees: Cents; taxCollected: Cents;
  cashCollected: Cents; cogs: Cents; packaging: Cents; deliveryCost: Cents; processingFees: Cents; otherVariable: Cents;
  laborCost: Cents; purchases: Cents; operatingExpenses: Cents; grossProfit: Cents; contributionProfit: Cents; netProfit: Cents;
  grossMargin: number | null; netMargin: number | null; avgOrderValue: Cents | null; avgProfitPerOrder: Cents | null;
  outstandingBalance: Cents; taxLiability: Cents; taxableSales: Cents; nontaxableSales: Cents;
  /** driver tips on revenue orders: shown apart, never part of any sales or profit figure */
  tips: Cents;
  /** Owner rule 2026-12-22: everything customers paid (order totals: dishes after discounts + delivery + tax + tips)
      minus refunds in full. Shown as "Sales" on Home and the Sales tab; profit still uses netSales. */
  totalCollected: Cents;
}

export interface MetricInputs {
  orders: OrderFinancial[];          // already filtered to the period (by created_at)
  expenses: Expense[];               // filtered to the period
  payments: Payment[];               // received in period
  refunds: Refund[];                 // issued in period
  includeLabor: boolean;
  taxAdjustments?: Cents;
}

export function computeKpis(i: MetricInputs): Kpis {
  const live = i.orders.filter((o) => !o.deleted_at);
  const rev = live.filter((o) => REVENUE_STATUSES.includes(o.status));
  const completed = live.filter((o) => o.status === "completed");
  const cancelled = live.filter((o) => o.status === "cancelled");
  const pending = live.filter((o) => OPEN_STATUSES.includes(o.status));

  const grossSales = sum(rev.map((o) => toCents(o.gross_product_revenue)));
  const discounts = sum(rev.map((o) => toCents(o.discount)));
  const refunds = sum(i.refunds.filter((r) => !r.voided_at).map((r) => toCents(r.amount) - toCents(r.tax_portion)));
  const refundTax = sum(i.refunds.filter((r) => !r.voided_at).map((r) => toCents(r.tax_portion)));
  const netSales = grossSales - discounts - refunds;
  const deliveryFees = sum(rev.map((o) => toCents(o.delivery_revenue)));
  const taxCollected = sum(rev.map((o) => toCents(o.tax_amount)));
  const cashCollected = sum(i.payments.filter((p) => !p.voided_at).map((p) => toCents(p.amount)));
  const cogs = sum(rev.map((o) => toCents(o.cogs)));
  const packaging = sum(rev.map((o) => toCents(o.packaging_cost)));
  const laborCost = i.includeLabor ? sum(rev.map((o) => toCents(o.labor_cost))) : 0;
  const deliveryCost = sum(rev.map((o) => toCents(o.delivery_cost)));

  const liveExp = i.expenses.filter((e) => !e.deleted_at);
  const catName = (e: Expense) => (e.expense_categories?.name ?? "").toLowerCase();
  const processingFees = sum(liveExp.filter((e) => catName(e).includes("payment fee") || catName(e).includes("bank")).map((e) => toCents(e.total_amount)));
  // Auto-generated order-cost rows mirror the COGS snapshot above (COGS comes
  // straight from each order's recipe cost via order_financials), so an
  // order_cost row must not also land in otherVariable or it would be counted
  // twice. Bank-fed rows carry no such duplicate: nothing else in this
  // function reads them, so unlike order_cost they must count normally
  // wherever their cost_type puts them -- excluding them entirely (as an
  // earlier version of this file did) silently dropped every real bank
  // expense from net profit.
  const otherVariable = sum(liveExp.filter((e) => e.cost_type === "direct_product" && !!e.order_id && e.auto_source !== "order_cost").map((e) => toCents(e.total_amount)));
  // Operating expenses exclude direct product purchases (those are in COGS via recipes) and refunds (already netted).
  const operatingExpenses = sum(liveExp.filter((e) => e.cost_type === "operating" && !catName(e).includes("refund") && !catName(e).includes("payment fee") && !catName(e).includes("bank")).map((e) => toCents(e.total_amount)));

  // Real purchases of ingredients / packaging (direct product costs not tied to one order, never the
  // auto recipe-cost rows). They are the cost of goods for profit, so the Home profit matches Expenses.
  const purchases = sum(liveExp.filter((e) => e.cost_type === "direct_product" && !e.order_id && e.auto_source !== "order_cost" && !catName(e).includes("refund") && !catName(e).includes("payment fee") && !catName(e).includes("bank")).map((e) => toCents(e.total_amount)));
  const grossProfit = netSales - purchases - laborCost;
  const totalRevenue = netSales + deliveryFees;
  const contributionProfit = totalRevenue - purchases - laborCost - deliveryCost - processingFees - otherVariable;
  const netProfit = contributionProfit - operatingExpenses;
  const outstandingBalance = sum(live.filter((o) => !["cancelled"].includes(o.status)).map((o) => Math.max(0, toCents(o.balance_due))));

  // taxable sales = the base the tax was charged on (orders.taxable_subtotal_cents since migration 0080);
  // older rows that charged tax without the column fall back to their net sales
  const taxableSales = sum(rev.map((o) => toCents(o.tax_amount) > 0 ? (Number(o.taxable_subtotal_cents ?? 0) > 0 ? Number(o.taxable_subtotal_cents) : toCents(o.net_product_sales)) : 0));
  const nontaxableSales = netSales - taxableSales;
  const tips = sum(rev.map((o) => Number(o.tip_cents ?? 0)));
  const totalCollected = sum(rev.map((o) => toCents(o.total))) - sum(i.refunds.filter((r) => !r.voided_at).map((r) => toCents(r.amount)));

  return {
    completedOrders: completed.length, pendingOrders: pending.length, cancelledOrders: cancelled.length, revenueOrders: rev.length,
    grossSales, discounts, refunds, netSales, deliveryFees, taxCollected, cashCollected, cogs, packaging, deliveryCost,
    processingFees, otherVariable, laborCost, purchases, operatingExpenses, grossProfit, contributionProfit, netProfit,
    grossMargin: ratio(grossProfit, netSales), netMargin: ratio(netProfit, totalRevenue),
    avgOrderValue: rev.length ? Math.round(netSales / rev.length) : null,
    avgProfitPerOrder: rev.length ? Math.round(contributionProfit / rev.length) : null,
    outstandingBalance, taxLiability: taxCollected - refundTax + (i.taxAdjustments ?? 0),
    taxableSales, nontaxableSales, tips, totalCollected,
  };
}

export const KPI_FORMULAS: Record<string, string> = {
  grossSales: "Sum of product line totals on revenue orders, before discounts, tax and delivery.",
  discounts: "Sum of order discounts on revenue orders.",
  refunds: "Refunds issued in the period, excluding any tax portion.",
  netSales: "Gross sales − discounts − refunds. Sales tax is never included.",
  totalCollected: "Everything customers paid: dishes after discounts + delivery fees + sales tax + tips, minus refunds. Profit still uses food sales and delivery only.",
  deliveryFees: "Delivery fees charged to customers (only when the customer pays them).",
  taxCollected: "Estimated sales tax charged on orders. Held for the Comptroller — not income.",
  cashCollected: "Customer payments actually received (includes tax, delivery and driver tips).",
  tips: "Driver tips paid by customers with their order. 100% goes to the driver: not revenue, not in sales or profit.",
  cogs: "Recipe cost of the orders sold (menu analysis). Profit uses your real purchases instead.",
  purchases: "Ingredients and packaging you actually bought in the period (from receipts and the bank).",
  packaging: "Packaging portion of COGS.",
  deliveryCost: "Actual delivery cost recorded on delivery records (fuel, courier).",
  processingFees: "Expenses in the Bank / payment fees category.",
  otherVariable: "Direct-cost expenses linked to a specific order.",
  operatingExpenses: "Operating expenses in the period (rent, marketing, supplies, licences…).",
  grossProfit: "Net sales − purchases of ingredients and packaging (− owner labor when enabled in Settings).",
  contributionProfit: "Net sales + delivery fees − purchases − delivery cost − processing fees − order-linked costs.",
  netProfit: "Contribution profit − operating expenses. An estimate, not a tax figure.",
  grossMargin: "Gross profit ÷ net sales.",
  netMargin: "Estimated net profit ÷ (net sales + delivery fees).",
  avgOrderValue: "Net sales ÷ number of revenue orders.",
  avgProfitPerOrder: "Contribution profit ÷ number of revenue orders.",
  outstandingBalance: "Unpaid balance across open and completed orders.",
  taxLiability: "Tax collected − tax refunded ± manual adjustments.",
};

/** Product ranking rows from the product_sales view. */
export interface ProductRank {
  product_id: string; name: string; category_id: string | null; units: number; orders: number; gross: Cents; discounts: Cents;
  net: Cents; cost: Cents; profit: Cents; margin: number | null; avgPrice: Cents | null; refunds: number; unitCost: Cents | null;
}

export function rankProducts(rows: { product_id: string | null; product_name: string | null; category_id: string | null; status: OrderStatus; quantity: number; refunded_qty: number; line_total: number | string; line_cost: number | string; line_labor_cost: number | string; line_discount: number | string; order_id: string }[], includeLabor: boolean): ProductRank[] {
  const map = new Map<string, ProductRank & { orderIds: Set<string> }>();
  for (const r of rows) {
    if (!REVENUE_STATUSES.includes(r.status) || !r.product_id) continue;
    const k = r.product_id;
    const e = map.get(k) ?? { product_id: k, name: r.product_name ?? "Unknown", category_id: r.category_id, units: 0, orders: 0, gross: 0, discounts: 0, net: 0, cost: 0, profit: 0, margin: null, avgPrice: null, refunds: 0, unitCost: null, orderIds: new Set() };
    e.units += r.quantity;
    e.orderIds.add(r.order_id);
    e.gross += toCents(r.line_total);
    e.discounts += toCents(r.line_discount);
    e.cost += toCents(r.line_cost) + (includeLabor ? toCents(r.line_labor_cost) : 0);
    e.refunds += r.refunded_qty > 0 ? 1 : 0;
    map.set(k, e);
  }
  return [...map.values()].map((e) => {
    e.orders = e.orderIds.size;
    e.net = e.gross - e.discounts;
    e.profit = e.net - e.cost;
    e.margin = ratio(e.profit, e.net);
    e.avgPrice = e.units ? Math.round(e.gross / e.units) : null;
    e.unitCost = e.units ? Math.round(e.cost / e.units) : null;
    const { orderIds: _drop, ...rest } = e; void _drop;
    return rest;
  }).sort((a, b) => b.net - a.net);
}

/** Estimated unit cost of a product from its cached figures. */
export function productUnitCost(p: { ingredient_cost: number | string; packaging_cost: number | string; other_direct_cost: number | string; labor_minutes: number | string }, laborRate: number | string, includeLabor: boolean): Cents {
  const labor = includeLabor ? Math.round((Number(p.labor_minutes) / 60) * Number(laborRate) * 100) : 0;
  return toCents(p.ingredient_cost) + toCents(p.packaging_cost) + toCents(p.other_direct_cost) + labor;
}
