import { useEffect, useState } from "react";
import { api } from "../api";
import RankBadge from "./RankBadge";

export default function MemberRank({ memberId }) {
  const [info, setInfo] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api(`/members/${memberId}/rank/`)
      .then((d) => {
        if (!cancelled) setInfo(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [memberId]);

  if (!info) return null;

  const next = info.next_rank;
  const span = next ? next.cp_required - info.from_cp : 1;
  const pct = next ? Math.min(100, Math.max(0, ((info.earned - info.from_cp) / span) * 100)) : 100;

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-2xl bg-slate-800/50 p-4">
      {info.rank ? (
        <RankBadge rank={info.rank.key} size={64} name={info.rank.name} />
      ) : (
        <div className="flex h-16 w-14 items-center justify-center rounded-xl border border-dashed border-slate-600 text-xs text-slate-500">
          No rank
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="font-semibold text-slate-100">
          {info.rank ? `${info.rank.name} rank` : "No rank yet"}
        </p>
        <p className="text-sm text-slate-400">
          {info.earned.toLocaleString("en-IN")} CP earned in total {"\u00b7"}{" "}
          {info.cp_balance.toLocaleString("en-IN")} CP to spend
        </p>
        <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-slate-700">
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-xs text-slate-500">
          {next
            ? `${next.cp_needed.toLocaleString("en-IN")} more CP to reach ${next.name}`
            : "Top rank reached"}
        </p>
      </div>
    </section>
  );
}