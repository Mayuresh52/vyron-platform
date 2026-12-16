import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Award, Search, Sparkles, Trophy } from "lucide-react";
import { api, errorText } from "../api";
import RankBadge from "./RankBadge";

const PLACE = [
  {
    medal: "🥇",
    style: "border-amber-400/35 bg-amber-400/[0.07]",
    number: "bg-amber-400 text-slate-950",
  },
  {
    medal: "🥈",
    style: "border-slate-300/30 bg-slate-300/[0.06]",
    number: "bg-slate-300 text-slate-950",
  },
  {
    medal: "🥉",
    style: "border-amber-600/35 bg-amber-600/[0.07]",
    number: "bg-amber-600 text-white",
  },
];

const formatCP = (value) => Number(value || 0).toLocaleString("en-IN");

function getProgress(earned, ladder) {
  const nextRank = ladder.find((rank) => earned < rank.cp_required);

  if (!nextRank) {
    return {
      nextRank: null,
      remaining: 0,
      percentage: 100,
    };
  }

  const previousRank = [...ladder].reverse().find((rank) => earned >= rank.cp_required);
  const startingCP = previousRank?.cp_required || 0;
  const range = nextRank.cp_required - startingCP;
  const progress = earned - startingCP;

  return {
    nextRank,
    remaining: nextRank.cp_required - earned,
    percentage: Math.min(100, Math.max(0, (progress / range) * 100)),
  };
}

export default function RewardsLeaderboard() {
  const [data, setData] = useState(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    api("/loyalty/lists/?group=leaderboard")
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const rankedList = useMemo(() => {
    if (!data?.results) return [];
    // Attach true leaderboard position before filtering
    const withPos = data.results.map((row, idx) => ({ ...row, position: idx + 1 }));
    const q = query.trim().toLowerCase();
    if (!q) return withPos;
    return withPos.filter(
      (r) =>
        (r.full_name || "").toLowerCase().includes(q) ||
        (r.rank?.name || "").toLowerCase().includes(q)
    );
  }, [data, query]);

  return (
    <section className="space-y-6 rounded-2xl border border-white/[0.08] bg-slate-900/80 p-4 sm:p-6">
      {/* SECTION HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Trophy size={18} className="text-amber-400" />
            <h2 className="text-base font-bold text-slate-100 sm:text-lg">
              Member Rankings & Achievements
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Ranks are based on lifetime CP earned—spending CP on renewal coupons never lowers a member&apos;s rank.
          </p>
        </div>

        {data && (
          <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            {data.results.length} ranked {data.results.length === 1 ? "member" : "members"}
          </span>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      {!error && data === null && <div className="skeleton h-48 rounded-xl" />}

      {data && (
        <>
          {/* RANK PROGRESSION */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Rank Progression Milestones
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Seven lifetime tiers members unlock automatically
                </p>
              </div>
            </div>

            <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-7">
              {data.ladder.map((rank, index) => (
                <li
                  key={rank.key}
                  className="group flex flex-col items-center justify-center gap-2 rounded-xl border border-white/[0.07] bg-slate-950/65 p-3 text-center transition duration-150 hover:-translate-y-0.5 hover:border-emerald-500/35 hover:bg-slate-950"
                >
                  <div className="transition duration-150 group-hover:scale-105">
                    <RankBadge rank={rank.key} size={50} name={rank.name} />
                  </div>

                  <div>
                    <p className="text-xs font-bold text-slate-100">{rank.name}</p>
                    <p className="mt-0.5 text-[11px] tabular-nums text-slate-400">
                      {formatCP(rank.cp_required)} CP
                    </p>
                  </div>

                  <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                    LEVEL {index + 1}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* LEADERBOARD */}
          <div className="space-y-3 border-t border-white/[0.06] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Top Members Leaderboard
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Ranked by total lifetime CP earned
                </p>
              </div>

              {data.results.length > 0 && (
                <div className="relative">
                  <Search
                    size={13}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter by member or rank..."
                    className="w-48 rounded-xl border border-white/10 bg-slate-950/75 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500/50 focus:outline-none sm:w-56"
                  />
                </div>
              )}
            </div>

            {data.results.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 bg-slate-950/45 px-4 py-10 text-center">
                <Award size={28} className="mx-auto mb-2.5 text-emerald-400/80" />
                <p className="text-sm font-semibold text-slate-200">
                  Your leaderboard is ready!
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Members will appear here automatically as they earn CP through check-ins and full-payment bonuses.
                </p>
              </div>
            ) : rankedList.length === 0 ? (
              <p className="rounded-xl border border-white/[0.06] bg-slate-950/50 py-6 text-center text-xs text-slate-400">
                No ranked members match &quot;{query.trim()}&quot;.
              </p>
            ) : (
              <ol className="space-y-2.5">
                {rankedList.map((row) => {
                  const place = PLACE[row.position - 1];
                  const progress = getProgress(row.earned, data.ladder);

                  return (
                    <li
                      key={row.member}
                      className={`rounded-xl border p-3.5 transition duration-150 hover:border-emerald-500/35 ${
                        place ? place.style : "border-white/[0.07] bg-slate-950/55"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                            place ? place.number : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {row.position}
                        </span>

                        {row.rank ? (
                          <RankBadge rank={row.rank.key} size={36} name={row.rank.name} />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-base">
                            🌱
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/members/${row.member}`}
                            className="block truncate text-sm font-bold text-slate-100 transition hover:text-emerald-400"
                          >
                            {row.full_name}
                          </Link>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {row.rank ? row.rank.name : "Starter · Unranked"} · Available:{" "}
                            <span className="text-slate-300">{formatCP(row.cp_balance)} CP</span>
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          {place && <span className="mr-1.5 text-sm">{place.medal}</span>}
                          <span className="text-base font-bold tabular-nums text-emerald-400">
                            {formatCP(row.earned)} CP
                          </span>
                          <p className="text-[10px] text-slate-500">Lifetime earned</p>
                        </div>
                      </div>

                      <div className="ml-11 mt-2.5">
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                          {progress.nextRank ? (
                            <>
                              <span className="text-slate-400">
                                Next milestone:{" "}
                                <strong className="font-semibold text-slate-200">
                                  {progress.nextRank.name}
                                </strong>
                              </span>
                              <span className="font-semibold tabular-nums text-emerald-400">
                                {formatCP(progress.remaining)} CP to go
                              </span>
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                              <Sparkles size={12} /> Highest rank unlocked
                            </span>
                          )}
                        </div>

                        <div
                          className="h-1.5 overflow-hidden rounded-full bg-slate-800"
                          role="progressbar"
                          aria-valuenow={Math.round(progress.percentage)}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`Progress to next rank for ${row.full_name}`}
                        >
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                            style={{ width: `${progress.percentage}%` }}
                          />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </>
      )}
    </section>
  );
}