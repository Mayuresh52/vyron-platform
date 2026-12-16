import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  Phone,
  Search,
  Tag,
  TrendingUp,
  Users,
} from "lucide-react";
import { api, errorText } from "../api";
import { formatDate, formatMoney } from "../format";

const STATUS = {
  active: ["Active", "bg-emerald-500/15 text-emerald-300 border border-emerald-500/25"],
  upcoming: ["Upcoming", "bg-sky-500/15 text-sky-300 border border-sky-500/25"],
  expired: ["Expired", "bg-rose-500/15 text-rose-300 border border-rose-500/25"],
  cancelled: ["Cancelled", "bg-slate-800 text-slate-400"],
};

const rupees = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;

function initials(name) {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function InfoTile({ icon: Icon, label, value, sub }) {
  return (
    <div className="flex items-center gap-3.5 rounded-xl border border-white/[0.06] bg-slate-950/60 p-3.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
        <Icon size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </p>
        <p className="mt-0.5 text-lg font-bold text-slate-100">{value}</p>
        {sub && <p className="truncate text-[11px] text-slate-500">{sub}</p>}
      </div>
    </div>
  );
}

function MemberTable({ title, rows, count, empty, endLabel }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
          {title} <span className="text-slate-500">({count})</span>
        </h2>
      </div>

      {rows.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-slate-900/70 p-5 text-xs text-slate-400">
          <Users size={16} className="shrink-0 text-slate-500" />
          <span>{empty}</span>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-slate-900/80">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Member</th>
                <th className="px-4 py-3 font-semibold">Phone</th>
                <th className="px-4 py-3 font-semibold">Start Date</th>
                <th className="px-4 py-3 font-semibold">{endLabel}</th>
                <th className="px-4 py-3 font-semibold">Snapshot Price</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Purchases</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {rows.map((r) => {
                const [label, tone] = STATUS[r.status] || STATUS.cancelled;
                return (
                  <tr
                    key={r.member}
                    className="transition-colors duration-150 hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-3">
                      <Link
                        to={`/members/${r.member}`}
                        className="flex items-center gap-3 font-semibold text-slate-100 hover:text-emerald-400"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-bold text-slate-200 ring-1 ring-white/10">
                          {initials(r.full_name)}
                        </span>
                        <span>
                          <span className="block">{r.full_name}</span>
                          {!r.member_is_active && (
                            <span className="text-[11px] font-normal text-amber-400">
                              Member deactivated
                            </span>
                          )}
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <a
                        href={`tel:${r.phone}`}
                        className="inline-flex items-center gap-1.5 text-slate-300 hover:text-emerald-400"
                      >
                        <Phone size={12} /> {r.phone}
                      </a>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{formatDate(r.start_date)}</td>
                    <td className="px-4 py-3 text-slate-300">
                      {formatDate(r.end_date)}
                      {r.status === "active" && (
                        <span className="ml-2 rounded bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-slate-400">
                          {r.days_left === 0 ? "Ends today" : `${r.days_left}d left`}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium tabular-nums text-slate-200">
                      {r.price_paid !== undefined ? formatMoney(r.price_paid) : "–"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tone}`}>
                        {label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-400">
                      {r.purchases} {r.purchases === 1 ? "time" : "times"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {count > rows.length && (
        <p className="text-xs text-slate-500">Showing the first {rows.length} members.</p>
      )}
    </section>
  );
}

export default function PlanDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    setData(null);
    api(`/reports/plans/${id}/`)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 404) setNotFound(true);
        else setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const filteredCurrent = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (!q) return data.current;
    return data.current.filter(
      (r) => r.full_name.toLowerCase().includes(q) || (r.phone || "").includes(q)
    );
  }, [data, query]);

  const filteredPrevious = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (!q) return data.previous;
    return data.previous.filter(
      (r) => r.full_name.toLowerCase().includes(q) || (r.phone || "").includes(q)
    );
  }, [data, query]);

  if (notFound) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-300">Plan not found.</p>
        <Link to="/plans" className="text-xs font-semibold text-emerald-400 hover:underline">
          ← Back to Membership Plans
        </Link>
      </div>
    );
  }
  if (error) return <p className="text-sm text-rose-400">{error}</p>;
  if (!data) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-32 rounded-2xl" />
        <div className="skeleton h-64 rounded-2xl" />
      </div>
    );
  }

  const { plan, counts } = data;
  const monthlyRate = Number(plan.price) / (Number(plan.duration_days) / 30);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/plans"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-slate-100"
        >
          <ArrowLeft size={14} /> Back to Membership Plans
        </Link>

        <div className="relative">
          <Search
            size={13}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter subscribers..."
            className="w-48 rounded-xl border border-white/10 bg-slate-900/85 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500/50 focus:outline-none sm:w-60"
          />
        </div>
      </div>

      <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-100 sm:text-2xl">{plan.name}</h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Plan configuration and subscriber history
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              plan.is_active
                ? "border border-emerald-500/25 bg-emerald-500/15 text-emerald-300"
                : "bg-slate-800 text-slate-400"
            }`}
          >
            {plan.is_active ? "On sale" : "Deactivated"}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <InfoTile
            icon={Tag}
            label="Current Price"
            value={formatMoney(plan.price)}
            sub={`${rupees(monthlyRate)} / 30 days`}
          />
          <InfoTile
            icon={CalendarDays}
            label="Duration"
            value={`${plan.duration_days} days`}
          />
          <InfoTile
            icon={Users}
            label="Active & Upcoming"
            value={counts.current}
            sub="Current subscribers"
          />
          <InfoTile
            icon={TrendingUp}
            label="Total Purchases"
            value={counts.total_purchases}
            sub="All-time non-cancelled"
          />
        </div>
      </section>

      <MemberTable
        title="Current Subscribers"
        rows={filteredCurrent}
        count={counts.current}
        empty="No active or upcoming subscribers on this plan."
        endLabel="Ends On"
      />
      <MemberTable
        title="Past Subscribers"
        rows={filteredPrevious}
        count={counts.previous}
        empty="No completed or expired subscriptions for this plan yet."
        endLabel="Ended On"
      />
    </div>
  );
}