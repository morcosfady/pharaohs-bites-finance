import type { LucideIcon } from "lucide-react";
import { Landmark, Truck, CreditCard, UserRound, History, ArrowRightLeft, StickyNote, SlidersHorizontal, ShieldCheck, Tags, Download, Upload, Receipt, HandCoins, ChefHat, ChartColumn, ShoppingBag } from "lucide-react";
import type { Tone } from "./icons";

/* A section without its own icon gets one from its title, so every card header on every page has a matching icon.
   First match wins, so the more specific words come first. */
const RULES: [RegExp, LucideIcon, Tone][] = [
  [/tax/i, Landmark, "purple"],
  [/deliver/i, Truck, "orange"],
  [/payment|collector|by method/i, CreditCard, "blue"],
  [/customer|profile/i, UserRound, "blue"],
  [/history|trend/i, History, "teal"],
  [/compare/i, ArrowRightLeft, "teal"],
  [/note/i, StickyNote, "gold"],
  [/setting|information|simple or advanced/i, SlidersHorizontal, "slate"],
  [/account|security/i, ShieldCheck, "slate"],
  [/categor/i, Tags, "gold"],
  [/export/i, Download, "slate"],
  [/import/i, Upload, "slate"],
  [/expense/i, Receipt, "red"],
  [/outstanding|balance/i, HandCoins, "orange"],
  [/item|product|recipe|ingredient|dish/i, ChefHat, "gold"],
  [/price|pricing|profit|loss|revenue|sales/i, ChartColumn, "green"],
  [/order/i, ShoppingBag, "gold"],
];
export function autoIcon(title: string): { icon: LucideIcon; tone: Tone } | null {
  const r = RULES.find(([re]) => re.test(title));
  return r ? { icon: r[1], tone: r[2] } : null;
}
