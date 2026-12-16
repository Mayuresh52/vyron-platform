import { useEffect, useState } from "react";
import { api } from "../api";
import { formatDate } from "../format";

function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function weekday(iso) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    timeZone: "UTC",
  });
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-700 px-4 py-2">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="text-lg font-semibold text-slate-100">{value}</p>
    </div>
  );
}

export default function MemberActivity({ memberId }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api(`/members/${memberId}/attendance-summary/`)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [memberId]);

  if (failed) return null;
  if (!data) return <div className="skeleton h-40" />;

  const checked = new Set(data.dates);
  const weeks = Array.from({ length: data.weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDays(data.start, w * 7 + d)),
  );

  return (
    <section className="space-y-4 rounded-2xl bg-slate-800/50 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-100">Check-in activity</h2>
        <p className="text-xs text-slate-500">Last {data.weeks} weeks {"\u00b7"} hover a square for the date</p>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="flex w-max gap-1">
          {weeks.map((week) => (
            <div key={week[0]} className="flex flex-col gap-1">
              {week.map((iso) => {
                if (iso > data.today) {
                  return <span key={iso} className="h-3.5 w-3.5" />;
                }
                const done = checked.has(iso);
                return (
                  <span
                    key={iso}
                    title={`${weekday(iso)}, ${formatDate(iso)} \u00b7 ${done ? "Checked in" : "No check-in"}`}
                    className={`h-3.5 w-3.5 rounded-[3px] ${
                      done ? "bg-emerald-500" : "bg-slate-700/60"
                    } ${iso === data.today ? "ring-1 ring-emerald-300" : ""}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Stat label="Max streak" value={`${data.max_streak} day${data.max_streak === 1 ? "" : "s"}`} />
        <Stat label="Active days" value={data.active_days} />
      </div>
    </section>
  );
}