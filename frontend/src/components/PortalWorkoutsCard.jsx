import { useEffect, useState, useCallback } from "react";
import { api } from "../api";
import { formatDate } from "../format";
import {
  Dumbbell,
  Calendar,
  User,
  ChevronDown,
  ChevronUp,
  Target,
  Loader2,
} from "lucide-react";

export default function PortalWorkoutsCard() {
  const [workouts, setWorkouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedWorkout, setExpandedWorkout] = useState(null);

  const fetchWorkouts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api("/members/portal/workouts/");
      const list = data?.workouts || [];
      setWorkouts(list);
    } catch (err) {
      console.error("Failed to load workouts:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWorkouts();
  }, [fetchWorkouts]);

  const groupItemsByDay = (items) => {
    const days = {};
    for (const item of items) {
      const day = item.day || 1;
      if (!days[day]) days[day] = { title: item.day_title || `Day ${day}`, exercises: [] };
      days[day].exercises.push(item);
    }
    return Object.entries(days)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([day, data]) => ({ day: Number(day), ...data }));
  };

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex items-center gap-2.5 mb-6">
          <Dumbbell className="h-5 w-5 text-emerald-400" />
          <h2 className="text-xl font-bold text-white">Assigned Workouts</h2>
        </div>
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="animate-pulse rounded-xl border border-slate-800 bg-slate-900/50 p-5" />
          ))}
        </div>
      </section>
    );
  }

  if (workouts.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30 mb-4">
          <Dumbbell size={24} />
        </div>
        <h3 className="text-lg font-semibold text-white">No workout plans assigned yet</h3>
        <p className="mt-1.5 max-w-md mx-auto text-sm text-slate-400">
          When your trainer assigns a plan, it will appear here with daily exercises, sets, reps, and notes.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
      <div className="flex items-center gap-2.5 mb-6">
        <Dumbbell className="h-5 w-5 text-emerald-400" />
        <h2 className="text-xl font-bold text-white">Assigned Workouts</h2>
        <span className="ml-auto px-2 py-0.5 rounded-full bg-emerald-500/10 text-[11px] font-medium text-emerald-400 ring-1 ring-emerald-500/20">
          {workouts.length} plan{workouts.length !== 1 ? "s" : ""}
        </span>
      </div>

      <div className="space-y-4">
        {workouts.map((workout) => {
          const isExpanded = expandedWorkout === workout.id;
          const days = groupItemsByDay(workout.items || []);

          return (
            <article
              key={workout.id}
              className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 transition hover:border-emerald-500/40"
            >
              {/* Header */}
              <button
                type="button"
                onClick={() => setExpandedWorkout(isExpanded ? null : workout.id)}
                className="w-full flex items-center justify-between gap-4 p-5 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                    <Target size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-white truncate">{workout.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-400 truncate">
                      {workout.gym_name} • {workout.organization_name || "Organization"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                    <Calendar size={12} />
                    <span>Assigned {formatDate(workout.assigned_at)}</span>
                  </span>
                  {workout.trainer_name && (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                      <User size={12} />
                      <span>{workout.trainer_name}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    Active
                  </span>
                  {isExpanded ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
                </div>
              </button>

              {/* Expanded Content */}
              {isExpanded && (
                <div className="border-t border-slate-800/60 bg-slate-950/40 p-5 animate-in slide-in-from-top-2 duration-200">
                  {workout.goal && (
                    <div className="mb-4 p-3 rounded-lg bg-slate-800/50">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Goal</p>
                      <p className="mt-1 text-sm text-white">{workout.goal}</p>
                    </div>
                  )}
                  {workout.notes && (
                    <div className="mb-4 p-3 rounded-lg bg-slate-800/50">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Trainer Notes</p>
                      <p className="mt-1 text-sm text-slate-300 whitespace-pre-wrap">{workout.notes}</p>
                    </div>
                  )}

                  {days.length > 0 ? (
                    <div className="space-y-4">
                      {days.map(({ day, title, exercises }) => (
                        <div key={day} className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                          <h4 className="font-medium text-white flex items-center gap-2">
                            <span className="text-xs font-bold text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/15">
                              Day {day}
                            </span>
                            {title && <span className="text-slate-300">{title}</span>}
                          </h4>
                          <div className="mt-3 space-y-3">
                            {exercises.map((ex, idx) => (
                              <div
                                key={`${day}-${ex.order || idx}`}
                                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg bg-slate-800/50"
                              >
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium text-white truncate">{ex.exercise}</p>
                                  {ex.muscle && (
                                    <p className="mt-0.5 text-xs text-slate-400">{ex.muscle}</p>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-4 text-sm text-slate-300">
                                  {ex.sets && (
                                    <span className="inline-flex items-center gap-1">
                                      <span className="font-semibold text-white">{ex.sets}</span>
                                      <span>sets</span>
                                    </span>
                                  )}
                                  {ex.reps && (
                                    <span className="inline-flex items-center gap-1">
                                      <span className="font-semibold text-white">{ex.reps}</span>
                                      <span>reps</span>
                                    </span>
                                  )}
                                  {ex.rest_seconds && (
                                    <span className="inline-flex items-center gap-1">
                                      <span className="font-semibold text-white">{ex.rest_seconds}s</span>
                                      <span>rest</span>
                                    </span>
                                  )}
                                  {ex.superset && (
                                    <span className="inline-flex items-center gap-1 text-amber-400">
                                      <span className="font-semibold">Superset {ex.superset}</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                          {exercises.some((ex) => ex.notes) && (
                            <div className="mt-3 p-3 rounded bg-slate-800/50">
                              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Exercise Notes</p>
                              <ul className="mt-1 space-y-1">
                                {exercises
                                  .filter((ex) => ex.notes)
                                  .map((ex, idx) => (
                                    <li key={`${day}-note-${idx}`} className="text-xs text-slate-300">
                                      <strong className="text-white">{ex.exercise}:</strong>{" "}
                                      {ex.notes}
                                    </li>
                                  ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400 text-center py-4">
                      No exercises in this plan.
                    </p>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}