import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  Calendar,
  Clock,
  Download,
  Flame,
  IndianRupee,
  Info,
  Layers,
  RefreshCw,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { api, errorText } from "../api";
import { formatCompactMoney, formatMoney } from "../format";

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

const isoToDate = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const mondayOf = (d) => addDays(d, -((d.getDay() + 6) % 7));
const show = (d, opts) => d.toLocaleDateString("en-IN", opts);
const daysBetween = (a, b) =>
  Math.round((isoToDate(b) - isoToDate(a)) / 86400000) + 1;

function niceMax(value) {
  if (value <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 6 ? 6 : n <= 8 ? 8 : 10;
  return m * pow;
}

const compactMoney = (v) =>
  `₹${new Intl.NumberFormat("en-IN", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(v)}`;

const RANGES = [
  { id: "7d", label: "7 days", long: "Last 7 days", group: "day" },
  { id: "30d", label: "30 days", long: "Last 30 days", group: "day" },
  { id: "3m", label: "3 months", long: "Last 13 weeks", group: "week" },
  { id: "1y", label: "1 year", long: "Last 12 months", group: "month" },
];

const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function buildRange(id) {
  const def = RANGES.find((r) => r.id === id);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const buckets = [];
  let from;
  let keyOf;

  if (def.group === "day") {
    const n = id === "7d" ? 7 : 30;
    from = addDays(today, -(n - 1));
    keyOf = (s) => s;

    for (let i = 0; i < n; i++) {
      const d = addDays(from, i);
      const everyFifth = (n - 1 - i) % 5 === 0;
      buckets.push({
        key: iso(d),
        label:
          n === 7
            ? show(d, { weekday: "short" })
            : everyFifth
              ? show(d, { day: "numeric", month: "short" })
              : "",
        sub: n === 7 ? String(d.getDate()) : "",
        full: show(d, {
          weekday: "short",
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
      });
    }
  } else if (def.group === "week") {
    from = addDays(mondayOf(today), -12 * 7);
    keyOf = (s) => iso(mondayOf(isoToDate(s)));

    for (let i = 0; i < 13; i++) {
      const start = addDays(from, i * 7);
      const end = addDays(start, 6) > today ? today : addDays(start, 6);
      const dm = { day: "numeric", month: "short" };
      buckets.push({
        key: iso(start),
        label: (12 - i) % 2 === 0 ? show(start, dm) : "",
        sub: "",
        full: `Week of ${show(start, dm)} – ${show(end, dm)}`,
      });
    }
  } else {
    from = new Date(today.getFullYear(), today.getMonth() - 11, 1);
    keyOf = (s) => `${s.slice(0, 7)}-01`;

    for (let i = 0; i < 12; i++) {
      const d = new Date(from.getFullYear(), from.getMonth() + i, 1);
      buckets.push({
        key: iso(d),
        label: show(d, { month: "short" }),
        sub: d.getMonth() === 0 || i === 0 ? String(d.getFullYear()) : "",
        full: show(d, { month: "long", year: "numeric" }),
      });
    }
  }

  return {
    id,
    group: def.group,
    long: def.long,
    from: iso(from),
    to: iso(today),
    displaySpan: `${show(from, { day: "numeric", month: "short", year: "numeric" })} – ${show(today, { day: "numeric", month: "short", year: "numeric" })}`,
    buckets,
    keyOf,
  };
}

const SEGMENTS = [
  {
    key: "with_active_subscription",
    label: "Active Plan",
    hint: "Plan running today",
    bar: "bg-emerald-500",
    dot: "bg-emerald-400",
    to: "/lists/active",
  },
  {
    key: "upcoming_only",
    label: "Starts Later",
    hint: "Purchased, starts in future",
    bar: "bg-sky-500",
    dot: "bg-sky-400",
  },
  {
    key: "expired",
    label: "Expired",
    hint: "No active or upcoming plan",
    bar: "bg-rose-500",
    dot: "bg-rose-400",
    to: "/lists/expired",
  },
  {
    key: "never_subscribed",
    label: "No Plan Yet",
    hint: "Registered without a plan",
    bar: "bg-amber-500",
    dot: "bg-amber-400",
  },
  {
    key: "deactivated",
    label: "Deactivated",
    hint: "Archived by staff",
    bar: "bg-slate-600",
    dot: "bg-slate-500",
  },
];

// ---------- Reusable Visualization Components ----------

function DeltaBadge({ percent, label = "vs prior period" }) {
  if (percent === null || percent === undefined) {
    return (
      <span className="inline-flex items-center rounded-full bg-white/[0.05] px-2 py-0.5 text-[11px] font-medium text-slate-400">
        No prior baseline
      </span>
    );
  }
  const num = Number(percent);
  const up = num >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        up ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"
      }`}
    >
      {up ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
      {Math.abs(num).toFixed(1)}% <span className="ml-0.5 font-normal opacity-80">{label}</span>
    </span>
  );
}

function MetricCard({
  icon: Icon,
  accent = "text-emerald-400",
  iconBg = "bg-emerald-500/15 text-emerald-400",
  label,
  value,
  valueTitle,
  sub,
  tooltip,
  badge,
  to,
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {label}
          </span>
          {tooltip && (
            <span title={tooltip} className="shrink-0 text-slate-500 hover:text-slate-300">
              <Info size={12} />
            </span>
          )}
        </div>
        {Icon && (
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
            <Icon size={14} />
          </span>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-baseline gap-2">
        <p
          className={`text-2xl font-bold leading-none tracking-tight tabular-nums ${accent}`}
          title={valueTitle || String(value)}
        >
          {value}
        </p>
        {badge}
      </div>

      {sub && <p className="mt-2 text-xs leading-snug text-slate-400">{sub}</p>}
    </>
  );

  const cls =
    "block min-w-0 rounded-xl border border-white/[0.07] bg-slate-900/80 p-4 transition-all duration-150 hover:border-white/[0.14] hover:bg-slate-900";

  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function TrendBarChart({
  title,
  subtitle,
  total,
  badge,
  data,
  format,
  axis,
  busy,
  barColor = "bg-emerald-500/85 group-hover:bg-emerald-400",
}) {
  const values = data.map((d) => d.value);
  const maxVal = Math.max(...values, 0);
  const top = niceMax(maxVal);
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const avgPct = top > 0 ? Math.min(100, (avg / top) * 100) : 0;
  const gap = data.length > 14 ? "gap-1" : "gap-2";

  const tipSide = (i) =>
    i < data.length * 0.2
      ? "left-0"
      : i > data.length * 0.8
        ? "right-0"
        : "left-1/2 -translate-x-1/2";

  return (
    <section
      className={`min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5 transition-opacity duration-200 ${
        busy ? "opacity-55" : ""
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-100">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-white">
            {total}
          </p>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          {badge}
          {maxVal > 0 && (
            <span className="text-[11px] text-slate-400">
              Avg / slot: <strong className="text-slate-200">{format(Math.round(avg))}</strong>
            </span>
          )}
        </div>
      </div>

      <div className="mt-6 flex gap-3">
        <div className="relative h-44 w-12 shrink-0 text-right text-[11px] tabular-nums text-slate-400">
          <span className="absolute right-0 top-0 -translate-y-1/2">{axis(top)}</span>
          <span className="absolute right-0 top-1/2 -translate-y-1/2">{axis(top / 2)}</span>
          <span className="absolute bottom-0 right-0 translate-y-1/2">{axis(0)}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative h-44">
            <div className="absolute inset-x-0 top-0 border-t border-dashed border-white/[0.08]" />
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-white/[0.08]" />
            <div className="absolute inset-x-0 bottom-0 border-t border-white/15" />

            {/* Subtle period-average reference line */}
            {maxVal > 0 && avgPct > 2 && (
              <div
                className="pointer-events-none absolute inset-x-0 z-[1] border-t border-dotted border-amber-400/45"
                style={{ bottom: `${avgPct}%` }}
                title={`Period average: ${format(Math.round(avg))}`}
              />
            )}

            <div className={`relative z-[2] flex h-full items-end ${gap}`}>
              {data.map((d, i) => (
                <div
                  key={d.key}
                  className="group flex h-full min-w-0 flex-1 items-end"
                  aria-label={`${d.full}: ${format(d.value)}`}
                >
                  <div
                    className={`relative w-full rounded-t-md transition-all duration-300 ${
                      d.value > 0 ? barColor : "bg-white/[0.04]"
                    }`}
                    style={{
                      height: d.value > 0 ? `${(d.value / top) * 100}%` : "2px",
                      minHeight: d.value > 0 ? 4 : 2,
                    }}
                  >
                    <div
                      className={`pointer-events-none absolute bottom-full z-20 mb-2 whitespace-nowrap rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100 ${tipSide(i)}`}
                    >
                      <span className="font-bold text-white">{format(d.value)}</span>
                      <span className="block text-[11px] text-slate-400">{d.full}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={`mt-2 flex ${gap}`}>
            {data.map((d) => (
              <div key={d.key} className="relative h-8 min-w-0 flex-1">
                <span className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap text-[11px] text-slate-300">
                  {d.label}
                </span>
                <span className="absolute left-1/2 top-4 -translate-x-1/2 whitespace-nowrap text-[10px] text-slate-500">
                  {d.sub}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function MembershipSnapshot({ members }) {
  const total = members.total || 0;
  const parts = SEGMENTS.map((s) => ({
    ...s,
    count: members[s.key] || 0,
  }));

  const sum = parts.reduce((a, p) => a + p.count, 0);
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users size={16} className="text-emerald-400" />
          <h2 className="text-sm font-bold text-slate-100">
            Current Membership Snapshot ({total} total)
          </h2>
        </div>

        <span className="rounded-full border border-white/[0.08] bg-slate-950/75 px-2.5 py-0.5 text-[11px] font-medium text-slate-400">
          Live point-in-time state · Not filtered by date range
        </span>
      </div>

      <div
        className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-800"
        role="img"
        aria-label="Members by plan state"
      >
        {parts
          .filter((p) => p.count > 0)
          .map((p) => (
            <div
              key={p.key}
              className={`${p.bar} h-full transition-all duration-300`}
              style={{ width: `${(p.count / (sum || 1)) * 100}%` }}
              title={`${p.label}: ${p.count} (${pct(p.count)}%)`}
            />
          ))}
      </div>

      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {parts.map((p) => {
          const inner = (
            <div className="rounded-xl border border-white/[0.06] bg-slate-950/60 p-3 transition hover:border-white/[0.14] hover:bg-slate-950">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${p.dot}`} />
                <span className="truncate text-xs font-semibold text-slate-200">
                  {p.label}
                </span>
              </div>

              <p className="mt-1.5 text-xl font-bold tabular-nums text-white">
                {p.count}{" "}
                <span className="text-xs font-normal text-slate-400">
                  {pct(p.count)}%
                </span>
              </p>

              <p className="mt-0.5 truncate text-[11px] text-slate-400">{p.hint}</p>
            </div>
          );

          return (
            <li key={p.key} className="min-w-0">
              {p.to ? (
                <Link to={p.to} className="block">
                  {inner}
                </Link>
              ) : (
                inner
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function HourlyDistributionChart({ peakHours }) {
  // Show active gym window (5 AM – 11 PM) unless activity exists outside those hours
  const activeHours = useMemo(() => {
    const hasEarlyLate = peakHours.some(
      (h) => (h.hour < 5 || h.hour > 22) && h.count > 0
    );
    return hasEarlyLate
      ? peakHours
      : peakHours.filter((h) => h.hour >= 5 && h.hour <= 22);
  }, [peakHours]);

  const maxCount = Math.max(...activeHours.map((h) => h.count), 0);
  const top = niceMax(maxCount);
  const hourLabel = (h) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`;
  const fullHour = (h) => `${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"}`;

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-100">Hourly Traffic Distribution</h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Check-ins by hour of day (gym local time)
          </p>
        </div>
        {maxCount > 0 && (
          <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
            Peak: {maxCount} check-ins/hr
          </span>
        )}
      </div>

      {maxCount === 0 ? (
        <p className="mt-6 rounded-xl border border-white/[0.05] bg-slate-950/50 py-8 text-center text-xs text-slate-400">
          No check-ins recorded during this date range.
        </p>
      ) : (
        <div className="mt-5">
          <div className="flex h-36 items-end gap-1.5">
            {activeHours.map((slot) => {
              const isPeak = slot.count === maxCount && maxCount > 0;
              return (
                <div
                  key={slot.hour}
                  className="group flex h-full min-w-0 flex-1 flex-col justify-end"
                >
                  <div
                    className={`relative w-full rounded-t transition-all ${
                      slot.count === 0
                        ? "bg-white/[0.04]"
                        : isPeak
                          ? "bg-amber-400"
                          : "bg-sky-500/80 group-hover:bg-sky-400"
                    }`}
                    style={{
                      height: slot.count > 0 ? `${(slot.count / top) * 100}%` : "2px",
                      minHeight: slot.count > 0 ? 4 : 2,
                    }}
                  >
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-slate-950 px-2 py-1 text-[11px] text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                      <strong>{slot.count}</strong> · {fullHour(slot.hour)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-1.5">
            {activeHours.map((slot, idx) => (
              <div key={slot.hour} className="min-w-0 flex-1 text-center">
                <span className="text-[10px] text-slate-400">
                  {idx % 2 === 0 ? hourLabel(slot.hour) : ""}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function WeeklyHeatmap({ matrix }) {
  // 2-hour buckets across the 7 days (Monday..Sunday)
  const slots = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

  const { grid, maxVal } = useMemo(() => {
    let max = 0;
    const rows = matrix.map((dayRow, dIdx) => {
      const cells = slots.map((startHr) => {
        const val = (dayRow[startHr] || 0) + (dayRow[startHr + 1] || 0);
        if (val > max) max = val;
        return { startHr, val };
      });
      return { day: WEEKDAY_SHORT[dIdx], cells };
    });
    return { grid: rows, maxVal: max };
  }, [matrix]);

  const cellTone = (val) => {
    if (!val || !maxVal) return "bg-white/[0.03]";
    const ratio = val / maxVal;
    if (ratio >= 0.75) return "bg-emerald-400 text-slate-950";
    if (ratio >= 0.5) return "bg-emerald-500/75 text-white";
    if (ratio >= 0.25) return "bg-emerald-500/40 text-emerald-100";
    return "bg-emerald-500/20 text-emerald-200";
  };

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-100">Weekly Rush-Hour Heatmap</h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Check-in density across weekdays and 2-hour windows
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
          <span>Quiet</span>
          <span className="h-2.5 w-2.5 rounded-sm bg-white/[0.04]" />
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/25" />
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/60" />
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
          <span>Peak</span>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[460px] space-y-1.5">
          <div className="grid grid-cols-[44px_repeat(12,minmax(0,1fr))] gap-1 text-center text-[10px] text-slate-400">
            <span />
            {slots.map((h) => (
              <span key={h}>{`${h % 12 || 12}${h < 12 ? "a" : "p"}`}</span>
            ))}
          </div>

          {grid.map((row) => (
            <div
              key={row.day}
              className="grid grid-cols-[44px_repeat(12,minmax(0,1fr))] items-center gap-1"
            >
              <span className="text-[11px] font-semibold text-slate-300">{row.day}</span>
              {row.cells.map((c) => (
                <div
                  key={c.startHr}
                  title={`${row.day} ${c.startHr}:00–${c.startHr + 2}:00 · ${c.val} check-ins`}
                  className={`flex h-6 items-center justify-center rounded text-[10px] font-semibold tabular-nums transition ${cellTone(
                    c.val
                  )}`}
                >
                  {c.val > 0 ? c.val : ""}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------- Main Page ----------

export default function Statistics() {
  const [rangeId, setRangeId] = useState("30d");
  const range = useMemo(() => buildRange(rangeId), [rangeId]);

  const [fixed, setFixed] = useState(null);
  const [ranged, setRanged] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([api("/reports/dues/"), api("/reports/members/")])
      .then(([dues, members]) => {
        if (!cancelled) setFixed({ dues, members });
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    setError("");
    const q = `date_from=${range.from}&date_to=${range.to}`;

    Promise.all([
      api(`/reports/revenue/?${q}&group=${range.group}`),
      api(`/reports/attendance/?${q}`),
      api(`/reports/statistics/?${q}&group=${range.group}`),
    ])
      .then(([revenue, attendance, stats]) => {
        if (!cancelled) {
          setRanged({ revenue, attendance, stats });
          setBusy(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(errorText(err));
          setBusy(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [range]);

  const revenueBars = useMemo(() => {
    if (!ranged) return [];
    const byKey = new Map(
      ranged.revenue.by_period.map((r) => [r.period, Number(r.total)])
    );
    return range.buckets.map((b) => ({
      ...b,
      value: byKey.get(b.key) || 0,
    }));
  }, [ranged, range]);

  const attendanceBars = useMemo(() => {
    if (!ranged) return [];
    const counts = {};
    for (const r of ranged.attendance.per_day) {
      const k = range.keyOf(r.date);
      counts[k] = (counts[k] || 0) + r.count;
    }
    return range.buckets.map((b) => ({
      ...b,
      value: counts[b.key] || 0,
    }));
  }, [ranged, range]);

  const insights = useMemo(() => {
    if (!ranged || !fixed) return [];
    const { revenue, attendance, stats } = ranged;
    const { dues, members } = fixed;
    const list = [];

    if (stats.revenue_growth?.percent !== null && stats.revenue_growth?.percent !== undefined) {
      const g = stats.revenue_growth.percent;
      list.push({
        tone: g >= 0 ? "text-emerald-400" : "text-rose-400",
        icon: TrendingUp,
        title: `Revenue ${g >= 0 ? "up" : "down"} ${Math.abs(g)}% vs prior ${range.long.toLowerCase()}`,
        detail: `${formatMoney(revenue.total)} collected vs ${formatMoney(stats.revenue_growth.previous_total)} previously.`,
      });
    }

    if (Array.isArray(stats.plan_breakdown) && stats.plan_breakdown.length > 0) {
      const topPlan = stats.plan_breakdown[0];
      if (Number(topPlan.collected) > 0) {
        list.push({
          tone: "text-sky-400",
          icon: Layers,
          title: `${topPlan.plan_name} is your top revenue plan`,
          detail: `Generated ${formatMoney(topPlan.collected)} across ${topPlan.subscriptions} subscription${topPlan.subscriptions === 1 ? "" : "s"}.`,
        });
      }
    }

    const busiestDay = attendance.busiest_weekdays?.[0];
    if (busiestDay && busiestDay.count > 0) {
      list.push({
        tone: "text-amber-400",
        icon: Flame,
        title: `${busiestDay.weekday} is your busiest training day`,
        detail: `${busiestDay.count} check-ins recorded on ${busiestDay.weekday}s in this window.`,
      });
    }

    if (stats.renewal?.rate !== null && stats.renewal?.rate !== undefined) {
      list.push({
        tone: stats.renewal.rate >= 60 ? "text-emerald-400" : "text-amber-400",
        icon: RefreshCw,
        title: `${stats.renewal.rate}% Plan Renewal Rate`,
        detail: `${stats.renewal.renewed} of ${stats.renewal.ended} ended plans renewed (${stats.renewal.churned} churned).`,
      });
    } else if (Number(dues.total_due) > 0) {
      list.push({
        tone: "text-rose-400",
        icon: Banknote,
        title: `${formatMoney(dues.total_due)} in pending member dues`,
        detail: `Recoverable balance across ${dues.count} member${dues.count === 1 ? "" : "s"}.`,
      });
    }

    if (list.length === 0 && members.total > 0) {
      list.push({
        tone: "text-slate-300",
        icon: Sparkles,
        title: "Collecting historical baseline",
        detail: "More comparative insights will unlock automatically as payments and check-ins accumulate.",
      });
    }

    return list.slice(0, 4);
  }, [ranged, fixed, range]);

  function exportCsv() {
    if (!ranged || !fixed) return;
    const { revenue, attendance, stats } = ranged;
    const rows = [
      ["Metric", "Value", "Period"],
      ["Date From", range.from, range.long],
      ["Date To", range.to, range.long],
      ["Collected Revenue", revenue.total, range.long],
      ["Previous Period Revenue", stats.revenue_growth.previous_total, "Prior Equivalent"],
      ["Revenue Growth %", stats.revenue_growth.percent ?? "N/A", range.long],
      ["Paying Members", stats.revenue.paying_members, range.long],
      ["Avg Revenue Per Paying Member", stats.revenue.avg_per_paying_member, range.long],
      ["Collection Rate %", stats.collection.rate ?? "N/A", range.long],
      ["Total Check-ins", attendance.total, range.long],
      ["New Members", stats.membership_growth.new_members, range.long],
      ["Lost Members", stats.membership_growth.lost_members, range.long],
      ["Net Membership Growth", stats.membership_growth.net, range.long],
      ["Renewal Rate %", stats.renewal.rate ?? "N/A", range.long],
      ["Retention Rate %", stats.retention.rate ?? "N/A", range.long],
      ["Active Plans (Snapshot)", fixed.members.with_active_subscription, "Current"],
      ["Outstanding Dues (Snapshot)", fixed.dues.total_due, "Current"],
    ];
    const csvContent =
      "\ufeff" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vyron-analytics-${range.id}-${range.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const header = (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Analytics Centre
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
            <Calendar size={12} className="text-emerald-400" />
            {range.displaySpan}
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Revenue performance, member retention, and floor traffic intelligence
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {ranged && fixed && (
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/85 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
          >
            <Download size={13} />
            Export CSV
          </button>
        )}

        <div
          role="group"
          aria-label="Date range"
          className="flex gap-1 rounded-xl border border-white/[0.08] bg-slate-900/85 p-1"
        >
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={r.id === rangeId}
              onClick={() => setRangeId(r.id)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                r.id === rangeId
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
    </header>
  );

  if (error) {
    return (
      <div className="space-y-5">
        {header}
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          {error}
        </div>
      </div>
    );
  }

  if (!ranged || !fixed) {
    return (
      <div className="space-y-5">
        {header}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-28 rounded-xl" />
          ))}
        </div>
        <div className="skeleton h-32 rounded-2xl" />
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="skeleton h-72 rounded-2xl" />
          <div className="skeleton h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  const { revenue, attendance, stats } = ranged;
  const { dues, members } = fixed;
  const numDays = daysBetween(range.from, range.to);
  const revenueTotal = Number(revenue.total);
  const avgDailyRevenue = numDays > 0 ? revenueTotal / numDays : 0;

  const pct = (v) => (v === null || v === undefined ? "N/A" : `${v}%`);
  const signed = (v) =>
    v === null || v === undefined ? "N/A" : `${v > 0 ? "+" : ""}${v}%`;

  const hourName = (h) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
  const peak = stats.peak_hours.reduce(
    (a, b) => (b.count > a.count ? b : a),
    { hour: 0, count: 0 }
  );

  const churnPct = stats.renewal.ended
    ? ((stats.renewal.churned * 100) / stats.renewal.ended).toFixed(1)
    : null;

  const methodRows = ["upi", "cash", "bank_transfer"].map((methodKey) => {
    const found = revenue.by_method.find((m) => m.method === methodKey);
    const val = Number(found?.total || 0);
    const cnt = found?.count || 0;
    const share = revenueTotal > 0 ? Math.round((val / revenueTotal) * 100) : 0;
    const label =
      methodKey === "upi" ? "UPI" : methodKey === "cash" ? "Cash" : "Bank Transfer";
    const barCls =
      methodKey === "upi"
        ? "bg-emerald-400"
        : methodKey === "cash"
          ? "bg-sky-400"
          : "bg-violet-400";
    return { label, val, cnt, share, barCls };
  });

  const weekdayRows = attendance.busiest_weekdays.map((w) => ({
    label: w.weekday,
    value: w.count,
  }));
  const maxWeekday = Math.max(...weekdayRows.map((r) => r.value), 0) || 1;

  return (
    <div className="space-y-6">
      {header}

      {/* A. EXECUTIVE KPI SUMMARY STRIP */}
      <section
        aria-label="Key performance indicators"
        className={`grid grid-cols-2 gap-3 lg:grid-cols-5 transition-opacity duration-200 ${
          busy ? "opacity-60" : ""
        }`}
      >
        <MetricCard
          icon={IndianRupee}
          accent="text-emerald-400"
          iconBg="bg-emerald-500/15 text-emerald-400"
          label="Collected Revenue"
          value={formatCompactMoney(revenue.total)}
          valueTitle={formatMoney(revenue.total)}
          badge={<DeltaBadge percent={stats.revenue_growth.percent} label="" />}
          sub={`${formatMoney(Math.round(avgDailyRevenue))}/day avg · Void excluded`}
          tooltip="Total non-voided payments received during the selected period."
        />

        <MetricCard
          icon={Activity}
          accent="text-sky-400"
          iconBg="bg-sky-500/15 text-sky-400"
          label="Total Check-ins"
          value={attendance.total}
          sub={`${(attendance.total / numDays).toFixed(1)} visits/day · ${
            peak.count ? `Peak ${hourName(peak.hour)}` : "No peak yet"
          }`}
          tooltip="Total member check-ins logged in the selected date range."
        />

        <MetricCard
          icon={RefreshCw}
          accent="text-violet-400"
          iconBg="bg-violet-500/15 text-violet-400"
          label="Renewal Rate"
          value={pct(stats.renewal.rate)}
          sub={
            stats.renewal.ended > 0
              ? `${stats.renewal.renewed} of ${stats.renewal.ended} ended plans renewed`
              : "No plans ended in this period"
          }
          tooltip="Percentage of subscriptions ending in this period where the member purchased a subsequent plan."
        />

        <MetricCard
          icon={Wallet}
          accent="text-amber-300"
          iconBg="bg-amber-500/15 text-amber-400"
          label="Collection Rate"
          value={pct(stats.collection.rate)}
          sub={
            Number(stats.collection.billed) > 0
              ? `${formatCompactMoney(stats.collection.collected)} of ${formatCompactMoney(stats.collection.billed)} billed`
              : "No new plans started in range"
          }
          tooltip="Collected payments capped at plan price divided by total value of plans started in this period."
        />

        <MetricCard
          to="/payments"
          icon={Banknote}
          accent={Number(dues.total_due) > 0 ? "text-rose-400" : "text-emerald-400"}
          iconBg={
            Number(dues.total_due) > 0
              ? "bg-rose-500/15 text-rose-400"
              : "bg-emerald-500/15 text-emerald-400"
          }
          label="Outstanding Dues"
          value={formatCompactMoney(dues.total_due)}
          valueTitle={formatMoney(dues.total_due)}
          sub={`${dues.count} ${dues.count === 1 ? "member owes" : "members owe"} · Live snapshot`}
          tooltip="Current unpaid balance across all active/un-cancelled member subscriptions."
        />
      </section>

      {/* B. CURRENT MEMBERSHIP DISTRIBUTION */}
      <MembershipSnapshot members={members} />

      {/* C. FINANCIAL ANALYTICS */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 size={16} className="text-emerald-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
              Financial Performance
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Voided payments excluded · Based on actual payment dates
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <TrendBarChart
            title="Collected Revenue Over Time"
            subtitle={`Grouped by ${range.group} · ${range.long}`}
            total={formatMoney(revenue.total)}
            badge={<DeltaBadge percent={stats.revenue_growth.percent} />}
            busy={busy}
            data={revenueBars}
            format={formatMoney}
            axis={compactMoney}
            barColor="bg-emerald-500/85 group-hover:bg-emerald-400"
          />

          {/* Financial Breakdown & Unit Economics */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5">
            <div>
              <h3 className="text-sm font-bold text-slate-100">Payment Channel Mix</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Share of collected revenue ({range.long})
              </p>

              <div className="mt-4 space-y-3.5">
                {methodRows.map((m) => (
                  <div key={m.label}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-slate-200">{m.label}</span>
                      <span className="tabular-nums text-slate-300">
                        <strong className="text-white">{formatMoney(m.val)}</strong>{" "}
                        <span className="text-slate-500">({m.share}%)</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${m.barCls}`}
                        style={{ width: `${m.share}%` }}
                      />
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      {m.cnt} {m.cnt === 1 ? "receipt" : "receipts"}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 border-t border-white/[0.07] pt-3.5 text-xs">
              <div className="rounded-xl border border-white/[0.05] bg-slate-950/60 p-3">
                <span className="text-[11px] text-slate-400">Avg / Paying Member</span>
                <p className="mt-1 text-base font-bold tabular-nums text-white">
                  {formatMoney(stats.revenue.avg_per_paying_member)}
                </p>
                <span className="text-[10px] text-slate-500">
                  {stats.revenue.paying_members} paying members
                </span>
              </div>

              <div className="rounded-xl border border-white/[0.05] bg-slate-950/60 p-3">
                <span className="text-[11px] text-slate-400">Uncollected on New Plans</span>
                <p className="mt-1 text-base font-bold tabular-nums text-amber-300">
                  {formatMoney(stats.collection.outstanding)}
                </p>
                <span className="text-[10px] text-slate-500">
                  From plans started in window
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Plan Revenue Breakdown (if backend returns plan_breakdown) */}
        {Array.isArray(stats.plan_breakdown) && stats.plan_breakdown.length > 0 && (
          <div className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-100">
                  Revenue & Sales by Membership Plan
                </h3>
                <p className="text-xs text-slate-400">
                  Subscriptions started during {range.long.toLowerCase()}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="pb-2.5 font-semibold">Plan Name</th>
                    <th className="pb-2.5 font-semibold text-right">Sold</th>
                    <th className="pb-2.5 font-semibold text-right">Billed Value</th>
                    <th className="pb-2.5 font-semibold text-right">Collected</th>
                    <th className="pb-2.5 font-semibold text-right">Collection %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {stats.plan_breakdown.map((p) => {
                    const billedNum = Number(p.billed || 0);
                    const colNum = Number(p.collected || 0);
                    const cRate =
                      billedNum > 0 ? Math.round((colNum / billedNum) * 100) : 100;
                    return (
                      <tr key={p.plan_id} className="text-slate-200">
                        <td className="py-2.5 font-semibold text-white">
                          <Link
                            to={`/plans/${p.plan_id}`}
                            className="hover:text-emerald-400"
                          >
                            {p.plan_name}
                          </Link>
                        </td>
                        <td className="py-2.5 text-right tabular-nums">
                          {p.subscriptions}
                        </td>
                        <td className="py-2.5 text-right tabular-nums text-slate-300">
                          {formatMoney(p.billed)}
                        </td>
                        <td className="py-2.5 text-right font-semibold tabular-nums text-emerald-400">
                          {formatMoney(p.collected)}
                        </td>
                        <td className="py-2.5 text-right tabular-nums text-slate-300">
                          {cRate}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* D. ATTENDANCE ANALYTICS */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
              Attendance & Floor Traffic
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Counts total check-ins (max 1 per member per day)
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <TrendBarChart
            title="Check-in Volume Over Time"
            subtitle={`Grouped by ${range.group} · ${range.long}`}
            total={`${attendance.total} check-ins`}
            badge={
              <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                {(attendance.total / numDays).toFixed(1)} avg / day
              </span>
            }
            busy={busy}
            data={attendanceBars}
            format={(v) => `${v} ${v === 1 ? "check-in" : "check-ins"}`}
            axis={(v) => String(Math.round(v))}
            barColor="bg-sky-500/85 group-hover:bg-sky-400"
          />

          {/* Busiest Weekdays */}
          <div className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5">
            <h3 className="text-sm font-bold text-slate-100">Attendance by Weekday</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Total visits per day of the week ({range.long})
            </p>

            {weekdayRows.length === 0 ? (
              <p className="mt-6 text-xs text-slate-400">No check-ins in this period.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {weekdayRows.map((w, idx) => (
                  <li key={w.label}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-medium text-slate-200">
                        {idx === 0 && w.value > 0 && (
                          <Flame size={12} className="text-amber-400" />
                        )}
                        {w.label}
                      </span>
                      <span className="font-semibold tabular-nums text-slate-100">
                        {w.value}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          idx === 0 && w.value > 0 ? "bg-amber-400" : "bg-sky-500/80"
                        }`}
                        style={{ width: `${(w.value / maxWeekday) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <HourlyDistributionChart peakHours={stats.peak_hours} />
          {Array.isArray(stats.weekday_hours) && stats.weekday_hours.length === 7 && (
            <WeeklyHeatmap matrix={stats.weekday_hours} />
          )}
        </div>
      </section>

      {/* E. MEMBERSHIP GROWTH, RETENTION & DATA-BACKED INSIGHTS */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck size={16} className="text-violet-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
              Growth, Retention & Insights
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Hover info icons for exact cohort definitions
          </span>
        </div>

        <div
          className={`grid grid-cols-2 gap-3 lg:grid-cols-4 transition-opacity duration-200 ${
            busy ? "opacity-60" : ""
          }`}
        >
          <MetricCard
            icon={UserPlus}
            accent="text-emerald-400"
            iconBg="bg-emerald-500/15 text-emerald-400"
            label="Net Member Growth"
            value={`${stats.membership_growth.net > 0 ? "+" : ""}${stats.membership_growth.net}`}
            sub={`${stats.membership_growth.new_members} joined · ${stats.membership_growth.lost_members} expired without renewal`}
            tooltip="New members created in period minus members whose final subscription ended in period."
          />

          <MetricCard
            icon={Users}
            accent="text-sky-400"
            iconBg="bg-sky-500/15 text-sky-400"
            label="Cohort Retention"
            value={pct(stats.retention.rate)}
            sub={
              stats.retention.members_at_start > 0
                ? `${stats.retention.retained} of ${stats.retention.members_at_start} active at start still active`
                : "No active cohort at period start"
            }
            tooltip="Members who held a running plan on the first day of this range and still hold a running plan at the end of the range."
          />

          <MetricCard
            icon={RefreshCw}
            accent="text-rose-400"
            iconBg="bg-rose-500/15 text-rose-400"
            label="Plan Churn Rate"
            value={pct(churnPct)}
            sub={
              stats.renewal.ended > 0
                ? `${stats.renewal.churned} of ${stats.renewal.ended} ended plans not renewed`
                : "No ended plans to evaluate"
            }
            tooltip="Percentage of plans that ended within this window and have not been followed by a subsequent plan."
          />

          <MetricCard
            icon={TrendingUp}
            accent="text-amber-300"
            iconBg="bg-amber-500/15 text-amber-400"
            label="Plans Sold"
            value={stats.plans.first_purchases + stats.plans.renewals}
            sub={`${stats.plans.first_purchases} first-time · ${stats.plans.renewals} renewals`}
            tooltip="Non-cancelled subscriptions starting within the selected date range."
          />
        </div>

        {/* Deterministic Insights Strip */}
        {insights.length > 0 && (
          <div className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5">
            <div className="mb-3 flex items-center gap-2">
              <Sparkles size={15} className="text-emerald-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Key Takeaways ({range.long})
              </h3>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {insights.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border border-white/[0.06] bg-slate-950/65 p-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <Icon size={15} className={`shrink-0 ${item.tone}`} />
                      <p className="text-xs font-bold text-slate-100">{item.title}</p>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                      {item.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}