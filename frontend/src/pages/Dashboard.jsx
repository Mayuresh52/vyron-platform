import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Gift,
  Hourglass,
  IndianRupee,
  MessageCircle,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  Wallet,
} from "lucide-react";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";
import { formatCompactMoney, formatDate, formatDateTime, formatMoney } from "../format";
import { whatsappLink } from "../whatsapp";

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

function initials(name) {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function niceMax(value) {
  if (value <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 6 ? 6 : n <= 8 ? 8 : 10;
  return m * pow;
}

const compactMoney = (v) =>
  `₹${new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(v)}`;

const EXPIRING_DAYS = 7;

const RANGES = [
  { id: "7d", label: "7D", long: "Last 7 days", group: "day" },
  { id: "30d", label: "30D", long: "Last 30 days", group: "day" },
  { id: "3m", label: "3M", long: "Last 13 weeks", group: "week" },
  { id: "1y", label: "1Y", long: "Last 12 months", group: "month" },
];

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
        full: show(d, { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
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
  return { id, group: def.group, long: def.long, from: iso(from), to: iso(today), buckets, keyOf };
}

const TONES = {
  emerald: {
    iconBg: "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/20",
    label: "text-emerald-300/90",
    value: "text-emerald-400",
    borderHover: "hover:border-emerald-500/35",
  },
  sky: {
    iconBg: "bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/20",
    label: "text-sky-300/90",
    value: "text-sky-400",
    borderHover: "hover:border-sky-500/35",
  },
  amber: {
    iconBg: "bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/20",
    label: "text-amber-300/90",
    value: "text-amber-400",
    borderHover: "hover:border-amber-500/35",
  },
  rose: {
    iconBg: "bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/20",
    label: "text-rose-300/90",
    value: "text-rose-400",
    borderHover: "hover:border-rose-500/35",
  },
  violet: {
    iconBg: "bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/20",
    label: "text-violet-300/90",
    value: "text-violet-400",
    borderHover: "hover:border-violet-500/35",
  },
};

const SEGMENTS = [
  {
    key: "with_active_subscription",
    label: "Active Plan",
    bar: "bg-emerald-500",
    dot: "bg-emerald-400",
    to: "/lists/active",
  },
  {
    key: "upcoming_only",
    label: "Starts Later",
    bar: "bg-sky-500",
    dot: "bg-sky-400",
  },
  {
    key: "expired",
    label: "Expired",
    bar: "bg-rose-500",
    dot: "bg-rose-400",
    to: "/lists/expired",
  },
  {
    key: "never_subscribed",
    label: "No Plan Yet",
    bar: "bg-amber-500",
    dot: "bg-amber-400",
  },
  {
    key: "deactivated",
    label: "Deactivated",
    bar: "bg-slate-600",
    dot: "bg-slate-500",
  },
];

// ---------- Subcomponents ----------

function TodayOverviewStrip({ items }) {
  return (
    <section
      aria-label="Today's overview"
      className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-4 sm:p-5"
      style={{
        backgroundImage:
          "radial-gradient(ellipse at top left, rgba(16,185,129,0.09), transparent 55%)",
      }}
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Today at a Glance
          </h2>
        </div>
        <span className="text-[11px] text-slate-500">Live gym pulse</span>
      </div>

      <div
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {items.map((it) => {
          const t = TONES[it.tone] || TONES.emerald;
          const Icon = it.icon;
          const inner = (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className={`text-[11px] font-semibold uppercase tracking-wider ${t.label}`}>
                  {it.label}
                </p>
                <p className={`mt-1.5 text-2xl font-bold tracking-tight tabular-nums ${t.value}`}>
                  {it.value}
                </p>
                {it.sub && (
                  <p className="mt-1 truncate text-xs text-slate-400">{it.sub}</p>
                )}
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${t.iconBg}`}>
                  <Icon size={17} />
                </span>
                {it.to && (
                  <ArrowUpRight
                    size={14}
                    className="text-slate-500 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-slate-200"
                  />
                )}
              </div>
            </div>
          );

          const baseClass = `group block rounded-xl border border-white/[0.06] bg-slate-950/60 p-3.5 transition-all duration-150 ${
            it.to ? `hover:bg-slate-950/90 ${t.borderHover}` : ""
          }`;

          return it.to ? (
            <Link key={it.label} to={it.to} className={baseClass}>
              {inner}
            </Link>
          ) : (
            <div key={it.label} className={baseClass}>
              {inner}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function KpiCard({ icon: Icon, tone, label, value, valueTitle, hint, badge, to }) {
  const t = TONES[tone] || TONES.emerald;
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${t.iconBg}`}>
          <Icon size={15} />
        </span>
      </div>
      <div className="mt-2.5 flex items-baseline gap-2">
        <p
          className="text-2xl font-bold leading-none tracking-tight tabular-nums text-slate-100"
          title={valueTitle || String(value)}
        >
          {value}
        </p>
        {badge && (
          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-slate-300">
            {badge}
          </span>
        )}
      </div>
      <p className="mt-2 truncate text-xs text-slate-400">{hint}</p>
    </>
  );

  const cls = `group block rounded-xl border border-white/[0.07] bg-slate-900/75 p-4 transition-all duration-150 hover:bg-slate-900 ${t.borderHover}`;
  return to ? (
    <Link to={to} className={cls}>
      {content}
    </Link>
  ) : (
    <div className={cls}>{content}</div>
  );
}

function MembershipHealthBar({ members }) {
  const total = members.total || 0;
  const parts = SEGMENTS.map((s) => ({ ...s, count: members[s.key] || 0 }));
  const sum = parts.reduce((acc, p) => acc + p.count, 0);
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);

  return (
    <div className="rounded-xl border border-white/[0.07] bg-slate-900/75 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users size={15} className="text-emerald-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Member Base Distribution ({total})
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {parts.map((p) => {
            const inner = (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                <span className={`h-2 w-2 rounded-full ${p.dot}`} />
                <span>{p.label}:</span>
                <strong className="font-semibold tabular-nums text-white">{p.count}</strong>
                <span className="text-slate-500">({pct(p.count)}%)</span>
              </span>
            );
            return p.to ? (
              <Link
                key={p.key}
                to={p.to}
                className="transition-colors hover:text-emerald-400"
              >
                {inner}
              </Link>
            ) : (
              <span key={p.key}>{inner}</span>
            );
          })}
        </div>
      </div>

      <div
        className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-800"
        role="img"
        aria-label="Member base distribution bar"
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
    </div>
  );
}

function InteractiveBarChart({ data, format, axis, busy, accentBar = "bg-emerald-500/80 group-hover:bg-emerald-400" }) {
  const top = niceMax(Math.max(...data.map((d) => d.value), 0));
  const gap = data.length > 14 ? "gap-1" : "gap-2";
  const tipSide = (i) =>
    i < data.length * 0.2
      ? "left-0"
      : i > data.length * 0.8
        ? "right-0"
        : "left-1/2 -translate-x-1/2";

  return (
    <div className={`transition-opacity duration-200 ${busy ? "opacity-55" : ""}`}>
      <div className="mt-4 flex gap-3">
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

            <div className={`relative flex h-full items-end ${gap}`}>
              {data.map((d, i) => (
                <div
                  key={d.key}
                  className="group flex h-full min-w-0 flex-1 items-end"
                  aria-label={`${d.full}: ${format(d.value)}`}
                >
                  <div
                    className={`relative w-full rounded-t-md transition-all duration-300 ${accentBar}`}
                    style={{
                      height: `${(d.value / top) * 100}%`,
                      minHeight: d.value > 0 ? 4 : 0,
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
    </div>
  );
}

function AnalyticsStudio({ isOwner, month, attendanceSnapshot }) {
  const [rangeId, setRangeId] = useState("7d");
  const [activeTab, setActiveTab] = useState(isOwner ? "revenue" : "attendance");
  const [state, setState] = useState({
    loading: true,
    error: "",
    revenue: null,
    attendance: null,
  });

  const range = useMemo(() => buildRange(rangeId), [rangeId]);

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: "" }));
    const q = `date_from=${range.from}&date_to=${range.to}`;
    Promise.all([
      isOwner ? api(`/reports/revenue/?${q}&group=${range.group}`) : null,
      api(`/reports/attendance/?${q}`),
    ])
      .then(([revenue, attendance]) => {
        if (!cancelled) setState({ loading: false, error: "", revenue, attendance });
      })
      .catch((err) => {
        if (!cancelled) setState((s) => ({ ...s, loading: false, error: errorText(err) }));
      });
    return () => {
      cancelled = true;
    };
  }, [range, isOwner]);

  const { loading, error, revenue, attendance } = state;

  const revenueBars = useMemo(() => {
    if (!revenue) return [];
    const byKey = new Map(revenue.by_period.map((r) => [r.period, Number(r.total)]));
    return range.buckets.map((b) => ({ ...b, value: byKey.get(b.key) || 0 }));
  }, [revenue, range]);

  const attendanceBars = useMemo(() => {
    if (!attendance) return [];
    const counts = {};
    for (const r of attendance.per_day) {
      const k = range.keyOf(r.date);
      counts[k] = (counts[k] || 0) + r.count;
    }
    return range.buckets.map((b) => ({ ...b, value: counts[b.key] || 0 }));
  }, [attendance, range]);

  // Period comparison: first half vs second half of selected buckets (when >= 2 buckets)
  const periodComparison = useMemo(() => {
    const series = activeTab === "revenue" ? revenueBars : attendanceBars;
    if (!series || series.length < 2) return null;
    const mid = Math.floor(series.length / 2);
    const prevSum = series.slice(0, mid).reduce((a, b) => a + b.value, 0);
    const currSum = series.slice(mid).reduce((a, b) => a + b.value, 0);
    if (prevSum === 0) return null;
    const pctChange = Math.round(((currSum - prevSum) / prevSum) * 100);
    return { pctChange, up: pctChange >= 0 };
  }, [activeTab, revenueBars, attendanceBars]);

  const avgDailyCheckins = useMemo(() => {
    if (!attendance || !range.buckets.length) return 0;
    const daysCount = rangeId === "7d" ? 7 : rangeId === "30d" ? 30 : rangeId === "3m" ? 91 : 365;
    return (attendance.total / daysCount).toFixed(1);
  }, [attendance, range, rangeId]);

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-4 sm:p-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 mr-2">
            <BarChart3 size={16} className="text-emerald-400" />
            <h2 className="text-sm font-bold text-slate-100">Performance Analytics</h2>
          </div>

          <div className="inline-flex rounded-xl border border-white/[0.07] bg-slate-950/75 p-1">
            {isOwner && (
              <button
                type="button"
                onClick={() => setActiveTab("revenue")}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  activeTab === "revenue"
                    ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/30"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Revenue
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab("attendance")}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                activeTab === "attendance"
                  ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/30"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Attendance
            </button>
          </div>
        </div>

        <div
          role="group"
          aria-label="Analytics time range"
          className="flex gap-1 rounded-xl border border-white/[0.07] bg-slate-950/75 p-1"
        >
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={r.id === rangeId}
              onClick={() => setRangeId(r.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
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

      {error && <p className="mt-4 text-xs text-rose-400">{error}</p>}

      {!error && !revenue && !attendance && <div className="skeleton mt-4 h-64 rounded-xl" />}

      {!error && (revenue || attendance) && (
        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          {/* Primary Chart Column */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-xs text-slate-400">
                  {activeTab === "revenue"
                    ? `Total Collected (${range.long})`
                    : `Total Check-ins (${range.long})`}
                </p>
                <div className="mt-1 flex items-center gap-2.5">
                  <p className="text-2xl font-bold tracking-tight tabular-nums text-white sm:text-3xl">
                    {activeTab === "revenue" && revenue
                      ? formatMoney(revenue.total)
                      : attendance
                        ? `${attendance.total} visits`
                        : "–"}
                  </p>
                  {periodComparison && (
                    <span
                      title="Second half vs first half of selected period"
                      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        periodComparison.up
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {periodComparison.up ? (
                        <ArrowUpRight size={12} />
                      ) : (
                        <ArrowDownRight size={12} />
                      )}
                      {Math.abs(periodComparison.pctChange)}%
                    </span>
                  )}
                </div>
              </div>

              <span className="rounded-lg border border-white/[0.07] bg-slate-950/70 px-2.5 py-1 text-[11px] text-slate-400">
                {activeTab === "revenue" && revenue
                  ? `${revenue.count} payments`
                  : `${avgDailyCheckins} avg / day`}
              </span>
            </div>

            {activeTab === "revenue" && revenue ? (
              <InteractiveBarChart
                data={revenueBars}
                format={formatMoney}
                axis={compactMoney}
                busy={loading}
                accentBar="bg-emerald-500/85 group-hover:bg-emerald-400"
              />
            ) : attendance ? (
              <InteractiveBarChart
                data={attendanceBars}
                format={(v) => `${v} ${v === 1 ? "check-in" : "check-ins"}`}
                axis={(v) => String(Math.round(v))}
                busy={loading}
                accentBar="bg-sky-500/85 group-hover:bg-sky-400"
              />
            ) : null}
          </div>

          {/* Right Side Breakdown Column */}
          <div className="flex flex-col justify-between rounded-xl border border-white/[0.06] bg-slate-950/60 p-4">
            {activeTab === "revenue" && revenue ? (
              <div className="space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Payment Channels ({range.long})
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Voided receipts excluded
                  </p>
                </div>

                {(() => {
                  const totalRev = Number(revenue.total || 0);
                  const methods = ["upi", "cash", "bank_transfer"].map((m) => {
                    const found = revenue.by_method.find((x) => x.method === m);
                    const amt = Number(found?.total || 0);
                    const cnt = found?.count || 0;
                    const pct = totalRev > 0 ? Math.round((amt / totalRev) * 100) : 0;
                    return { m, amt, cnt, pct };
                  });
                  const labels = { upi: "UPI", cash: "Cash", bank_transfer: "Bank Transfer" };
                  const bars = { upi: "bg-emerald-400", cash: "bg-sky-400", bank_transfer: "bg-violet-400" };

                  return (
                    <div className="space-y-3">
                      {methods.map(({ m, amt, cnt, pct }) => (
                        <div key={m} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-200">{labels[m]}</span>
                            <span className="tabular-nums text-slate-300">
                              <strong className="font-semibold text-white">{formatMoney(amt)}</strong>{" "}
                              <span className="text-slate-500">({pct}%)</span>
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full rounded-full ${bars[m]}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <p className="text-[10px] text-slate-500">
                            {cnt} {cnt === 1 ? "transaction" : "transactions"}
                          </p>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {month && (
                  <div className="border-t border-white/[0.06] pt-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Month-to-date total</span>
                      <span className="font-bold tabular-nums text-emerald-400">
                        {formatMoney(month.total)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Busiest Training Days
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Check-in volume by day of week
                  </p>
                </div>

                {(attendance?.busiest_weekdays || attendanceSnapshot?.busiest_weekdays || []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Not enough attendance logs yet to rank weekdays.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {(() => {
                      const list =
                        attendance?.busiest_weekdays ||
                        attendanceSnapshot?.busiest_weekdays ||
                        [];
                      const topDay = list[0]?.count || 1;
                      return list.slice(0, 5).map((row, idx) => (
                        <div key={row.weekday} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-1.5 font-medium text-slate-200">
                              {idx === 0 && <Flame size={12} className="text-amber-400" />}
                              {row.weekday}
                            </span>
                            <span className="font-semibold tabular-nums text-slate-300">
                              {row.count}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full rounded-full ${
                                idx === 0 ? "bg-amber-400" : "bg-sky-400/80"
                              }`}
                              style={{ width: `${Math.round((row.count / topDay) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function AttentionCenter({ dues, renewals, attendance, gymName }) {
  const defaultTab = dues && dues.results.length > 0 ? "dues" : "expiring";
  const [tab, setTab] = useState(defaultTab);

  const tabs = [
    ...(dues
      ? [
          {
            id: "dues",
            label: "Pending Dues",
            count: dues.count,
            tone: "text-rose-400",
            to: "/payments",
            linkLabel: "All dues",
          },
        ]
      : []),
    {
      id: "expiring",
      label: "Expiring Soon",
      count: renewals.ending_soon.length,
      tone: "text-amber-400",
      to: `/lists/expiring?min_days=0&max_days=${EXPIRING_DAYS}`,
      linkLabel: "All expiring",
    },
    {
      id: "expired",
      label: "Expired",
      count: renewals.recently_expired.length,
      tone: "text-rose-400",
      to: "/lists/expired",
      linkLabel: "All expired",
    },
    {
      id: "absent",
      label: `Absent ${attendance.absent_days}d+`,
      count: attendance.absent_count,
      tone: "text-sky-400",
      to: `/lists/inactive?absent_days=${attendance.absent_days}`,
      linkLabel: "All absent",
    },
  ];

  const activeMeta = tabs.find((t) => t.id === tab) || tabs[0];

  const rows = useMemo(() => {
    if (activeMeta.id === "dues" && dues) {
      return dues.results.slice(0, 6).map((r) => ({
        key: `due-${r.member}`,
        memberId: r.member,
        name: r.full_name,
        phone: r.phone,
        sub: `${r.plan_name} · Paid ${formatMoney(r.paid)} of ${formatMoney(r.price)}`,
        badge: formatMoney(r.due),
        badgeCls: "bg-rose-500/15 text-rose-300",
        msg: `Hi ${r.full_name}, a balance of ${formatMoney(r.due)} is pending for your ${r.plan_name} membership at ${gymName}. Please clear it at the front desk. Thank you!`,
      }));
    }
    if (activeMeta.id === "expiring") {
      return renewals.ending_soon.slice(0, 6).map((r) => ({
        key: `exp-${r.member}`,
        memberId: r.member,
        name: r.full_name,
        phone: r.phone,
        sub: `${r.plan_name} · Ends ${formatDate(r.end_date)}`,
        badge: r.days_left === 0 ? "Today" : `${r.days_left}d left`,
        badgeCls: "bg-amber-500/15 text-amber-300",
        msg: `Hi ${r.full_name}, your ${r.plan_name} membership at ${gymName} ends on ${formatDate(r.end_date)}. Renew early to keep your streak going!`,
      }));
    }
    if (activeMeta.id === "expired") {
      return renewals.recently_expired.slice(0, 6).map((r) => ({
        key: `past-${r.member}`,
        memberId: r.member,
        name: r.full_name,
        phone: r.phone,
        sub: `${r.plan_name} · Ended ${formatDate(r.end_date)}`,
        badge: `${Math.abs(r.days_left)}d ago`,
        badgeCls: "bg-rose-500/15 text-rose-300",
        msg: `Hi ${r.full_name}, your ${r.plan_name} membership at ${gymName} ended on ${formatDate(r.end_date)}. Renew now and get back on track!`,
      }));
    }
    return attendance.absent_members.slice(0, 6).map((r) => ({
      key: `abs-${r.member}`,
      memberId: r.member,
      name: r.full_name,
      phone: r.phone,
      sub: r.last_visit ? `Last visit ${formatDate(r.last_visit)}` : "No attendance recorded yet",
      badge: "Follow up",
      badgeCls: "bg-sky-500/15 text-sky-300",
      msg: `Hi ${r.full_name}, we haven't seen you at ${gymName} in a while. Hope all is well—come back and train with us!`,
    }));
  }, [activeMeta, dues, renewals, attendance, gymName]);

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert size={16} className="text-amber-400" />
          <h2 className="text-sm font-bold text-slate-100">Needs Attention</h2>
        </div>
        <Link
          to={activeMeta.to}
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 transition hover:text-emerald-300"
        >
          {activeMeta.linkLabel} <ArrowRight size={13} />
        </Link>
      </div>

      {/* Category Pills */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {tabs.map((t) => {
          const active = t.id === activeMeta.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? "border-emerald-500/40 bg-emerald-500/15 text-white"
                  : "border-white/[0.06] bg-slate-950/60 text-slate-400 hover:text-slate-200"
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                  active ? "bg-emerald-500/25 text-emerald-300" : "bg-white/[0.06] text-slate-300"
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Rows */}
      <div className="mt-3">
        {rows.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.05] bg-slate-950/50 px-4 py-6 text-xs text-slate-400">
            <CheckCircle2 size={16} className="shrink-0 text-emerald-400" />
            <span>All clear in this queue. Nothing requires immediate follow-up.</span>
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {rows.map((r) => {
              const wa = whatsappLink(r.phone, r.msg);
              return (
                <li key={r.key} className="flex items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-1">
                  <Link
                    to={`/members/${r.memberId}`}
                    className="group flex min-w-0 flex-1 items-center gap-3"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-bold text-slate-200 ring-1 ring-white/10">
                      {initials(r.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-100 transition group-hover:text-emerald-400">
                        {r.name}
                      </p>
                      <p className="truncate text-xs text-slate-400">{r.sub}</p>
                    </div>
                  </Link>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${r.badgeCls}`}>
                      {r.badge}
                    </span>
                    {wa && (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Send WhatsApp follow-up to ${r.name}`}
                        aria-label={`Send WhatsApp follow-up to ${r.name}`}
                        className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-1.5 text-emerald-400 transition hover:bg-emerald-500/20"
                      >
                        <MessageCircle size={14} />
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function QuickActionsGrid() {
  const { session, can } = useAuth();
  const isOwner = session?.role === "owner";

  const actions = [
    {
      show: can("check_in"),
      to: "/checkin",
      icon: ScanLine,
      tone: "emerald",
      title: "Check In Member",
      hint: "QR pass, RFID or search",
    },
    {
      show: can("add_members"),
      to: "/members/new",
      icon: UserPlus,
      tone: "sky",
      title: "Add Member",
      hint: "Create profile & assign plan",
    },
    {
      show: can("collect_payments"),
      to: "/payments",
      icon: Wallet,
      tone: "amber",
      title: "Record Payment",
      hint: "Collect fees or clear dues",
    },
    {
      show: can("add_members"),
      to: "/import",
      icon: Upload,
      tone: "violet",
      title: "Import Members",
      hint: "Bulk upload CSV / Excel",
    },
    {
      show: isOwner,
      to: "/staff",
      icon: UserCheck,
      tone: "emerald",
      title: "Invite Staff",
      hint: "Receptionists & trainers",
    },
    {
      show: true,
      to: "/statistics",
      icon: TrendingUp,
      tone: "sky",
      title: "View Reports",
      hint: "Deep revenue & retention",
    },
  ].filter((a) => a.show);

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-100">Quick Actions</h2>
        <span className="text-[11px] text-slate-500">Shortcuts</span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {actions.map((a) => {
          const t = TONES[a.tone] || TONES.emerald;
          return (
            <Link
              key={a.title}
              to={a.to}
              className={`group flex items-center gap-3 rounded-xl border border-white/[0.06] bg-slate-950/60 p-3 transition-all hover:bg-slate-950 ${t.borderHover}`}
            >
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${t.iconBg}`}>
                <a.icon size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-100 group-hover:text-emerald-400">
                  {a.title}
                </p>
                <p className="truncate text-[11px] text-slate-500">{a.hint}</p>
              </div>
              <ChevronRight
                size={15}
                className="shrink-0 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-400"
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function BusinessInsightsPanel({ members, attendance, renewals, month, dues, isOwner }) {
  const insights = useMemo(() => {
    const list = [];

    // 1. Active Plan Ratio
    if (members?.total > 0) {
      const activePct = Math.round((members.with_active_subscription / members.total) * 100);
      list.push({
        icon: Users,
        tone: "text-emerald-400",
        title: `${activePct}% Active Membership Rate`,
        detail: `${members.with_active_subscription} of ${members.total} total members currently hold an active plan.`,
      });
    }

    // 2. Busiest Weekday
    const topDay = attendance?.busiest_weekdays?.[0];
    if (topDay && topDay.count > 0) {
      list.push({
        icon: Flame,
        tone: "text-amber-400",
        title: `Peak Traffic on ${topDay.weekday}s`,
        detail: `${topDay.count} check-ins recorded on ${topDay.weekday}s over the last 30 days.`,
      });
    }

    // 3. Top Payment Method (Owner only)
    if (isOwner && month?.by_method?.length > 0) {
      const sorted = [...month.by_method].sort((a, b) => Number(b.total) - Number(a.total));
      const best = sorted[0];
      if (Number(best.total) > 0) {
        const label = best.method === "upi" ? "UPI" : best.method.replace("_", " ").toUpperCase();
        list.push({
          icon: IndianRupee,
          tone: "text-sky-400",
          title: `${label} Leads Monthly Collections`,
          detail: `${formatMoney(best.total)} across ${best.count} payments this month.`,
        });
      }
    }

    // 4. Retention / Renewal Opportunity
    const renewalPipeline =
      (renewals?.ending_soon?.length || 0) + (renewals?.recently_expired?.length || 0);
    if (renewalPipeline > 0) {
      list.push({
        icon: RefreshCw,
        tone: "text-violet-400",
        title: `${renewalPipeline} Renewal Opportunities`,
        detail: `${renewals.ending_soon.length} ending within ${EXPIRING_DAYS} days and ${renewals.recently_expired.length} recently expired.`,
      });
    } else if (dues && Number(dues.total_due) > 0) {
      list.push({
        icon: Banknote,
        tone: "text-rose-400",
        title: `${formatMoney(dues.total_due)} Recoverable Dues`,
        detail: `Spread across ${dues.count} member${dues.count === 1 ? "" : "s"} with partial payments.`,
      });
    }

    return list.slice(0, 4);
  }, [members, attendance, renewals, month, dues, isOwner]);

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <Sparkles size={15} className="text-emerald-400" />
        <h2 className="text-sm font-bold text-slate-100">Gym Operational Insights</h2>
      </div>

      {insights.length === 0 ? (
        <p className="rounded-xl border border-white/[0.05] bg-slate-950/50 p-4 text-xs text-slate-400">
          Insights will appear automatically as check-ins, plans, and payments accumulate.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {insights.map((item) => {
            const Icon = item.icon;
            return (
              <li
                key={item.title}
                className="flex items-start gap-3 rounded-xl border border-white/[0.05] bg-slate-950/55 p-3"
              >
                <Icon size={16} className={`mt-0.5 shrink-0 ${item.tone}`} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-100">{item.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                    {item.detail}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function RecentActivityFeed({ alerts, recentCheckIns, isOwner }) {
  const feed = useMemo(() => {
    const items = [];

    for (const a of alerts?.results || []) {
      if (a.kind === "payment" && isOwner) {
        items.push({
          id: a.id,
          icon: IndianRupee,
          iconCls: "bg-emerald-500/15 text-emerald-400",
          title: `${a.full_name} paid ${formatMoney(a.amount)}`,
          meta: `Via ${a.method === "upi" ? "UPI" : a.method.replace("_", " ")} · Today`,
          to: `/members/${a.member}`,
          badge: "Payment",
          badgeCls: "bg-emerald-500/15 text-emerald-300",
        });
      } else if (a.kind === "new_member") {
        items.push({
          id: a.id,
          icon: UserPlus,
          iconCls: "bg-sky-500/15 text-sky-400",
          title: `${a.full_name} joined the gym`,
          meta: "New member registration · Today",
          to: `/members/${a.member}`,
          badge: "New",
          badgeCls: "bg-sky-500/15 text-sky-300",
        });
      } else if (a.kind === "reward_ready") {
        items.push({
          id: a.id,
          icon: Gift,
          iconCls: "bg-amber-500/15 text-amber-400",
          title: `${a.full_name} unlocked a CP reward`,
          meta: a.detail || "Loyalty milestone reached",
          to: `/members/${a.member}`,
          badge: "Loyalty",
          badgeCls: "bg-amber-500/15 text-amber-300",
        });
      }
    }

    for (const c of (recentCheckIns || []).slice(0, 6)) {
      const mId = c.member ?? c.member_id;
      items.push({
        id: `checkin-${c.id}`,
        icon: QrCode,
        iconCls: "bg-teal-500/15 text-teal-400",
        title: `${c.member_name} checked in`,
        meta: formatDateTime(c.checked_in_at),
        to: mId ? `/members/${mId}` : "/checkin",
        badge: c.was_override ? "Override" : "Check-in",
        badgeCls: c.was_override
          ? "bg-amber-500/15 text-amber-300"
          : "bg-white/[0.06] text-slate-300",
      });
    }

    return items.slice(0, 8);
  }, [alerts, recentCheckIns, isOwner]);

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity size={15} className="text-emerald-400" />
          <h2 className="text-sm font-bold text-slate-100">Recent Gym Activity</h2>
        </div>
        <Link
          to="/checkin"
          className="text-xs font-semibold text-emerald-400 transition hover:text-emerald-300"
        >
          Live desk
        </Link>
      </div>

      {feed.length === 0 ? (
        <div className="rounded-xl border border-white/[0.05] bg-slate-950/50 px-4 py-6 text-center text-xs text-slate-400">
          No check-ins, payments, or registrations logged yet today.
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {feed.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.id} className="py-2.5 first:pt-1 last:pb-1">
                <Link
                  to={item.to}
                  className="group flex items-center justify-between gap-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.iconCls}`}
                    >
                      <Icon size={15} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-100 transition group-hover:text-emerald-400">
                        {item.title}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">{item.meta}</p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${item.badgeCls}`}
                  >
                    {item.badge}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Skeletons() {
  return (
    <div className="space-y-5">
      <div className="skeleton h-28 rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="skeleton h-24 rounded-xl" />
        ))}
      </div>
      <div className="skeleton h-72 rounded-2xl" />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="skeleton h-64 rounded-2xl" />
        <div className="skeleton h-64 rounded-2xl" />
      </div>
    </div>
  );
}

function DeskOverview({ gymName, refreshKey, onAlertsCount }) {
  const { can } = useAuth();
  const isOwner = can("view_revenue");
  const canDues = can("view_payments");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setError("");
    Promise.all([
      api("/reports/members/"),
      api("/reports/attendance/"),
      api(`/reports/renewals/?within_days=${EXPIRING_DAYS}`),
      isOwner ? api("/reports/revenue/") : null,
      canDues ? api("/reports/dues/") : null,
      api("/reports/alerts/").catch(() => ({ results: [], count: 0 })),
      api("/attendance/").catch(() => ({ results: [] })),
    ])
      .then(([members, attendance, renewals, month, dues, alerts, recentAtt]) => {
        if (cancelled) return;
        setData({
          members,
          attendance,
          renewals,
          month,
          dues,
          alerts,
          recentCheckIns: recentAtt?.results || [],
        });
        if (onAlertsCount) {
          onAlertsCount(alerts?.count || 0);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, [isOwner, canDues, refreshKey, onAlertsCount]);

  if (error) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
        {error}
      </div>
    );
  }
  if (!data) return <Skeletons />;

  const { members, attendance, renewals, month, dues, alerts, recentCheckIns } = data;
  const expiringSoon = renewals.ending_soon.length;
  const endsToday = renewals.ending_soon.filter((r) => r.days_left === 0).length;
  const expiredYesterday = renewals.recently_expired.filter((r) => r.days_left === -1).length;
  const yesterdayKey = iso(addDays(new Date(), -1));
  const checkinsYesterday =
    attendance.per_day.find((r) => r.date === yesterdayKey)?.count || 0;

  const todayItems = [
    ...(isOwner && dues
      ? [
          {
            label: "Collected Today",
            value: formatMoney(dues.collected_today),
            sub: "Void receipts excluded",
            tone: "emerald",
            icon: IndianRupee,
            to: "/payments",
          },
        ]
      : []),
    {
      label: "Check-ins Today",
      value: attendance.today_count,
      sub: `${checkinsYesterday} yesterday`,
      to: "/lists/checkins",
      tone: "sky",
      icon: QrCode,
    },
    {
      label: "Ending Today",
      value: endsToday,
      to: "/lists/expiring?min_days=0&max_days=0",
      sub: "Expires at midnight",
      tone: "amber",
      icon: Clock,
    },
    {
      label: "Expired Yesterday",
      value: expiredYesterday,
      to: "/lists/expired?ended_days_ago=1",
      sub: "Priority renewal follow-up",
      tone: "rose",
      icon: AlertCircle,
    },
  ];

  return (
    <div className="space-y-5">
      {/* 1. TODAY'S OVERVIEW */}
      <TodayOverviewStrip items={todayItems} />

      {/* 2. 6-METRIC GYM PERFORMANCE KPI GRID */}
      <section aria-label="Gym performance metrics" className="space-y-3">
        <div
          className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${
            dues ? "xl:grid-cols-6" : "xl:grid-cols-5"
          }`}
        >
          <KpiCard
            to="/lists/active"
            icon={Users}
            tone="emerald"
            label="Active Plans"
            value={members.with_active_subscription}
            badge={
              members.total
                ? `${Math.round((members.with_active_subscription / members.total) * 100)}%`
                : null
            }
            hint="Running today"
          />
          <KpiCard
            to={`/lists/inactive?absent_days=${attendance.absent_days}`}
            icon={UserX}
            tone="sky"
            label={`Inactive ${attendance.absent_days}d`}
            value={attendance.absent_count}
            hint="Active plan, no recent visit"
          />
          <KpiCard
            to={`/lists/expiring?min_days=0&max_days=${EXPIRING_DAYS}`}
            icon={Hourglass}
            tone="violet"
            label="Expiring Soon"
            value={expiringSoon}
            hint={`Within next ${EXPIRING_DAYS} days`}
          />
          <KpiCard
            to="/lists/expired"
            icon={AlertCircle}
            tone="rose"
            label="Expired Plans"
            value={members.expired}
            hint="Needs renewal"
          />
          <KpiCard
            to="/lists/new"
            icon={UserPlus}
            tone="amber"
            label="New This Month"
            value={members.new_this_month}
            hint="Joined this calendar month"
          />
          {dues && (
            <KpiCard
              to="/payments"
              icon={Banknote}
              tone="rose"
              label="Pending Dues"
              value={formatCompactMoney(dues.total_due)}
              valueTitle={formatMoney(dues.total_due)}
              hint={`${dues.count} ${dues.count === 1 ? "member owes" : "members owe"}`}
            />
          )}
        </div>

        <MembershipHealthBar members={members} />
      </section>

      {/* 3. INTERACTIVE REVENUE & ATTENDANCE ANALYTICS STUDIO */}
      <AnalyticsStudio
        isOwner={isOwner}
        month={month}
        attendanceSnapshot={attendance}
      />

      {/* 4. ATTENTION CENTER + QUICK ACTIONS */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <AttentionCenter
          dues={dues}
          renewals={renewals}
          attendance={attendance}
          gymName={gymName}
        />

        <div className="space-y-5">
          <QuickActionsGrid />
          <BusinessInsightsPanel
            members={members}
            attendance={attendance}
            renewals={renewals}
            month={month}
            dues={dues}
            isOwner={isOwner}
          />
        </div>
      </div>

      {/* 5. UNIFIED RECENT ACTIVITY FEED */}
      <RecentActivityFeed
        alerts={alerts}
        recentCheckIns={recentCheckIns}
        isOwner={isOwner}
      />
    </div>
  );
}

function TrainerHome() {
  const [members, setMembers] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api("/members/?is_active=true&page_size=100")
      .then((data) => {
        if (!cancelled) setMembers(data.results || []);
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
          Assigned Members {members ? `(${members.length})` : ""}
        </h2>
        <Link
          to="/workouts"
          className="text-xs font-semibold text-emerald-400 hover:text-emerald-300"
        >
          Workout Plans →
        </Link>
      </div>

      {error && <p className="text-sm text-rose-400">{error}</p>}
      {!members && !error && <div className="skeleton h-28 rounded-2xl" />}
      {members && members.length === 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-slate-900/75 p-5 text-sm text-slate-400">
          <Users size={20} className="shrink-0 text-emerald-400" />
          No members are assigned to you yet. Ask the gym owner or front desk to assign members.
        </div>
      )}
      {members && members.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((m) => (
            <li key={m.id}>
              <Link
                to={`/members/${m.id}`}
                className="group flex items-center gap-3.5 rounded-xl border border-white/[0.07] bg-slate-900/75 p-4 transition hover:border-emerald-500/35 hover:bg-slate-900"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-sm font-bold text-emerald-400 ring-1 ring-emerald-500/25">
                  {initials(m.full_name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-100 group-hover:text-emerald-400">
                    {m.full_name}
                  </p>
                  <p className="truncate text-xs text-slate-400">{m.phone}</p>
                </div>
                <ChevronRight
                  size={16}
                  className="shrink-0 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-400"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function Dashboard() {
  const { session } = useAuth();
  const { user, gym, role } = session;
  const [refreshKey, setRefreshKey] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [alertsCount, setAlertsCount] = useState(0);

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const firstName = (user.full_name || "").split(" ")[0];

  const handleRefresh = useCallback(() => {
    setSpinning(true);
    setRefreshKey((k) => k + 1);
    setTimeout(() => setSpinning(false), 600);
  }, []);

  return (
    <div className="space-y-5">
      {/* WELCOME COMMAND HEADER */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
              {greeting}, {firstName}
            </h1>
            {gym?.name && (
              <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                {gym.name}
              </span>
            )}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="capitalize font-medium text-slate-300">{role}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Calendar size={12} className="text-slate-500" />
              {today}
            </span>
          </p>
        </div>

        {gym && role !== "trainer" && (
          <div className="flex items-center gap-2">
            {alertsCount > 0 && (
              <Link
                to="/checkin"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20"
              >
                <Bell size={13} />
                <span>{alertsCount} today&apos;s updates</span>
              </Link>
            )}
            <button
              type="button"
              onClick={handleRefresh}
              title="Refresh dashboard metrics"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/85 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
            >
              <RefreshCw size={13} className={spinning ? "animate-spin text-emerald-400" : ""} />
              <span>Refresh</span>
            </button>
          </div>
        )}
      </header>

      {!gym ? (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
          Your account is not linked to an active gym.
        </p>
      ) : role === "trainer" ? (
        <TrainerHome />
      ) : (
        <DeskOverview
          gymName={gym.name}
          refreshKey={refreshKey}
          onAlertsCount={setAlertsCount}
        />
      )}
    </div>
  );
}