import { useEffect, useMemo, useState } from "react";
import { Calendar, Clock, Target, User, LogIn, Loader2 } from "lucide-react";
import { api } from "../api";

function formatDateDisplay(dateStr) {
  const date = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatTime(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

const SLOT_TYPE_LABELS = {
  CLASS: "Group Class",
  BATCH: "Training Batch",
  TURF: "Turf / Court",
  PT: "Personal Training",
};

export default function FacilityScheduleSection({ slug }) {
  const [schedule, setSchedule] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [bookedSlots, setBookedSlots] = useState({}); // slotId -> status ("booked" | "waitlisted")

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setError(null);

    api(`/api/discover/${slug}/schedule/`)
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : data?.results || [];
        setSchedule(list);
      })
      .catch(() => {
        if (!active) return;
        setError("Unable to load schedule right now.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const grouped = useMemo(() => {
    return schedule.reduce((acc, slot) => {
      const dateKey = slot.start_time ? slot.start_time.slice(0, 10) : "Upcoming";
      if (!acc[dateKey]) acc[dateKey] = [];
      acc[dateKey].push(slot);
      return acc;
    }, {});
  }, [schedule]);

  const handleBook = async (slotId, spotsLeft) => {
    try {
      const data = await api(`/api/scheduling/slots/${slotId}/book/`, {
        method: "POST",
        body: {},
      });
      setBookedSlots((prev) => ({ ...prev, [slotId]: data.status || "booked" }));
      // Refetch schedule to update spots_left
      api(`/api/discover/${slug}/schedule/`).then((data) => {
        const list = Array.isArray(data) ? data : data?.results || [];
        setSchedule(list);
      });
    } catch (err) {
      if (err.status === 401) {
        throw err; // re-throw so caller can show LogIn prompt
      }
      setError(err.data?.detail || err.data?.message || "Failed to book spot.");
    }
  };

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="h-6 w-56 animate-pulse rounded bg-slate-800 mb-4" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-xl bg-slate-800/60" />
          ))}
        </div>
      </section>
    );
  }

  if (error) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
      <div className="flex items-center gap-2.5 mb-6">
        <Calendar className="h-5 w-5 text-emerald-400" />
        <h2 className="text-xl font-bold text-white">Upcoming Batches &amp; Classes</h2>
      </div>

      {Object.keys(grouped).length === 0 ? (
        <p className="text-sm text-slate-400">
          No upcoming batches, classes, or turf slots published yet.
        </p>
      ) : (
        Object.entries(grouped).map(([date, items]) => {
          const displayDate = formatDateDisplay(date);
          return (
            <div key={date} className="border-t border-slate-800/60 pb-6 pt-6 first:border-t-0 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-white">{displayDate}</h3>
                <span className="text-xs font-medium text-slate-400">
                  {items.length} slot{items.length > 1 ? "s" : ""}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => {
                  const totalSpots = item.capacity ?? 0;
                  const spotsLeft =
                    item.spots_left != null
                      ? item.spots_left
                      : Math.max(0, totalSpots - (item.booked_count ?? 0));
                  const numericPrice = Number(item.price || 0);
                  const priceDisplay =
                    numericPrice === 0
                      ? "Included"
                      : `₹${numericPrice.toLocaleString("en-IN")}`;
                  const badgeLabel =
                    item.sport_name || SLOT_TYPE_LABELS[item.slot_type] || "Session";
                  const alreadyBooked = !!bookedSlots[item.id];
                  const actionDisabled = spotsLeft <= 0 && alreadyBooked;

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-4 hover:border-emerald-500/30 transition"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                            <Target className="h-3 w-3" />
                            <span className="truncate max-w-[140px]">{badgeLabel}</span>
                          </span>
                          <span className="text-xs text-slate-400">
                            {spotsLeft} / {totalSpots} spots left
                          </span>
                        </div>

                        <h4 className="text-base font-semibold text-white mb-2">
                          {item.title}
                        </h4>

                        <div className="space-y-1 text-xs text-slate-400">
                          <div className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-slate-500" />
                            <span>
                              {formatTime(item.start_time)} – {formatTime(item.end_time)}
                            </span>
                          </div>
                          {item.coach_name && (
                            <div className="flex items-center gap-1.5">
                              <User className="h-3.5 w-3.5 text-slate-500" />
                              <span>{item.coach_name}</span>
                            </div>
                          )}
                        </div>

                        {/* Book / Waitlist Actions */}
                        <div className="mt-4">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBook(item.id, spotsLeft).catch(() => {
                                // 401 handling will be done by parent showing LogIn prompt
                              });
                            }}
                            disabled={actionDisabled}
                            className={`w-full py-2 rounded-lg font-medium text-sm transition ${
                              actionDisabled
                                ? "bg-slate-700 text-slate-500 cursor-not-allowed"
                                : alreadyBooked
                                  ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                                  : spotsLeft <= 0
                                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/50 hover:bg-amber-500/40"
                                    : "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                            }`}
                          >
                            {alreadyBooked ? (
                              <span className="flex items-center justify-center gap-2">
                                <span className="text-[10px]">Booked</span>
                              </span>
                            ) : spotsLeft <= 0 ? (
                              <span className="flex items-center justify-center gap-2">
                                <LogIn className="h-3.5 w-3.5" />
                                <span className="text-[10px]">Join Waitlist</span>
                              </span>
                            ) : (
                              <span className="flex items-center justify-center gap-2">
                                <LogIn className="h-3 w-3" />
                                <span className="text-[10px]">Book Spot</span>
                              </span>
                            )}
                          </button>
                          <p className="mt-2 text-[10px] text-slate-500">
                            {spotsLeft <= 0 && !alreadyBooked
                              ? "Sign in to join the waitlist."
                              : "Sign in to reserve your spot."}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-800/70 flex items-center justify-between">
                        <span className="text-sm font-semibold text-emerald-300">
                          {priceDisplay}
                        </span>
                        {spotsLeft > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300">
                            Available
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-rose-400">Sold Out</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}
