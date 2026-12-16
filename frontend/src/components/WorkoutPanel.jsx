import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";
import SelectField from "./SelectField";
import { formatDate } from "../format";
import { whatsappLink } from "../whatsapp";
import { planText } from "../workoutText";

const list = (data) => (Array.isArray(data) ? data : data.results);

export default function WorkoutPanel({ member }) {
  const { session, can } = useAuth();
  const gymName = session.gym ? session.gym.name : "our gym";
  const canWrite = can("build_workouts");
  const [current, setCurrent] = useState(undefined);
  const [templates, setTemplates] = useState([]);
  const [planId, setPlanId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api(`/member-workout-plans/?member=${member.id}&is_active=true`),
      canWrite ? api("/workout-plans/?is_active=true") : [],
    ])
      .then(([assigned, tpl]) => {
        if (cancelled) return;
        setCurrent(list(assigned)[0] || null);
        setTemplates(list(tpl));
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, [member.id, canWrite, reload]);

  async function assign(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/member-workout-plans/", {
        method: "POST",
        body: { member: member.id, plan: Number(planId) },
      });
      setPlanId("");
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  }

  async function end() {
    if (!window.confirm("End this workout plan?")) return;
    setError("");
    try {
      await api(`/member-workout-plans/${current.id}/end/`, { method: "POST" });
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    }
  }

  const days = {};
  (current?.items || []).forEach((it) => {
    (days[it.day] = days[it.day] || []).push(it);
  });
  const shareHref = current ? whatsappLink(member.phone, planText(current, gymName)) : null;

  return (
    <section className="space-y-3 rounded-2xl bg-slate-800/50 p-4">
      <h2 className="font-semibold">Workout plan</h2>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {current === undefined ? (
        <p className="text-slate-400">Loading...</p>
      ) : current ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              <span className="font-semibold">{current.name}</span>
              <span className="text-sm text-slate-400"> {"\u00b7"} since {formatDate(current.start_date)}</span>
            </p>
            <div className="flex items-center gap-3">
              {shareHref && (
                <a
                  href={shareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-sm text-emerald-400 hover:underline"
                >
                  <MessageCircle size={15} /> Share on WhatsApp
                </a>
              )}
              {canWrite && (
                <button onClick={end} className="text-sm text-slate-400 hover:text-red-400">
                  End plan
                </button>
              )}
            </div>
          </div>
          {current.notes && <p className="text-sm text-slate-400">{current.notes}</p>}
          {Object.keys(days).map((day) => (
            <div key={day}>
              <p className="text-sm font-semibold text-emerald-400">
                Day {day}
                {days[day][0].day_title ? ` \u00b7 ${days[day][0].day_title}` : ""}
              </p>
              <ul className="text-sm text-slate-300">
                {days[day].map((it, i) => (
                  <li key={i}>
                    {it.exercise} {"\u00b7"} {it.sets} {"\u00d7"} {it.reps}
                    {it.rest_seconds ? ` \u00b7 rest ${it.rest_seconds}s` : ""}
                    {it.notes ? ` \u00b7 ${it.notes}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : !canWrite || !member.is_active ? (
        <p className="text-slate-400">No workout plan assigned.</p>
      ) : templates.length === 0 ? (
        <p className="text-slate-400">No workout plans yet. Create one on the Workouts page.</p>
      ) : (
        <form onSubmit={assign} className="space-y-3">
          <SelectField label="Assign a plan" required value={planId} onChange={(e) => setPlanId(e.target.value)}>
            <option value="">Choose a plan</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </SelectField>
          <button type="submit" disabled={busy}
            className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50">
            {busy ? "Saving..." : "Assign"}
          </button>
        </form>
      )}
      {current && canWrite && templates.length > 0 && (
        <p className="text-xs text-slate-500">To change the plan, end this one and assign a new one.</p>
      )}
    </section>
  );
}