import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Layers,
  Plus,
  Power,
  Scale,
  Search,
  Sparkles,
  Tag,
  Users,
  X,
  Zap,
} from "lucide-react";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";
import { formatMoney } from "../format";

const EMPTY = { name: "", duration_days: "", price: "", bonus_cp: "" };
const DURATION_CHIPS = [
  { days: 30, label: "30d \u00b7 1M" },
  { days: 90, label: "90d \u00b7 3M" },
  { days: 180, label: "180d \u00b7 6M" },
  { days: 365, label: "365d \u00b7 1Y" },
];

const rupees = (n) => `\u20b9${Math.round(n).toLocaleString("en-IN")}`;
const perMonth = (price, days) => Number(price) / (Number(days) / 30);

function durationText(days) {
  const n = Number(days);
  if (n === 365) return "365 days (1 year)";
  if (n >= 60 && n % 30 === 0) return `${n} days (${n / 30} months)`;
  return `${n} day${n === 1 ? "" : "s"}`;
}

function Modal({ title, subtitle, onClose, maxWidth = "max-w-2xl", children }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl sm:p-6`}
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-white/[0.07] pb-3.5">
          <div>
            <h2 className="text-lg font-bold text-slate-100">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-slate-100"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function Plans() {
  const { session, can } = useAuth();
  const isOwner = session.role === "owner";
  const canManage = can("manage_plans");

  const [plans, setPlans] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [editingPlan, setEditingPlan] = useState(null);
  const [duplicatingFrom, setDuplicatingFrom] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirmPlan, setConfirmPlan] = useState(null);

  const [tab, setTab] = useState("active");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("duration_asc");
  const [compareIds, setCompareIds] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api("/plans/")
      .then((data) => {
        if (!cancelled) setPlans(Array.isArray(data) ? data : data.results || []);
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const setField = (name) => (e) => setForm({ ...form, [name]: e.target.value });

  function openNew() {
    setEditingPlan(null);
    setDuplicatingFrom(null);
    setForm(EMPTY);
    setFormError("");
    setNotice("");
    setFormOpen(true);
  }

  function startEdit(plan) {
    setEditingPlan(plan);
    setDuplicatingFrom(null);
    setForm({
      name: plan.name,
      duration_days: String(plan.duration_days),
      price: String(plan.price),
      bonus_cp: plan.bonus_cp ? String(plan.bonus_cp) : "",
    });
    setFormError("");
    setNotice("");
    setFormOpen(true);
  }

  function startDuplicate(plan) {
    setEditingPlan(null);
    setDuplicatingFrom(plan);
    setForm({
      name: `${plan.name} (Copy)`,
      duration_days: String(plan.duration_days),
      price: String(plan.price),
      bonus_cp: plan.bonus_cp ? String(plan.bonus_cp) : "",
    });
    setFormError("");
    setNotice("");
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingPlan(null);
    setDuplicatingFrom(null);
    setForm(EMPTY);
    setFormError("");
  }

  async function savePlan(event) {
    event.preventDefault();
    setFormError("");
    const cleanName = form.name.trim();
    const daysVal = Number(form.duration_days);
    const priceVal = Number(form.price);
    const cpVal = form.bonus_cp === "" ? 0 : Number(form.bonus_cp);

    if (!cleanName) {
      setFormError("Plan name is required.");
      return;
    }
    if (!Number.isInteger(daysVal) || daysVal < 1) {
      setFormError("Duration must be at least 1 whole day.");
      return;
    }
    if (!Number.isFinite(priceVal) || priceVal <= 0) {
      setFormError("Price must be greater than \u20b90.");
      return;
    }
    if (!Number.isInteger(cpVal) || cpVal < 0) {
      setFormError("Bonus CP must be 0 or a positive whole number.");
      return;
    }

    setBusy(true);
    try {
      await api(editingPlan ? `/plans/${editingPlan.id}/` : "/plans/", {
        method: editingPlan ? "PATCH" : "POST",
        body: {
          name: cleanName,
          duration_days: daysVal,
          price: form.price,
          bonus_cp: cpVal,
        },
      });
      setNotice(
        editingPlan
          ? `"${cleanName}" updated. Existing member subscriptions remain unchanged.`
          : `"${cleanName}" is now live and ready for member sign-ups.`
      );
      closeForm();
      setReload((n) => n + 1);
    } catch (err) {
      setFormError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function setActive(plan, isActive) {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await api(`/plans/${plan.id}/`, {
        method: "PATCH",
        body: { is_active: isActive },
      });
      setNotice(
        isActive
          ? `"${plan.name}" is back on sale.`
          : `"${plan.name}" deactivated. Existing subscribers keep their active plan.`
      );
      setConfirmPlan(null);
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
      setConfirmPlan(null);
    } finally {
      setBusy(false);
    }
  }

  function toggleCompare(planId) {
    setCompareIds((prev) => {
      if (prev.includes(planId)) return prev.filter((id) => id !== planId);
      if (prev.length >= 3) return [...prev.slice(1), planId];
      return [...prev, planId];
    });
  }

  const allPlans = plans || [];
  const activePlans = useMemo(
    () =>
      [...allPlans]
        .filter((p) => p.is_active)
        .sort((a, b) => a.duration_days - b.duration_days),
    [allPlans]
  );
  const inactivePlans = useMemo(
    () =>
      [...allPlans]
        .filter((p) => !p.is_active)
        .sort((a, b) => a.duration_days - b.duration_days),
    [allPlans]
  );

  // Shortest active plan is the baseline for relative monthly savings badges
  const baseline = activePlans[0] || null;
  const baseRate = baseline ? perMonth(baseline.price, baseline.duration_days) : 0;

  function savingPercent(plan) {
    if (!baseline || plan.id === baseline.id) return 0;
    if (plan.duration_days <= baseline.duration_days || baseRate <= 0) return 0;
    const pct = Math.round((1 - perMonth(plan.price, plan.duration_days) / baseRate) * 100);
    return pct >= 1 ? pct : 0;
  }

  const visiblePlans = useMemo(() => {
    const pool =
      tab === "active" ? activePlans : tab === "inactive" ? inactivePlans : [...allPlans];
    const q = search.trim().toLowerCase();
    const filtered = q ? pool.filter((p) => p.name.toLowerCase().includes(q)) : pool;

    return [...filtered].sort((a, b) => {
      if (sortBy === "price_asc") return Number(a.price) - Number(b.price);
      if (sortBy === "price_desc") return Number(b.price) - Number(a.price);
      if (sortBy === "popular")
        return (b.active_subscribers ?? 0) - (a.active_subscribers ?? 0);
      return a.duration_days - b.duration_days;
    });
  }, [tab, activePlans, inactivePlans, allPlans, search, sortBy]);

  const totalActiveSubscribers = useMemo(
    () => allPlans.reduce((sum, p) => sum + (p.active_subscribers ?? 0), 0),
    [allPlans]
  );

  const mostPopularPlan = useMemo(() => {
    if (allPlans.length === 0) return null;
    const sortedBySubs = [...allPlans].sort(
      (a, b) => (b.active_subscribers ?? 0) - (a.active_subscribers ?? 0)
    );
    return (sortedBySubs[0]?.active_subscribers ?? 0) > 0 ? sortedBySubs[0] : null;
  }, [allPlans]);

  const comparedPlans = useMemo(
    () => allPlans.filter((p) => compareIds.includes(p.id)),
    [allPlans, compareIds]
  );

  const previewDays = Number(form.duration_days);
  const previewPrice = Number(form.price);
  const previewCp = Number(form.bonus_cp || 0);
  const hasValidPreview = previewDays > 0 && previewPrice > 0;
  const previewMonthly = hasValidPreview ? perMonth(previewPrice, previewDays) : 0;
  const previewSaving =
    hasValidPreview && baseline && baseRate > 0 && previewDays > baseline.duration_days
      ? Math.max(0, Math.round((1 - previewMonthly / baseRate) * 100))
      : 0;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
              Membership Plans
            </h1>
            {plans !== null && (
              <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                {activePlans.length} On Sale {"\u00b7"} {allPlans.length} Total
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Configure pricing tiers, durations, and CP rewards. Edits apply only to future purchases.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {allPlans.length >= 2 && (
            <button
              type="button"
              onClick={() => setCompareOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                compareOpen || compareIds.length > 0
                  ? "border-sky-500/40 bg-sky-500/15 text-sky-300"
                  : "border-white/10 bg-slate-900/85 text-slate-200 hover:border-white/20"
              }`}
            >
              <Scale size={14} />
              Compare {compareIds.length > 0 ? `(${compareIds.length}/3)` : ""}
            </button>
          )}

          {canManage && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-400"
            >
              <Plus size={15} />
              Create New Plan
            </button>
          )}
        </div>
      </header>

      {plans !== null && allPlans.length > 0 && (
        <section
          aria-label="Membership catalog overview"
          className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        >
          <div className="rounded-xl border border-white/[0.07] bg-slate-900/75 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active Catalog
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-white">
              {activePlans.length}{" "}
              <span className="text-xs font-normal text-slate-400">
                of {allPlans.length} plans
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-slate-900/75 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active Subscribers
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-emerald-400">
              {totalActiveSubscribers}
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-slate-900/75 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Most Popular Plan
            </p>
            <p className="mt-1 truncate text-base font-bold text-slate-100">
              {mostPopularPlan ? (
                <>
                  {mostPopularPlan.name}{" "}
                  <span className="text-xs font-normal text-slate-400">
                    ({mostPopularPlan.active_subscribers} active)
                  </span>
                </>
              ) : (
                <span className="text-sm font-normal text-slate-500">No active subscribers yet</span>
              )}
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-slate-900/75 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Entry Monthly Rate
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-sky-400">
              {baseline ? (
                <>
                  {rupees(baseRate)}
                  <span className="text-xs font-normal text-slate-400">/mo</span>
                </>
              ) : (
                "\u2013"
              )}
            </p>
          </div>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-200"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} className="p-1 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice("")} className="p-1 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {(compareOpen || comparedPlans.length >= 2) && (
        <section className="rounded-2xl border border-sky-500/30 bg-slate-900/90 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Scale size={16} className="text-sky-400" />
              <h2 className="text-sm font-bold text-slate-100">
                Side-by-Side Plan Comparison
              </h2>
              <span className="text-xs text-slate-400">
                (Select up to 3 plans using the compare toggle on any card)
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCompareIds([]);
                setCompareOpen(false);
              }}
              className="text-xs font-medium text-slate-400 hover:text-white"
            >
              Close comparison
            </button>
          </div>

          {comparedPlans.length < 2 ? (
            <p className="mt-3 text-xs text-slate-400">
              Select at least 2 plans below to compare total price, effective monthly cost, duration, and CP rewards.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400">
                    <th className="pb-2.5 font-semibold">Metric</th>
                    {comparedPlans.map((p) => (
                      <th key={p.id} className="pb-2.5 font-bold text-white">
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  <tr>
                    <td className="py-2.5 text-slate-400">Status</td>
                    {comparedPlans.map((p) => (
                      <td key={p.id} className="py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            p.is_active
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {p.is_active ? "On sale" : "Deactivated"}
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 text-slate-400">Duration</td>
                    {comparedPlans.map((p) => (
                      <td key={p.id} className="py-2.5 font-medium text-slate-200">
                        {durationText(p.duration_days)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 text-slate-400">Total Price</td>
                    {comparedPlans.map((p) => (
                      <td key={p.id} className="py-2.5 text-sm font-bold text-white">
                        {formatMoney(p.price)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 text-slate-400">Effective Monthly Rate</td>
                    {comparedPlans.map((p) => {
                      const sav = savingPercent(p);
                      return (
                        <td key={p.id} className="py-2.5 font-semibold text-emerald-400">
                          {rupees(perMonth(p.price, p.duration_days))} / mo
                          {sav > 0 && (
                            <span className="ml-1.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px]">
                              -{sav}%
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-2.5 text-slate-400">Full-Payment Bonus CP</td>
                    {comparedPlans.map((p) => (
                      <td key={p.id} className="py-2.5 font-medium text-amber-300">
                        {p.bonus_cp > 0 ? `+${p.bonus_cp} CP` : "None"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 text-slate-400">Active Subscribers</td>
                    {comparedPlans.map((p) => (
                      <td key={p.id} className="py-2.5 font-semibold text-slate-200">
                        {p.active_subscribers ?? 0}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {plans === null ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-60 rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-white/[0.08] bg-slate-900/85 p-1 text-xs">
              {[
                { id: "active", label: "On sale", count: activePlans.length },
                { id: "inactive", label: "Deactivated", count: inactivePlans.length },
                { id: "all", label: "All plans", count: allPlans.length },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                    tab === t.id
                      ? "bg-emerald-500 text-slate-950"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      tab === t.id
                        ? "bg-slate-950/20 text-slate-950"
                        : "bg-white/[0.06] text-slate-300"
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              ))}
            </div>

            {allPlans.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search plans..."
                    aria-label="Search membership plans"
                    className="w-44 rounded-xl border border-white/[0.08] bg-slate-900/85 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500/50 focus:outline-none sm:w-52"
                  />
                </div>

                <div className="relative flex items-center">
                  <ArrowUpDown
                    size={13}
                    className="pointer-events-none absolute left-2.5 text-slate-500"
                  />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    aria-label="Sort membership plans"
                    className="rounded-xl border border-white/[0.08] bg-slate-900/85 py-1.5 pl-7 pr-3 text-xs font-medium text-slate-200 focus:border-emerald-500/50 focus:outline-none"
                  >
                    <option value="duration_asc">Duration: Shortest</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                    <option value="popular">Most Subscribers</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {visiblePlans.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-slate-900/45 px-6 py-12 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400">
                <Layers size={20} />
              </div>
              <p className="text-sm font-semibold text-slate-200">
                {search.trim()
                  ? `No plans match "${search.trim()}"`
                  : tab === "active"
                    ? "No membership plans currently on sale"
                    : tab === "inactive"
                      ? "No deactivated plans"
                      : "No membership plans created yet"}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                {search.trim()
                  ? "Try clearing your search filter or switching tabs."
                  : canManage
                    ? "Create your first membership tier with custom duration, pricing, and full-payment CP rewards."
                    : "Ask the gym owner to configure membership plans."}
              </p>
              {canManage && !search.trim() && tab !== "inactive" && (
                <button
                  type="button"
                  onClick={openNew}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Plus size={14} /> Create First Plan
                </button>
              )}
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visiblePlans.map((plan) => {
                const saving = savingPercent(plan);
                const monthlyCost = perMonth(plan.price, plan.duration_days);
                const isSelectedForCompare = compareIds.includes(plan.id);
                const activeCount = plan.active_subscribers ?? 0;

                return (
                  <li
                    key={plan.id}
                    className={`group flex flex-col rounded-2xl border bg-slate-900/80 p-5 transition-all duration-150 ${
                      isSelectedForCompare
                        ? "border-sky-500/60 ring-1 ring-sky-500/30"
                        : plan.is_active
                          ? "border-white/[0.08] hover:border-emerald-500/35"
                          : "border-white/[0.05] opacity-80 hover:opacity-100"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          to={`/plans/${plan.id}`}
                          className="block truncate text-base font-bold text-slate-100 transition group-hover:text-emerald-400"
                        >
                          {plan.name}
                        </Link>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {durationText(plan.duration_days)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {allPlans.length >= 2 && (
                          <button
                            type="button"
                            onClick={() => toggleCompare(plan.id)}
                            title={
                              isSelectedForCompare
                                ? "Remove from comparison"
                                : "Add to comparison"
                            }
                            aria-pressed={isSelectedForCompare}
                            className={`rounded-lg border p-1.5 transition ${
                              isSelectedForCompare
                                ? "border-sky-500/40 bg-sky-500/20 text-sky-300"
                                : "border-white/[0.07] bg-slate-950/60 text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            {isSelectedForCompare ? <Check size={13} /> : <Scale size={13} />}
                          </button>
                        )}
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            plan.is_active
                              ? "border border-emerald-500/25 bg-emerald-500/15 text-emerald-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {plan.is_active ? "On sale" : "Deactivated"}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 rounded-xl border border-white/[0.05] bg-slate-950/55 p-3.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-2xl font-bold tracking-tight tabular-nums text-white sm:text-3xl">
                          {formatMoney(plan.price)}
                        </p>
                        {saving > 0 && (
                          <span
                            title={`Save ${saving}% per month compared with ${baseline.name}`}
                            className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300"
                          >
                            Save {saving}%
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
                        <span>
                          Effective:{" "}
                          <strong className="font-semibold text-slate-200">
                            {rupees(monthlyCost)}
                          </strong>{" "}
                          / 30 days
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <Users size={12} className="text-emerald-400" />
                          {activeCount} active
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 min-h-[26px]">
                      {plan.bonus_cp > 0 ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                          <Zap size={12} />+{plan.bonus_cp} CP bonus on full payment
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                          <Tag size={11} /> Standard daily check-in CP only
                        </span>
                      )}
                    </div>

                    <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-3.5">
                      <Link
                        to={`/plans/${plan.id}`}
                        className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
                      >
                        Details
                      </Link>

                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEdit(plan)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
                          >
                            <Edit3 size={12} />
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => startDuplicate(plan)}
                            title="Duplicate this plan"
                            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
                          >
                            <Copy size={12} />
                            Duplicate
                          </button>

                          {plan.is_active ? (
                            <button
                              type="button"
                              onClick={() => setConfirmPlan(plan)}
                              title="Deactivate plan"
                              className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-300"
                            >
                              <Power size={12} />
                              Deactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActive(plan, true)}
                              disabled={busy}
                              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
                            >
                              <Power size={12} />
                              Activate
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {formOpen && (
        <Modal
          title={
            editingPlan
              ? `Edit "${editingPlan.name}"`
              : duplicatingFrom
                ? `Duplicate "${duplicatingFrom.name}"`
                : "Create New Membership Plan"
          }
          subtitle="Changes only affect new purchases. Existing member plans keep their original price and duration."
          onClose={closeForm}
        >
          <div className="grid gap-6 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)]">
            <form onSubmit={savePlan} className="space-y-4">
              {formError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {formError}
                </div>
              )}

              {editingPlan && (editingPlan.active_subscribers ?? 0) > 0 && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
                  <span>
                    <strong>{editingPlan.active_subscribers}</strong> active{" "}
                    {editingPlan.active_subscribers === 1 ? "member is" : "members are"}{" "}
                    currently on this plan. Their existing price and end dates will not change.
                  </span>
                </div>
              )}

              <Field
                label="Plan Name"
                required
                placeholder="e.g. Quarterly Transformation"
                value={form.name}
                onChange={setField("name")}
              />

              <div className="space-y-2">
                <Field
                  label="Duration (Days)"
                  type="number"
                  min="1"
                  step="1"
                  required
                  placeholder="e.g. 90"
                  value={form.duration_days}
                  onChange={setField("duration_days")}
                />
                <div className="flex flex-wrap gap-1.5">
                  {DURATION_CHIPS.map(({ days, label }) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setForm({ ...form, duration_days: String(days) })}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                        String(days) === String(form.duration_days)
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                          : "border-white/10 bg-slate-950/60 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <Field
                label="Total Plan Price (\u20b9)"
                type="number"
                min="1"
                step="0.01"
                required
                placeholder="e.g. 4500"
                value={form.price}
                onChange={setField("price")}
              />

              <div className="space-y-1">
                <Field
                  label="Full-Payment Bonus CP (Optional)"
                  type="number"
                  min="0"
                  max="100000"
                  step="1"
                  placeholder="e.g. 200"
                  value={form.bonus_cp}
                  onChange={setField("bonus_cp")}
                />
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Awarded automatically once the subscription is paid in full (0 for partial payments).
                </p>
              </div>

              {!isOwner && (
                <p className="text-[11px] text-amber-300/90">
                  Note: The gym owner will be notified automatically when you save this plan.
                </p>
              )}

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  {busy
                    ? "Saving..."
                    : editingPlan
                      ? "Save Changes"
                      : duplicatingFrom
                        ? "Create Copy"
                        : "Publish Plan"}
                </button>
                <button
                  type="button"
                  onClick={closeForm}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
              </div>
            </form>

            <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-slate-950/80 p-4">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <Sparkles size={13} className="text-emerald-400" />
                  Live Plan Preview
                </div>

                <div className="mt-3 rounded-xl border border-white/10 bg-slate-900/90 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-bold text-white">
                      {form.name.trim() || "Plan Name"}
                    </p>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      On sale
                    </span>
                  </div>

                  <p className="mt-0.5 text-xs text-slate-400">
                    {previewDays > 0 ? durationText(previewDays) : "Duration in days"}
                  </p>

                  <p className="mt-3 text-2xl font-bold tabular-nums text-white">
                    {previewPrice > 0 ? formatMoney(previewPrice) : "\u20b90"}
                  </p>

                  {hasValidPreview && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                      <span>{rupees(previewMonthly)} / 30 days</span>
                      {previewSaving > 0 && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          Save {previewSaving}%
                        </span>
                      )}
                    </div>
                  )}

                  {previewCp > 0 && (
                    <div className="mt-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                        <Zap size={11} />+{previewCp} CP on full payment
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
                Members who purchase this plan lock in its current name, price, duration, and bonus CP snapshot at checkout.
              </p>
            </div>
          </div>
        </Modal>
      )}

      {confirmPlan && (
        <Modal
          title={`Deactivate "${confirmPlan.name}"?`}
          maxWidth="max-w-md"
          onClose={() => setConfirmPlan(null)}
        >
          <div className="space-y-4">
            {(confirmPlan.active_subscribers ?? 0) > 0 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
                <span>
                  <strong>{confirmPlan.active_subscribers}</strong> active{" "}
                  {confirmPlan.active_subscribers === 1 ? "member currently has" : "members currently have"}{" "}
                  this plan. Their memberships will remain active until their scheduled end date.
                </span>
              </div>
            )}

            <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-300">
              <li>Existing subscribers are never cancelled or altered.</li>
              <li>This plan will be hidden from new member registrations and renewals.</li>
              <li>You can reactivate it at any time from the Deactivated tab.</li>
            </ul>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setActive(confirmPlan, false)}
                disabled={busy}
                className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-400 disabled:opacity-50"
              >
                {busy ? "Deactivating..." : "Confirm Deactivate"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmPlan(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
              >
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}