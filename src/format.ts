import type { Record3 } from "./types";

/** Record for display, with en dashes: 5–9 or 5–8–1. */
export const showRecord = (r: Record3) =>
  r.ties ? `${r.wins}–${r.losses}–${r.ties}` : `${r.wins}–${r.losses}`;

/** Signed whole percentage with a true minus sign: +12%, −31%, 0%. */
export const signedPct = (x: number) => {
  const n = Math.round(x * 100);
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`;
};

export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

export const pts = (n: number) => n.toFixed(2);

/** Lowercase, dash-separated text for ids and file names: "Season wrap-up" -> "season-wrap-up". */
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
