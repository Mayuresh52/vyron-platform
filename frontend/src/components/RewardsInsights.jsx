import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Flame,
  Gift,
  MessageCircle,
  Search,
  TicketCheck,
  Users,
  X,
  Zap,
} from "lucide-react";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";
import { formatDate } from "../format";
import { whatsappLink } from "../whatsapp";
import RankBadge from "./RankBadge";

const TITLES = {
  issued: "Total CP Issued — Member Breakdown",
  redeemed: "Coupons Redeemed — Renewal History",
  near: "Members Near Reward Threshold",
};

const SUBTITLES = {
  issued: "All members who have earned Check-in Points (ranked by lifetime earned CP)",
  redeemed: "Non-cancelled renewals where a member applied a CP discount coupon",
  near: "Active members within 80%+ of your lowest active coupon tier",
};

const EMPTY = {
  issued: "No Check-in Points have been earned yet.",
  redeemed: "No renewals have redeemed a coupon yet.",
  near: "No members are currently close to unlocking a coupon.",
};

const HEADS = {
  issued: ["Member", "Lifetime Earned", "Available Balance"],
  redeemed: ["Member", "Renewed Plan", "CP Spent", "Start Date"],
  near: ["Member", "Current Balance", "Needed to Unlock", "Nudge"],
};

function MemberCell({ row, withRank }) {
  return (
    <div className="flex items-center gap-3">
      {withRank ? (
        row.rank ? (
          <RankBadge rank={row.rank.key} size={28} name={row.rank.name} />
        ) : (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs">
            🌱
          </span>
        )
      ) : null}
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Link
            to={`/members/${row.member}`}
            className="truncate font-semibold text-slate-100 transition hover:text-emerald-400"
          >
            {row.full_name}
          </Link>
          {row.is_active === false && (
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-400">
              Deactivated
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-400">{row.phone}</p>
      </div>
    </div>
  );
}

function ListModal({ group, onClose }) {
  const { session } = useAuth();
  const gymName = session?.gym?.name || "our gym";
  const [data, setData] = useState(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    api(`/loyalty/lists/?group=${group}`)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, [group]);

  const filteredRows = useMemo(() => {
    if (!data?.results) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.results;
    return data.results.filter(
      (r) =>
        (r.full_name || "").toLowerCase().includes(q) ||
        (r.phone || "").includes(q) ||
        (r.plan_name || "").toLowerCase().includes(q)
    );
  }, [data, search]);

  const cell = "px-3.5 py-3";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={TITLES[group]}
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-white/[0.07] pb-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-100 sm:text-lg">{TITLES[group]}</h2>
            <p className="mt-0.5 text-xs text-slate-400">{SUBTITLES[group]}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {data && data.results.length > 0 && (
          <div className="relative mb-3.5">
            <Search
              size={14}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter members by name or phone..."
              className="w-full rounded-xl border border-white/10 bg-slate-950/80 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500/50 focus:outline-none"
            />
          </div>
        )}

        {error && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </p>
        )}
        {!error && data === null && <div className="skeleton h-44 rounded-xl" />}
        {data && filteredRows.length === 0 && (
          <p className="rounded-xl border border-white/[0.06] bg-slate-950/50 py-8 text-center text-xs text-slate-400">
            {search.trim() ? `No members match "${search.trim()}".` : EMPTY[group]}
          </p>
        )}

        {filteredRows.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-white/[0.07] bg-slate-950/60">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400">
                  {HEADS[group].map((h, i) => (
                    <th key={h} className={`${cell} font-semibold ${i > 0 ? "text-right" : ""}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filteredRows.map((row, i) => {
                  const waHref =
                    group === "near"
                      ? whatsappLink(
                          row.phone,
                          `Hi ${row.full_name}, you have ${row.cp_balance} CP at ${gymName}—just ${row.cp_needed} more CP to unlock "${row.coupon_name}" on your next renewal!`
                        )
                      : null;

                  return (
                    <tr
                      key={`${row.member}-${i}`}
                      className="transition-colors hover:bg-white/[0.02]"
                    >
                      <td className={cell}>
                        <MemberCell row={row} withRank={group === "issued"} />
                      </td>

                      {group === "issued" && (
                        <>
                          <td className={`${cell} text-right font-bold tabular-nums text-emerald-400`}>
                            {row.earned.toLocaleString("en-IN")} CP
                          </td>
                          <td className={`${cell} text-right font-medium tabular-nums text-slate-200`}>
                            {row.cp_balance.toLocaleString("en-IN")} CP
                          </td>
                        </>
                      )}

                      {group === "redeemed" && (
                        <>
                          <td className={`${cell} text-right font-medium text-slate-200`}>
                            {row.plan_name}
                          </td>
                          <td className={`${cell} text-right font-bold tabular-nums text-emerald-400`}>
                            -{row.cp_spent.toLocaleString("en-IN")} CP
                          </td>
                          <td className={`${cell} text-right text-slate-400`}>
                            {formatDate(row.start_date)}
                          </td>
                        </>
                      )}

                      {group === "near" && (
                        <>
                          <td className={`${cell} text-right font-medium tabular-nums text-slate-200`}>
                            {row.cp_balance.toLocaleString("en-IN")} CP
                          </td>
                          <td className={`${cell} text-right font-bold tabular-nums text-amber-300`}>
                            +{row.cp_needed} CP
                          </td>
                          <td className={`${cell} text-right`}>
                            {waHref ? (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`Send WhatsApp encouragement to ${row.full_name}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
                              >
                                <MessageCircle size={12} /> Nudge
                              </a>
                            ) : (
                              "—"
                            )}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data && data.count > data.results.length && (
          <p className="mt-3 text-[11px] text-slate-500">
            Showing top {data.results.length} of {data.count} records.
          </p>
        )}
      </div>
    </div>
  );
}

function MetricCard({ icon: Icon, iconCls, valueCls, label, value, hint, active, onClick }) {
  const loading = value === "...";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className={`group rounded-2xl border p-4 text-left transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 disabled:cursor-wait ${
        active
          ? "border-emerald-500/50 bg-slate-900 ring-1 ring-emerald-500/25"
          : "border-white/[0.08] bg-slate-900/80 hover:border-emerald-500/35 hover:bg-slate-900"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <div className="flex items-center gap-1.5">
          <ArrowUpRight
            size={14}
            className="text-slate-500 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-emerald-400"
          />
          <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${iconCls}`}>
            <Icon size={15} />
          </span>
        </div>
      </div>

      <p className={`mt-2 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${valueCls}`}>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
      <p className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 group-hover:underline">
        View members
      </p>
    </button>
  );
}

export default function RewardsInsights({ stats }) {
  const [open, setOpen] = useState(null);
  const num = (v) => (stats ? v.toLocaleString("en-IN") : "...");

  return (
    <>
      <section aria-label="CP loyalty overview" className="grid gap-3 sm:grid-cols-3">
        <MetricCard
          icon={Zap}
          iconCls="bg-emerald-500/15 text-emerald-400"
          valueCls="text-emerald-400"
          label="Total CP Issued"
          value={num(stats ? stats.total_cp_issued : 0)}
          hint="Check-ins and plan bonuses, after reversals"
          active={open === "issued"}
          onClick={() => setOpen("issued")}
        />
        <MetricCard
          icon={TicketCheck}
          iconCls="bg-sky-500/15 text-sky-400"
          valueCls="text-white"
          label="Coupons Redeemed"
          value={num(stats ? stats.coupons_redeemed : 0)}
          hint="Renewals that used a discount coupon"
          active={open === "redeemed"}
          onClick={() => setOpen("redeemed")}
        />
        <MetricCard
          icon={Flame}
          iconCls="bg-amber-500/15 text-amber-400"
          valueCls="text-amber-300"
          label="Members Near Reward"
          value={num(stats ? stats.members_near_reward : 0)}
          hint={
            stats && stats.lowest_coupon_cp
              ? `Between ${stats.near_reward_from_cp} and ${stats.lowest_coupon_cp - 1} CP`
              : "Create an active coupon rule to track"
          }
          active={open === "near"}
          onClick={() => setOpen("near")}
        />
      </section>
      {open && <ListModal group={open} onClose={() => setOpen(null)} />}
    </>
  );
}