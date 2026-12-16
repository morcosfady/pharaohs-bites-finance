import type { LucideIcon } from "lucide-react";

/* One icon style for the whole dashboard: a line icon on a soft tinted tile.
   Tones are the brand colours (teal, gold) plus a few clear accents. */
export type Tone = "teal" | "gold" | "green" | "red" | "orange" | "purple" | "blue" | "pink" | "slate";

export const TONES: Record<Tone, { fg: string; from: string; to: string; ring: string; lt: string }> = {
  teal:   { fg: "#0F4C4C", from: "#e3f1ef", to: "#cfe6e2", ring: "rgba(15,76,76,.18)", lt: "#7fd3c6" },
  gold:   { fg: "#9a7414", from: "#fbf1d6", to: "#f4e2ad", ring: "rgba(212,167,44,.30)", lt: "#f1cf6b" },
  green:  { fg: "#16855B", from: "#e4f5ec", to: "#cdebdb", ring: "rgba(22,133,91,.22)", lt: "#6fdba8" },
  red:    { fg: "#C64040", from: "#fbe8e8", to: "#f6d3d3", ring: "rgba(198,64,64,.22)", lt: "#f4a3a3" },
  orange: { fg: "#c2541f", from: "#fdeadf", to: "#f9d6c2", ring: "rgba(216,90,48,.24)", lt: "#f5a679" },
  purple: { fg: "#534AB7", from: "#ecebfa", to: "#dcd9f4", ring: "rgba(83,74,183,.22)", lt: "#bdb6f4" },
  blue:   { fg: "#2a6fb8", from: "#e5f0fb", to: "#cfe2f6", ring: "rgba(55,138,221,.24)", lt: "#94c6f4" },
  pink:   { fg: "#b8456b", from: "#fbe7ee", to: "#f5d2df", ring: "rgba(214,83,126,.22)", lt: "#f2a3c0" },
  slate:  { fg: "#4b5563", from: "#eef0f2", to: "#e1e4e8", ring: "rgba(75,85,99,.18)", lt: "#cbd3db" },
};

const SIZES = { xs: { box: 22, icon: 13, r: 7 }, sm: { box: 28, icon: 15, r: 9 }, md: { box: 34, icon: 18, r: 11 }, lg: { box: 44, icon: 22, r: 14 }, xl: { box: 56, icon: 28, r: 18 } };

export function IconChip({ icon: Icon, tone = "teal", size = "md", className = "", solid }: { icon: LucideIcon; tone?: Tone; size?: keyof typeof SIZES; className?: string; solid?: boolean }) {
  const t = TONES[tone], s = SIZES[size];
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: s.box, height: s.box, borderRadius: s.r, color: solid ? "#fff" : t.fg,
        background: solid ? `linear-gradient(135deg, ${t.fg}, ${t.fg}cc)` : `linear-gradient(135deg, ${t.from}, ${t.to})`,
        boxShadow: `inset 0 0 0 1px ${t.ring}, 0 1px 2px rgba(0,0,0,.04)` }}>
      <Icon size={s.icon} strokeWidth={2} />
    </span>
  );
}
