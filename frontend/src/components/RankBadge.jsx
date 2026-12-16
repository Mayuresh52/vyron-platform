import { useId } from "react";

const PALETTE = {
  bronze: { light: "#f7c9a0", mid: "#cd7f32", dark: "#6b3410" },
  silver: { light: "#f8fafc", mid: "#aeb8c6", dark: "#566274" },
  gold: { light: "#fff2a8", mid: "#f4c20d", dark: "#9a6b00" },
  platinum: { light: "#e6fbff", mid: "#7dd3e8", dark: "#23707f" },
  diamond: { light: "#e6f1ff", mid: "#5aa9ff", dark: "#2447c9" },
  heroic: { light: "#ffd6a8", mid: "#ff7a3d", dark: "#a01c0b" },
  grandmaster: { light: "#f3dcff", mid: "#b05cff", dark: "#52189e" },
};

const OUTER = "M32 3 L58 12 V36 C58 52 46 63 32 69 C18 63 6 52 6 36 V12 Z";
const INNER = "M32 9 L52 16 V36 C52 48 43 57 32 63 C21 57 12 48 12 36 V16 Z";
const GLOSS = "M32 3 L58 12 V21 C44 16 20 16 6 21 V12 Z";
const CHEVRON = "M20 36 L32 26 L44 36 L44 41 L32 31 L20 41 Z";
const STAR =
  "M32 21 L35.8 30.7 L46.3 31.4 L38.2 38 L40.8 48.1 L32 42.5 L23.2 48.1 L25.8 38 L17.7 31.4 L28.2 30.7 Z";

// A four-pointed sparkle centred on (x, y).
const sparkle = (x, y, r) =>
  `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z`;

function Emblem({ rank, c }) {
  switch (rank) {
    case "bronze":
      return <path d={CHEVRON} transform="translate(0 3)" />;
    case "silver":
      return (
        <>
          <path d={CHEVRON} transform="translate(0 -2)" />
          <path d={CHEVRON} transform="translate(0 7)" />
        </>
      );
    case "gold":
      return <path d={STAR} />;
    case "platinum":
      return (
        <>
          <circle cx="32" cy="36" r="18" fill="none" stroke={c.light} strokeWidth="1.6" strokeOpacity=".8" />
          <path d={STAR} transform="translate(32 36) scale(.78) translate(-32 -36)" />
        </>
      );
    case "diamond":
      return (
        <>
          <path d="M20 31 L26 24 H38 L44 31 L32 48 Z" />
          <path
            d="M20 31 H44 M26 24 L30 31 L32 48 M38 24 L34 31 L32 48 M30 31 L32 24 L34 31"
            fill="none"
            stroke={c.dark}
            strokeWidth=".8"
            strokeOpacity=".7"
          />
        </>
      );
    case "heroic":
      return (
        <>
          <path d="M32 21 C34 28 42 30 42 38 C42 44 37 49 32 49 C27 49 22 44 22 38 C22 34 25 31 26 28 C28 31 29 31 30 30 C31 27 31 24 32 21 Z" />
          <path
            d="M32 33 C33 37 37 38 37 42 C37 45 35 47 32 47 C29 47 27 45 27 42 C27 39 31 37 32 33 Z"
            fill={c.light}
            stroke="none"
          />
        </>
      );
    case "grandmaster":
      return (
        <>
          <path d="M18 42 L16 26 L25 33 L32 21 L39 33 L48 26 L46 42 Z" />
          <path d="M18 45 H46 V49 H18 Z" />
          <circle cx="16" cy="25" r="2.2" />
          <circle cx="32" cy="19.5" r="2.2" />
          <circle cx="48" cy="25" r="2.2" />
          <circle cx="32" cy="35" r="2" fill={c.dark} stroke="none" />
        </>
      );
    default:
      return null;
  }
}

export default function RankBadge({ rank, size = 48, name }) {
  const uid = useId().replace(/:/g, "");
  const c = PALETTE[rank];
  if (!c) return null;
  const label = name || rank.charAt(0).toUpperCase() + rank.slice(1);
  const shiny = rank === "diamond" || rank === "heroic" || rank === "grandmaster";

  return (
    <svg
      width={size}
      height={(size * 72) / 64}
      viewBox="0 0 64 72"
      role="img"
      aria-label={`${label} rank`}
      style={{ filter: `drop-shadow(0 0 5px ${c.mid}66)`, flexShrink: 0 }}
    >
      <title>{label}</title>
      <defs>
        <linearGradient id={`${uid}-rim`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.light} />
          <stop offset="0.5" stopColor={c.mid} />
          <stop offset="1" stopColor={c.dark} />
        </linearGradient>
        <linearGradient id={`${uid}-em`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.light} />
          <stop offset="1" stopColor={c.mid} />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="0.5" cy="0.45" r="0.65">
          <stop offset="0" stopColor={c.mid} stopOpacity="0.45" />
          <stop offset="1" stopColor={c.mid} stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={OUTER} fill={`url(#${uid}-rim)`} />
      <path d={GLOSS} fill="#ffffff" fillOpacity="0.2" />
      <path d={INNER} fill="#0b1220" />
      <path d={INNER} fill={`url(#${uid}-glow)`} />
      <path d={INNER} fill="none" stroke={c.light} strokeOpacity="0.35" strokeWidth="0.8" />
      <g fill={`url(#${uid}-em)`} stroke={c.dark} strokeWidth="0.6" strokeLinejoin="round">
        <Emblem rank={rank} c={c} />
      </g>
      {shiny && (
        <>
          <path d={sparkle(58, 7, 4.5)} fill={c.light} />
          <path d={sparkle(6, 9, 3)} fill={c.light} fillOpacity="0.85" />
        </>
      )}
    </svg>
  );
}

// Badge with its name beside it.
export function RankChip({ rank, name, size = 28 }) {
  if (!rank) return null;
  return (
    <span className="inline-flex items-center gap-2">
      <RankBadge rank={rank} size={size} name={name} />
      <span className="text-sm font-medium text-slate-200">{name}</span>
    </span>
  );
}