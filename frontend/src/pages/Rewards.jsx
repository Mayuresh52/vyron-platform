import { useEffect, useState } from "react";
import { CheckCircle2, Flame, Gift, Plus, Sparkles, X, Zap } from "lucide-react";
import { api, errorText } from "../api";
import Field from "../components/Field";
import { formatMoney } from "../format";
import RewardsInsights from "../components/RewardsInsights";
import RewardsLeaderboard from "../components/RewardsLeaderboard";

const asList = (data) => (Array.isArray(data) ? data : data?.results || []);

const BASE_KEYS = ["is_enabled", "base"];
const PROMO_KEYS = ["promo_is_active", "promo_title", "promo_cp", "promo_start", "promo_end"];

const PRESETS = [
  { name: "500 CP → 10% off", cp_required: 500, discount_percent: "10", max_discount_amount: "500" },
  { name: "1,000 CP → 15% off", cp_required: 1000, discount_percent: "15", max_discount_amount: "1500" },
];

const pad = (n) => String(n).padStart(2, "0");

function isoToDmy(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}-${m}-${y}`;
}

function dmyToIso(text) {
  const match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(text.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < 2000 || year > 2100) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${pad(month)}-${pad(day)}`;
}

function longDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toForm(data) {
  return {
    is_enabled: Boolean(data.is_enabled),
    base: String(data.base_cp_per_checkin),
    promo_is_active: Boolean(data.promo_is_active),
    promo_title: data.promo_title || "",
    promo_cp: data.promo_cp_per_checkin === null ? "" : String(data.promo_cp_per_checkin),
    promo_start: isoToDmy(data.promo_start_date),
    promo_end: isoToDmy(data.promo_end_date),
  };
}

const EMPTY_TIER = {
  id: null,
  name: "",
  cp_required: "",
  discount_percent: "",
  max_discount_amount: "",
  plans: [],
};

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-150 ${
        checked ? "bg-emerald-500" : "bg-slate-700"
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-150 ${
          checked ? "left-[22px]" : "left-0.5"
        }`}
      />
    </button>
  );
}

function DateField({ label, value, onChange }) {
  const filled = value.trim() !== "";
  const iso = filled ? dmyToIso(value) : "";
  return (
    <div>
      <Field
        label={label}
        placeholder="DD-MM-YYYY"
        inputMode="numeric"
        maxLength={10}
        autoComplete="off"
        value={value}
        onChange={onChange}
      />
      {iso && <p className="mt-1 text-[11px] text-emerald-400">{longDate(iso)}</p>}
      {filled && iso === null && (
        <p className="mt-1 text-[11px] text-rose-400">Enter a valid date like 13-12-2026.</p>
      )}
    </div>
  );
}

function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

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
        aria-label={title}
        className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between border-b border-white/[0.07] pb-3">
          <h2 className="text-base font-bold text-slate-100 sm:text-lg">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Message({ msg, card }) {
  if (!msg || msg.card !== card) return null;
  return (
    <p
      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
        msg.ok ? "text-emerald-400" : "text-rose-400"
      }`}
    >
      {msg.ok && <CheckCircle2 size={13} />}
      {msg.text}
    </p>
  );
}

export default function Rewards() {
  const [activeTab, setActiveTab] = useState("leaderboard");
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [status, setStatus] = useState(null);
  const [tiers, setTiers] = useState(null);
  const [plans, setPlans] = useState([]);
  const [stats, setStats] = useState(null);
  const [statsKey, setStatsKey] = useState(0);
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [tierForm, setTierForm] = useState(null);
  const [tierError, setTierError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([api("/loyalty/config/"), api("/reward-tiers/"), api("/plans/")])
      .then(([cfg, tierData, planData]) => {
        if (cancelled) return;
        const next = toForm(cfg);
        setForm(next);
        setSaved(next);
        setStatus({ activeNow: cfg.promo_active_now, cpToday: cfg.checkin_cp_today });
        setTiers(asList(tierData));
        setPlans(asList(planData));
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api("/loyalty/stats/")
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [statsKey]);

  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));
  const isDirty = (keys) => form !== null && keys.some((k) => form[k] !== saved[k]);

  async function saveCard(card, keys, body) {
    setBusy(card);
    setMsg(null);
    try {
      const data = await api("/loyalty/config/", { method: "PATCH", body });
      const next = toForm(data);
      setSaved(next);
      setForm((f) => {
        const merged = { ...f };
        keys.forEach((k) => {
          merged[k] = next[k];
        });
        return merged;
      });
      setStatus({ activeNow: data.promo_active_now, cpToday: data.checkin_cp_today });
      setMsg({ card, ok: true, text: "Changes saved." });
    } catch (err) {
      setMsg({ card, ok: false, text: errorText(err) });
    } finally {
      setBusy("");
    }
  }

  function saveBase(event) {
    event.preventDefault();
    const n = Number(form.base);
    if (form.base === "" || !Number.isInteger(n) || n < 0) {
      setMsg({ card: "base", ok: false, text: "Enter a whole number, 0 or more." });
      return;
    }
    saveCard("base", BASE_KEYS, { is_enabled: form.is_enabled, base_cp_per_checkin: n });
  }

  function savePromo(event) {
    event.preventDefault();
    const n = Number(form.promo_cp);
    if (form.promo_cp !== "" && (!Number.isInteger(n) || n < 0)) {
      setMsg({ card: "promo", ok: false, text: "Enter a whole number, 0 or more." });
      return;
    }
    const start = form.promo_start.trim() ? dmyToIso(form.promo_start) : "";
    const end = form.promo_end.trim() ? dmyToIso(form.promo_end) : "";
    if (start === null || end === null) {
      setMsg({ card: "promo", ok: false, text: "Enter dates like 13-12-2026." });
      return;
    }
    saveCard("promo", PROMO_KEYS, {
      promo_is_active: form.promo_is_active,
      promo_title: form.promo_title.trim(),
      promo_cp_per_checkin: form.promo_cp === "" ? null : n,
      promo_start_date: start || null,
      promo_end_date: end || null,
    });
  }

  async function refreshTiers() {
    setTiers(asList(await api("/reward-tiers/")));
    setStatsKey((n) => n + 1);
  }

  function openNewTier() {
    setTierError("");
    setMsg(null);
    setTierForm(EMPTY_TIER);
  }

  function openEditTier(tier) {
    setTierError("");
    setMsg(null);
    setTierForm({
      id: tier.id,
      name: tier.name,
      cp_required: String(tier.cp_required),
      discount_percent: String(Number(tier.discount_percent)),
      max_discount_amount:
        tier.max_discount_amount === null ? "" : String(Number(tier.max_discount_amount)),
      plans: tier.applicable_plans,
    });
  }

  const setTierField = (name) => (e) => setTierForm((t) => ({ ...t, [name]: e.target.value }));

  function togglePlan(id) {
    setTierForm((t) => ({
      ...t,
      plans: t.plans.includes(id) ? t.plans.filter((p) => p !== id) : [...t.plans, id],
    }));
  }

  async function saveTier(event) {
    event.preventDefault();
    setTierError("");
    setBusy("tier");
    try {
      await api(tierForm.id ? `/reward-tiers/${tierForm.id}/` : "/reward-tiers/", {
        method: tierForm.id ? "PATCH" : "POST",
        body: {
          name: tierForm.name.trim(),
          cp_required: Number(tierForm.cp_required),
          discount_percent: tierForm.discount_percent,
          max_discount_amount:
            tierForm.max_discount_amount === "" ? null : tierForm.max_discount_amount,
          applicable_plans: tierForm.plans,
        },
      });
      setTierForm(null);
      setMsg({ card: "tier", ok: true, text: "Coupon saved." });
      await refreshTiers();
    } catch (err) {
      setTierError(errorText(err));
    } finally {
      setBusy("");
    }
  }

  async function addPreset(preset) {
    setBusy("tier");
    setMsg(null);
    try {
      await api("/reward-tiers/", {
        method: "POST",
        body: {
          name: preset.name,
          cp_required: preset.cp_required,
          discount_percent: preset.discount_percent,
          max_discount_amount: preset.max_discount_amount,
          applicable_plans: [],
        },
      });
      setMsg({ card: "tier", ok: true, text: `Added "${preset.name}".` });
      await refreshTiers();
    } catch (err) {
      setMsg({ card: "tier", ok: false, text: errorText(err) });
    } finally {
      setBusy("");
    }
  }

  async function toggleTier(tier) {
    setBusy("tier");
    setMsg(null);
    try {
      await api(`/reward-tiers/${tier.id}/`, {
        method: "PATCH",
        body: { is_active: !tier.is_active },
      });
      await refreshTiers();
    } catch (err) {
      setMsg({ card: "tier", ok: false, text: errorText(err) });
    } finally {
      setBusy("");
    }
  }

  function planNames(tier) {
    if (tier.applicable_plans.length === 0) return "all plans";
    return tier.applicable_plans
      .map((id) => plans.find((p) => p.id === id)?.name || "a plan")
      .join(", ");
  }

  function tierSentence(tier) {
    const max =
      tier.max_discount_amount === null
        ? ""
        : ` (up to ${formatMoney(tier.max_discount_amount)} off)`;
    return `Spend ${tier.cp_required} CP → ${Number(tier.discount_percent)}% off ${planNames(tier)}${max}`;
  }

  function previewText() {
    if (!form.is_enabled) return "CP Rewards are switched off, so members earn nothing.";

    let cp = Number(form.base);
    if (!Number.isFinite(cp) || cp < 0) cp = 0;
    let title = null;

    const promoCp = Number(form.promo_cp);
    const start = form.promo_start.trim() ? dmyToIso(form.promo_start) : "";
    const end = form.promo_end.trim() ? dmyToIso(form.promo_end) : "";
    const today = todayIso();
    const promoLive =
      form.promo_is_active &&
      form.promo_cp !== "" &&
      Number.isFinite(promoCp) &&
      start !== null &&
      end !== null &&
      (!start || today >= start) &&
      (!end || today <= end);
    if (promoLive) {
      cp = promoCp;
      title = form.promo_title.trim() || "Special offer";
    }

    if (cp === 0) return "A member checking in today earns 0 CP.";

    let text = `A member checking in today earns ${cp} CP${title ? ` (${title})` : ""}`;
    const live = (tiers || []).filter((t) => t.is_active);
    if (live.length > 0) {
      const lowest = live.reduce((a, b) => (b.cp_required < a.cp_required ? b : a));
      const visits = Math.ceil(lowest.cp_required / cp);
      text += ` — ${visits} ${visits === 1 ? "visit" : "visits"} to unlock ${Number(lowest.discount_percent)}% off`;
    }
    return text + ".";
  }

  const unusedPresets = PRESETS.filter(
    (p) =>
      !(tiers || []).some(
        (t) =>
          t.cp_required === p.cp_required &&
          Number(t.discount_percent) === Number(p.discount_percent)
      )
  );

  const input =
    "w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none";
  const saveButton =
    "rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40";

  if (error) return <p className="text-sm text-rose-400">{error}</p>;
  if (form === null) {
    return (
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
        <div className="skeleton h-72 rounded-2xl" />
      </div>
    );
  }

  const promoOn = status && status.activeNow;

  const sections = [
    { id: "leaderboard", label: "Leaderboard & Ranks" },
    {
      id: "earning",
      label: "Earning Rules & Boosts",
      badge: promoOn ? "Boost Live" : null,
      badgeTone: "bg-emerald-500/20 text-emerald-300",
    },
    {
      id: "coupons",
      label: "Coupon Rules",
      badge: tiers ? String(tiers.length) : null,
      badgeTone: "bg-white/[0.07] text-slate-300",
    },
  ];

  return (
    <div className="space-y-5">
      {/* 1. COMPACT COMMAND HEADER */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
              CP Rewards & Loyalty
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                form.is_enabled
                  ? "border border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              {form.is_enabled ? `${status?.cpToday ?? saved.base} CP / Check-in` : "Paused"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Reward daily attendance and full plan payments with Check-in Points redeemable on renewals
          </p>
        </div>

        {activeTab === "coupons" && (
          <button
            type="button"
            onClick={openNewTier}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            <Plus size={15} />
            New Coupon
          </button>
        )}
      </header>

      {/* 2. TOP INTERACTIVE KPI CARDS */}
      <RewardsInsights stats={stats} />

      {/* 3. PILL NAVIGATION TABS */}
      <div className="inline-flex flex-wrap rounded-xl border border-white/[0.08] bg-slate-900/85 p-1 text-xs">
        {sections.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMsg(null);
                setActiveTab(tab.id);
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 font-semibold transition ${
                isActive
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    isActive ? "bg-slate-950/20 text-slate-950" : tab.badgeTone
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: Member Rankings & Leaderboard */}
      {activeTab === "leaderboard" && <RewardsLeaderboard />}

      {/* SECTION 2: Point Earning Rules & Festival Boosts */}
      {activeTab === "earning" && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-5">
            {/* Standard Check-in CP */}
            <form
              onSubmit={saveBase}
              className="space-y-4 rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5 lg:col-span-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-100">Standard Check-in CP</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Points awarded per daily check-in
                  </p>
                </div>
                <Zap size={16} className="shrink-0 text-emerald-400" />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-slate-950/60 p-3">
                <span className="text-xs font-semibold text-slate-200">Enable CP Rewards</span>
                <Switch
                  label="Enable CP Rewards"
                  checked={form.is_enabled}
                  onChange={(v) => setForm((f) => ({ ...f, is_enabled: v }))}
                />
              </div>

              {!form.is_enabled && (
                <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
                  CP Rewards are switched off: no CP are earned and coupons cannot be redeemed.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span>Award</span>
                <input
                  type="number"
                  min="0"
                  max="10000"
                  step="1"
                  aria-label="CP per daily check-in"
                  value={form.base}
                  onChange={set("base")}
                  className={`${input} w-24 text-center font-bold`}
                />
                <span>CP per daily check-in (max 1/day)</span>
              </div>

              <p className="text-[11px] text-slate-500">
                CP balances never expire. Plan full-payment bonuses are configured per plan on the Plans page.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={busy === "base" || !isDirty(BASE_KEYS)}
                  className={saveButton}
                >
                  {busy === "base" ? "Saving..." : "Save Rule"}
                </button>
                <Message msg={msg} card="base" />
              </div>
            </form>

            {/* Festival / Special Offer Boost */}
            <form
              onSubmit={savePromo}
              className="space-y-4 rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5 lg:col-span-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Flame size={16} className="text-amber-400" />
                    <h2 className="text-base font-bold text-slate-100">
                      Festival / Special Offer Boost
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Temporarily boost daily check-in CP during campaigns (e.g., Diwali or New Year)
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      promoOn
                        ? "border border-emerald-500/25 bg-emerald-500/15 text-emerald-300"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {promoOn ? `Live (+${status.cpToday} CP)` : "Inactive"}
                  </span>
                  <Switch
                    label="Festival boost"
                    checked={form.promo_is_active}
                    onChange={(v) => setForm((f) => ({ ...f, promo_is_active: v }))}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Campaign Name"
                  placeholder="e.g. Diwali Fitness Boost"
                  maxLength={60}
                  value={form.promo_title}
                  onChange={set("promo_title")}
                />
                <Field
                  label="Boost CP per Check-in"
                  type="number"
                  min="0"
                  max="10000"
                  step="1"
                  placeholder="e.g. 15"
                  value={form.promo_cp}
                  onChange={set("promo_cp")}
                />
                <DateField
                  label="Start Date (Optional)"
                  value={form.promo_start}
                  onChange={set("promo_start")}
                />
                <DateField
                  label="End Date, Inclusive (Optional)"
                  value={form.promo_end}
                  onChange={set("promo_end")}
                />
              </div>

              <p className="text-[11px] leading-relaxed text-slate-500">
                Leave dates blank to run until toggled off manually. While active, members receive the boost amount instead of the standard {saved.base} CP.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={busy === "promo" || !isDirty(PROMO_KEYS)}
                  className={saveButton}
                >
                  {busy === "promo" ? "Saving..." : "Save Boost"}
                </button>
                <Message msg={msg} card="promo" />
              </div>
            </form>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <Sparkles size={15} className="shrink-0 text-emerald-400" />
            <span>
              <strong className="font-bold">Live Preview:</strong> {previewText()}
            </span>
          </div>
        </div>
      )}

      {/* SECTION 3: Coupon Rules */}
      {activeTab === "coupons" && (
        <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] pb-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 font-semibold text-emerald-300">
                  <Gift size={13} /> Renewal Coupons
                </span>
                <span
                  title="Spend CP on supplements and merchandise. Coming later."
                  className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg border border-white/[0.05] bg-slate-950/50 px-3 py-1.5 text-slate-500"
                >
                  Store Vouchers
                  <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px]">
                    Coming soon
                  </span>
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Eligible coupons appear automatically during member renewal when a member&apos;s CP balance meets the threshold.
              </p>
            </div>

            <button
              type="button"
              onClick={openNewTier}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              <Plus size={15} />
              New Coupon
            </button>
          </div>

          {unusedPresets.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-slate-400">Quick-start presets:</span>
              {unusedPresets.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => addPreset(preset)}
                  disabled={busy === "tier" || tiers === null}
                  className="rounded-full border border-white/10 bg-slate-950/60 px-3 py-1 text-xs font-medium text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-50"
                >
                  + {preset.name}
                </button>
              ))}
            </div>
          )}

          <Message msg={msg} card="tier" />

          {tiers === null ? (
            <div className="skeleton h-28 rounded-xl" />
          ) : tiers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-slate-950/45 py-8 text-center">
              <p className="text-sm font-semibold text-slate-200">No coupon rules yet</p>
              <p className="mt-1 text-xs text-slate-400">
                Use a quick-start preset above or click New Coupon to create your first reward tier.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {tiers.map((tier) => (
                <li
                  key={tier.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-slate-950/60 p-4 transition ${
                    tier.is_active ? "hover:border-emerald-500/30" : "opacity-60"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-100">{tier.name}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          tier.is_active
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {tier.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{tierSentence(tier)}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditTier(tier)}
                      className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleTier(tier)}
                      disabled={busy === "tier"}
                      className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.06] disabled:opacity-50"
                    >
                      {tier.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Coupon Modal */}
      {tierForm && (
        <Modal title={tierForm.id ? "Edit Coupon Rule" : "New Coupon Rule"} onClose={() => setTierForm(null)}>
          <form onSubmit={saveTier} className="space-y-4">
            {tierError && (
              <p className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                {tierError}
              </p>
            )}
            <Field
              label="Coupon Name"
              required
              placeholder="e.g. Silver Renewal Reward"
              maxLength={100}
              value={tierForm.name}
              onChange={setTierField("name")}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="CP Required"
                type="number"
                min="1"
                step="1"
                required
                placeholder="e.g. 500"
                value={tierForm.cp_required}
                onChange={setTierField("cp_required")}
              />
              <Field
                label="Discount (%)"
                type="number"
                min="0.01"
                max="100"
                step="0.01"
                required
                placeholder="e.g. 10"
                value={tierForm.discount_percent}
                onChange={setTierField("discount_percent")}
              />
            </div>
            <Field
              label="Max Discount Cap in ₹ (Optional)"
              type="number"
              min="0"
              step="0.01"
              placeholder="e.g. 500"
              value={tierForm.max_discount_amount}
              onChange={setTierField("max_discount_amount")}
            />

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-300">Applicable Plans</p>
              {plans.length === 0 ? (
                <p className="text-[11px] text-slate-500">No plans yet, so it applies to every plan.</p>
              ) : (
                <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-white/10 bg-slate-950/70 p-3">
                  {plans.map((plan) => (
                    <label key={plan.id} className="flex items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={tierForm.plans.includes(plan.id)}
                        onChange={() => togglePlan(plan.id)}
                      />
                      <span>{plan.name}</span>
                      {!plan.is_active && (
                        <span className="text-[10px] text-slate-500">(deactivated)</span>
                      )}
                    </label>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-slate-500">Leave all unchecked to allow on every plan.</p>
            </div>

            <div className="flex justify-end gap-2.5 border-t border-white/[0.07] pt-3">
              <button
                type="button"
                onClick={() => setTierForm(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
              >
                Cancel
              </button>
              <button type="submit" disabled={busy === "tier"} className={saveButton}>
                {busy === "tier" ? "Saving..." : tierForm.id ? "Save Changes" : "Create Coupon"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}