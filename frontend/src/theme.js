const KEY = "gym-theme";

// bg = page colour, accent = main button/highlight colour. The other
// shades (cards, borders, hover) are worked out from these two.
export const PALETTES = [
  { id: "default", name: "Slate & Emerald (default)", bg: null, accent: null },
  { id: "ocean", name: "Ocean", bg: "#0a1628", accent: "#38bdf8" },
  { id: "violet", name: "Violet", bg: "#130f24", accent: "#a78bfa" },
  { id: "rose", name: "Rose", bg: "#1a0f16", accent: "#fb7185" },
  { id: "amber", name: "Amber", bg: "#1a1408", accent: "#fbbf24" },
  { id: "teal", name: "Teal", bg: "#0a1a1a", accent: "#2dd4bf" },
  { id: "indigo", name: "Indigo", bg: "#0f1226", accent: "#818cf8" },
  { id: "crimson", name: "Crimson", bg: "#1a0c0c", accent: "#f87171" },
  { id: "lime", name: "Lime", bg: "#101608", accent: "#a3e635" },
  { id: "orange", name: "Orange", bg: "#1a110a", accent: "#fb923c" },
  { id: "fuchsia", name: "Fuchsia", bg: "#1a0f1f", accent: "#e879f9" },
  { id: "forest", name: "Forest", bg: "#0c1710", accent: "#4ade80" },
  { id: "graphite", name: "Graphite", bg: "#111111", accent: "#e5e7eb" },
];

function toRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Blend colour a towards colour b by t (0 = a, 1 = b).
function mix(a, b, t) {
  const x = toRgb(a);
  const y = toRgb(b);
  const out = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return "#" + out.map((v) => v.toString(16).padStart(2, "0")).join("");
}

function varsFor(p) {
  if (!p.bg) return {};
  return {
    "--color-slate-900": p.bg,
    "--color-slate-950": mix(p.bg, "#ffffff", 0.03),
    "--app-card": mix(p.bg, "#ffffff", 0.06),
    "--color-slate-800": mix(p.bg, "#ffffff", 0.09),
    "--color-slate-700": mix(p.bg, "#ffffff", 0.14),
    "--color-slate-600": mix(p.bg, "#ffffff", 0.24),
    "--color-emerald-300": mix(p.accent, "#ffffff", 0.35),
    "--color-emerald-400": mix(p.accent, "#ffffff", 0.15),
    "--color-emerald-500": p.accent,
    "--color-emerald-600": mix(p.accent, "#000000", 0.2),
  };
}

const ALL_VARS = Object.keys(varsFor({ bg: "#000000", accent: "#000000" }));

// Four colour bands shown in the picker for one palette.
export function swatch(p) {
  if (!p.bg) return ["#0b1120", "#151f30", "#253349", "#10b981"];
  return [p.bg, mix(p.bg, "#ffffff", 0.06), mix(p.bg, "#ffffff", 0.14), p.accent];
}

export function applyPalette(id) {
  const style = document.documentElement.style;
  ALL_VARS.forEach((v) => style.removeProperty(v));
  const p = PALETTES.find((x) => x.id === id);
  if (!p) return;
  Object.entries(varsFor(p)).forEach(([k, v]) => style.setProperty(k, v));
}

export function savedPaletteId() {
  try {
    return localStorage.getItem(KEY) || "default";
  } catch {
    return "default";
  }
}

export function savePaletteId(id) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Storage can be blocked; the palette still works until you reload.
  }
}