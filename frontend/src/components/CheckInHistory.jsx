import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, errorText } from "../api";
import { formatDate } from "../format";

// from / to = how many days ago the range starts and ends (0 = today).
const RANGES = [
  { key: "yesterday", label: "Yesterday", from: 1, to: 1 },
  { key: "3", label: "Last 3 days", from: 2, to: 0 },
  { key: "7", label: "Last 7 days", from: 6, to: 0 },
];
const MAX_PAGES = 10; // 10 pages of 100 check-ins is far more than a week needs

const todayKey = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD

// Add n days to a YYYY-MM-DD string without involving the browser's time zone.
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

function dayLabel(iso, today) {
  if (iso === today) return "Today";
  if (iso === addDays(today, -1)) return "Yesterday";
  return weekday(iso);
}

function initials(name) {
  return (name || "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
}

function clock(iso) {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
}

export default function CheckInHistory() {
  const [range, setRange] = useState("yesterday");
  const [rows, setRows] = useState(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");

  const chosen = RANGES.find((r) => r.key === range);
  const today = todayKey();
  const from = addDays(today, -chosen.from);
  const to = addDays(today, -chosen.to);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError("");
    (async () => {
      try {
        const all = [];
        let hasMore = false;
        for (let page = 1; page <= MAX_PAGES; page += 1) {
          const params = new URLSearchParams({ date_from: from, date_to: to, page, page_size: 100 });
          const result = await api(`/attendance/?${params}`);
          all.push(...result.results);
          hasMore = Boolean(result.next);
          if (!hasMore) break;
        }
        if (!cancelled) {
          setRows(all);
          setMore(hasMore);
        }
      } catch (err) {
        if (!cancelled) setError(errorText(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  // Newest day first. Every day in the range gets a heading, even a day with nobody.
  const days = [];
  for (let d = to; d >= from; d = addDays(d, -1)) days.push(d);
  const byDay = {};
  (rows || []).forEach((r) => {
    if (!byDay[r.date]) byDay[r.date] = [];
    byDay[r.date].push(r);
  });
  Object.values(byDay).forEach((list) =>
    list.sort((a, b) => new Date(a.checked_in_at) - new Date(b.checked_in_at)),
  );

  return (
    <section className="space-y-4">
      <h2 className="text-sm font-semibold uppercase text-slate-400">Check-in history</h2>

      <div className="flex flex-wrap gap-2 text-sm">
        {RANGES.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setRange(r.key)}
            className={`rounded-full border px-3 py-1.5 ${
              range === r.key
                ? "border-emerald-500 bg-emerald-500/15 text-emerald-400"
                : "border-slate-700 text-slate-300 hover:bg-slate-800"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {rows === null && !error ? (
        <p className="text-slate-400">Loading...</p>
      ) : (
        rows !== null &&
        days.map((day) => {
          const list = byDay[day] || [];
          return (
            <div key={day} className="rounded-2xl bg-slate-800/50 p-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-semibold text-slate-100">
                  {dayLabel(day, today)}
                  <span className="ml-2 text-sm font-normal text-slate-400">{formatDate(day)}</span>
                </p>
                <span className="text-sm text-slate-400">
                  {list.length} check-in{list.length === 1 ? "" : "s"}
                </span>
              </div>
              {list.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No check-ins on this day.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-800">
                  {list.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-700 text-xs font-semibold text-slate-200">
                          {initials(item.member_name)}
                        </span>
                        <Link
                          to={`/members/${item.member}`}
                          className="truncate font-medium hover:text-emerald-400 hover:underline"
                        >
                          {item.member_name}
                        </Link>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.was_override && (
                          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs text-amber-400">
                            Override
                          </span>
                        )}
                        <span className="text-sm text-slate-400">{clock(item.checked_in_at)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })
      )}
      {more && (
        <p className="text-sm text-slate-500">This range is very busy, so only the first {MAX_PAGES * 100} check-ins are shown.</p>
      )}
    </section>
  );
}