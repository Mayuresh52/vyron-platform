import { useEffect, useRef, useState } from "react";
import PublicProfileSettings from "../components/PublicProfileSettings";
import ScheduleSettings from "../components/ScheduleSettings";
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Globe,
  ImagePlus,
  MapPin,
  MessageSquare,
  ReceiptText,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Calendar,
  X,
} from "lucide-react";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";
import { formatMoney } from "../format";
import AutoWhatsappCard from "../components/AutoWhatsappCard";
import WhatsappLogCard from "../components/WhatsappLogCard";
import DevicesPanel from "../components/DevicesPanel";
import OrganizationBranchesPanel from "../components/OrganizationBranchesPanel";

const STATES = [
  ["01", "Jammu and Kashmir"], ["02", "Himachal Pradesh"], ["03", "Punjab"], ["04", "Chandigarh"],
  ["05", "Uttarakhand"], ["06", "Haryana"], ["07", "Delhi"], ["08", "Rajasthan"],
  ["09", "Uttar Pradesh"], ["10", "Bihar"], ["11", "Sikkim"], ["12", "Arunachal Pradesh"],
  ["13", "Nagaland"], ["14", "Manipur"], ["15", "Mizoram"], ["16", "Tripura"],
  ["17", "Meghalaya"], ["18", "Assam"], ["19", "West Bengal"], ["20", "Jharkhand"],
  ["21", "Odisha"], ["22", "Chhattisgarh"], ["23", "Madhya Pradesh"], ["24", "Gujarat"],
  ["26", "Dadra and Nagar Haveli and Daman and Diu"], ["27", "Maharashtra"], ["29", "Karnataka"],
  ["30", "Goa"], ["31", "Lakshadweep"], ["32", "Kerala"], ["33", "Tamil Nadu"],
  ["34", "Puducherry"], ["35", "Andaman and Nicobar Islands"], ["36", "Telangana"],
  ["37", "Andhra Pradesh"], ["38", "Ladakh"],
];
const NAME_BY_CODE = Object.fromEntries(STATES);
const CODE_BY_NAME = Object.fromEntries(STATES.map(([c, n]) => [n.toLowerCase(), c]));
const GST_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;
const RATE_CHIPS = [
  ["0", "0% (Exempt)"],
  ["5", "5%"],
  ["18", "18%"],
];

const TABS = [
  { label: "General & Branding", Icon: Building2 },
  { label: "Billing & GST", Icon: ReceiptText },
  { label: "WhatsApp Templates", Icon: MessageSquare },
  { label: "Check-in Rules", Icon: ShieldAlert },
  { label: "Roles & Access", Icon: ShieldCheck },
  { label: "Devices", Icon: Cpu },
  { label: "Classes & Slots", Icon: Calendar },
  { label: "Organization & Branches", Icon: MapPin },
  { label: "Public Directory", Icon: Globe },
];

const DEFAULT_WA = {
  dues: "Hi {member_name}, a balance of {amount_due} is pending at {gym_name}. Please clear it at the front desk. Thank you!",
  expired: "Hi {member_name}, your {plan_name} membership at {gym_name} ended on {expiry_date}. Renew now and get back on track!",
  expiring: "Hi {member_name}, your {plan_name} membership at {gym_name} ends on {expiry_date}. Renew soon so you do not miss a day!",
  greeting: "Hi {member_name}, this is {gym_name}. Hope your training is going well!",
};
const WA_LABELS = {
  dues: "Pending dues reminder",
  expired: "Plan expired reminder",
  expiring: "Plan expiring soon reminder",
  greeting: "General greeting",
};
const PLACEHOLDERS = ["member_name", "gym_name", "plan_name", "expiry_date", "amount_due"];
const SAMPLE = {
  member_name: "Rahul Patil",
  gym_name: "",
  plan_name: "Monthly",
  expiry_date: "30-12-2026",
  amount_due: "₹1,000.00",
};

const ENFORCED = new Set([
  "check_in",
  "add_members",
  "manage_plans",
  "view_payments",
  "collect_payments",
  "void_payments",
  "view_revenue",
  "build_workouts",
]);
const ROLE_INFO = [
  ["receptionist", "Receptionist", "Front desk & operations"],
  ["trainer", "Trainer", "Floor & workouts"],
];

function buildAccess(data) {
  const catalog = data.permission_catalog;
  const saved = data.role_permissions || {};
  const out = {};
  ["receptionist", "trainer"].forEach((role) => {
    out[role] = {};
    catalog.permissions.forEach((p) => {
      const overrides = saved[role] || {};
      out[role][p.key] =
        p.key in overrides ? Boolean(overrides[p.key]) : catalog.defaults[role].includes(p.key);
    });
  });
  return out;
}

function Toggle({ on, disabled, onClick, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-150 ${
        on ? "bg-emerald-500" : "bg-slate-700"
      } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-150 ${
          on ? "left-[22px]" : "left-0.5"
        }`}
      />
    </button>
  );
}

function AccessPanel({ form, setForm }) {
  const [pending, setPending] = useState(null);
  const catalog = form.catalog;
  const groups = [...new Set(catalog.permissions.map((p) => p.group))];

  function setSwitch(role, key, value) {
    setForm((f) => ({
      ...f,
      access: { ...f.access, [role]: { ...f.access[role], [key]: value } },
    }));
  }

  function flip(role, perm) {
    const next = !form.access[role][perm.key];
    if (next && perm.risky) setPending({ role, key: perm.key });
    else setSwitch(role, perm.key, next);
  }

  function resetRole(role) {
    setPending(null);
    setForm((f) => ({
      ...f,
      access: {
        ...f.access,
        [role]: Object.fromEntries(
          catalog.permissions.map((p) => [p.key, catalog.defaults[role].includes(p.key)])
        ),
      },
    }));
  }

  const differs = (role) =>
    catalog.permissions.some(
      (p) => form.access[role][p.key] !== catalog.defaults[role].includes(p.key)
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3.5">
        <div>
          <h2 className="text-base font-bold text-slate-100">Role Permissions Matrix</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Customize what receptionists and trainers can access. Changes take effect immediately on save.
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-emerald-500/25 bg-slate-950/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-100">Owner</span>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              Full Access
            </span>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
            Unrestricted access to every module. Locked to full access so you can never lock yourself out.
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-slate-400">
            <li>Gym settings, GST billing &amp; role matrix</li>
            <li>Staff accounts, CSV imports &amp; exports</li>
            <li>CP rewards, tiers &amp; audit logs</li>
          </ul>
        </div>

        {ROLE_INFO.map(([role, title, sub]) => (
          <div
            key={role}
            className="rounded-xl border border-white/[0.08] bg-slate-950/60 p-4"
          >
            <div className="flex items-baseline justify-between gap-2 border-b border-white/[0.06] pb-2.5">
              <div>
                <p className="text-sm font-bold text-slate-100">{title}</p>
                <p className="text-[11px] text-slate-400">{sub}</p>
              </div>
              {differs(role) && (
                <button
                  type="button"
                  onClick={() => resetRole(role)}
                  className="text-[11px] font-semibold text-slate-400 transition hover:text-emerald-400"
                >
                  Reset defaults
                </button>
              )}
            </div>

            {groups.map((group) => (
              <div key={group} className="mt-3.5">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {group}
                </p>
                <div className="divide-y divide-white/[0.05]">
                  {catalog.permissions
                    .filter((p) => p.group === group)
                    .map((perm) => {
                      const locked =
                        role === "trainer" && (catalog.trainer_locked || []).includes(perm.key);
                      const on = !locked && form.access[role][perm.key];
                      const enforced = ENFORCED.has(perm.key) && !locked;
                      const asking =
                        pending && pending.role === role && pending.key === perm.key;
                      return (
                        <div key={perm.key} className="py-2.5">
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-200">{perm.label}</p>
                              {perm.risky && (
                                <p className="text-[11px] font-medium text-amber-400">
                                  Sensitive permission
                                </p>
                              )}
                              {locked ? (
                                <p className="text-[11px] text-slate-500">
                                  Not available for trainers
                                </p>
                              ) : (
                                !enforced && (
                                  <p className="text-[11px] text-slate-500">
                                    Coming in next update
                                  </p>
                                )
                              )}
                            </div>
                            <Toggle
                              on={on}
                              disabled={!enforced}
                              label={`${title}: ${perm.label}`}
                              onClick={() => flip(role, perm)}
                            />
                          </div>
                          {asking && (
                            <div className="mt-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
                              <p className="flex items-center gap-1.5 font-semibold">
                                <AlertTriangle size={13} className="text-amber-400" />
                                Grant sensitive access?
                              </p>
                              <p className="mt-1 text-[11px] opacity-90">
                                Allow {title.toLowerCase()}s to: {perm.label.toLowerCase()}?
                              </p>
                              <div className="mt-2.5 flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSwitch(role, perm.key, true);
                                    setPending(null);
                                  }}
                                  className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950"
                                >
                                  Yes, Allow
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPending(null)}
                                  className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}

            {role === "trainer" && (
              <p className="mt-3 rounded-xl border border-white/[0.05] bg-slate-900/80 p-2.5 text-[11px] text-slate-400">
                Trainers can only view members explicitly assigned to them on the Staff page.
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function toForm(data) {
  return {
    name: data.name || "",
    address: data.address || "",
    city: data.city || "",
    state: data.state || "",
    contact_phone: data.contact_phone || "",
    gst_number: data.gst_number || "",
    gst_rate: String(Number(data.gst_rate || 0)),
    timings: data.timings || "",
    wa: { ...DEFAULT_WA, ...(data.wa_templates || {}) },
    expiring_days: String(data.expiring_days ?? 7),
    grace_days: String(data.grace_days ?? 0),
    block_on_dues: Boolean(data.block_on_dues),
    auto_wa_enabled: Boolean(data.auto_wa_enabled),
    auto_wa_expired: Boolean(data.auto_wa_expired),
    auto_wa_test_mode: data.auto_wa_test_mode !== false,
    card_checkin_enabled: Boolean(data.card_checkin_enabled),
    access: buildAccess(data),
    catalog: data.permission_catalog,
  };
}

function initials(name) {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
        active
          ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-300"
          : "border-white/10 bg-slate-950/60 text-slate-300 hover:bg-white/[0.06]"
      }`}
    >
      {children}
    </button>
  );
}

function fill(text, values) {
  return text.replace(/\{(\w+)\}/g, (m, k) => (values[k] !== undefined ? values[k] : m));
}

function ReceiptPreview({ form, logo }) {
  const rate = Number(form.gst_rate) || 0;
  const amount = 1500;
  const taxable = Math.round(((amount * 100) / (100 + rate)) * 100) / 100;
  const gst = Math.round((amount - taxable) * 100) / 100;
  const half = Math.round((gst / 2) * 100) / 100;
  const place = [form.address, form.city, form.state].filter(Boolean).join(", ");
  const today = new Date().toLocaleDateString("en-GB").replaceAll("/", "-");

  return (
    <div className="rounded-2xl border border-white/10 bg-white p-5 text-[#0f172a] shadow-2xl">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-widest text-[#94a3b8]">
          Live Receipt Preview
        </p>
        <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
          Sample
        </span>
      </div>
      <div className="flex items-start gap-3 border-b border-[#e2e8f0] pb-3.5">
        {logo ? (
          <img src={logo} alt="" className="h-12 w-12 rounded-xl object-cover" />
        ) : (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#d1fae5] text-sm font-bold text-[#047857]">
            {initials(form.name)}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-base font-bold">{form.name || "Your gym name"}</p>
          {place && <p className="text-xs text-[#475569]">{place}</p>}
          {form.contact_phone && (
            <p className="text-xs text-[#475569]">Phone: {form.contact_phone}</p>
          )}
          {form.gst_number && (
            <p className="font-mono text-xs text-[#475569]">
              GSTIN: {form.gst_number.toUpperCase()}
            </p>
          )}
        </div>
      </div>
      <div className="flex justify-between py-3 text-xs text-[#475569]">
        <span className="font-mono font-semibold">Receipt RC-0001</span>
        <span>{today}</span>
      </div>
      <p className="text-sm font-semibold">Received from Rahul Patil</p>
      <table className="mt-2 w-full text-sm">
        <tbody>
          <tr>
            <td className="py-1 text-[#475569]">Monthly plan (UPI)</td>
            <td className="py-1 text-right font-medium">{formatMoney(amount)}</td>
          </tr>
          {rate > 0 && (
            <>
              <tr>
                <td className="py-1 text-[#475569]">Taxable value</td>
                <td className="py-1 text-right">{formatMoney(taxable)}</td>
              </tr>
              <tr>
                <td className="py-1 text-[#475569]">GST ({rate}%)</td>
                <td className="py-1 text-right">{formatMoney(gst)}</td>
              </tr>
              <tr>
                <td colSpan={2} className="pb-1 text-right text-[11px] text-[#94a3b8]">
                  = CGST {formatMoney(half)} + SGST {formatMoney(gst - half)}
                </td>
              </tr>
            </>
          )}
          <tr className="border-t border-[#e2e8f0]">
            <td className="pt-2.5 font-bold">Amount paid</td>
            <td className="pt-2.5 text-right font-bold">{formatMoney(amount)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-3 text-[11px] text-[#94a3b8]">
        {rate > 0
          ? "Prices are treated as GST-inclusive."
          : "No GST breakdown shown while rate is 0%."}
      </p>
    </div>
  );
}

export default function Settings() {
  const { session, setGymName, setGymLogo } = useAuth();
  const logo = session.gym ? session.gym.logo_url : "";
  const fileRef = useRef(null);

  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [code, setCode] = useState("");
  const [tab, setTab] = useState(0);
  const [customRate, setCustomRate] = useState(false);
  const [copied, setCopied] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [waLog, setWaLog] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api("/gym/")
      .then((data) => {
        if (cancelled) return;
        const next = toForm(data);
        setCode(data.code || "");
        setWaLog(data.wa_log || null);
        setForm(next);
        setSaved(JSON.stringify(next));
        setCustomRate(!RATE_CHIPS.some(([v]) => v === next.gst_rate));
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));
  const dirty = form !== null && JSON.stringify(form) !== saved;

  async function save(event) {
    event.preventDefault();
    if (!dirty) return;
    setError("");
    setNotice("");
    setBusy(true);
    const wa = {};
    Object.keys(DEFAULT_WA).forEach((k) => {
      if (form.wa[k].trim() && form.wa[k].trim() !== DEFAULT_WA[k]) wa[k] = form.wa[k].trim();
    });
    try {
      const data = await api("/gym/", {
        method: "PATCH",
        body: {
          name: form.name.trim(),
          address: form.address.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          contact_phone: form.contact_phone.trim(),
          gst_number: form.gst_number.trim().toUpperCase(),
          gst_rate: form.gst_rate === "" ? "0" : form.gst_rate,
          timings: form.timings.trim(),
          wa_templates: wa,
          expiring_days: Number(form.expiring_days) || 7,
          grace_days: Number(form.grace_days) || 0,
          block_on_dues: form.block_on_dues,
          auto_wa_enabled: form.auto_wa_enabled,
          auto_wa_expired: form.auto_wa_expired,
          auto_wa_test_mode: form.auto_wa_test_mode,
          card_checkin_enabled: form.card_checkin_enabled,
          role_permissions: form.access,
        },
      });
      setGymName(data.name);
      const next = toForm(data);
      setForm(next);
      setSaved(JSON.stringify(next));
      setNotice("All settings saved.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function uploadLogo(e) {
    const chosen = e.target.files[0];
    e.target.value = "";
    if (!chosen) return;
    setLogoBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("logo", chosen);
      const data = await api("/gym/logo/", { method: "POST", body });
      setGymLogo(data.logo_url);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLogoBusy(false);
    }
  }

  async function removeLogo() {
    setLogoBusy(true);
    setError("");
    try {
      const data = await api("/gym/logo/", { method: "DELETE" });
      setGymLogo(data.logo_url);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLogoBusy(false);
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const t = document.createElement("textarea");
      t.value = code;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  // ---- GSTIN checks ----
  const gstin = form ? form.gst_number.trim().toUpperCase() : "";
  const gstStateName = NAME_BY_CODE[gstin.slice(0, 2)];
  const chosenCode = form ? CODE_BY_NAME[form.state.trim().toLowerCase()] : undefined;
  let gstMsg = null;
  if (gstin) {
    if (gstin.length < 15) {
      gstMsg = { tone: "text-slate-400", text: `${gstin.length}/15 characters` };
    } else if (!GST_RE.test(gstin)) {
      gstMsg = { tone: "text-rose-400", text: "This does not look like a valid GSTIN format." };
    } else if (!gstStateName) {
      gstMsg = { tone: "text-rose-400", text: `State code ${gstin.slice(0, 2)} is not a known state.` };
    } else if (chosenCode === gstin.slice(0, 2)) {
      gstMsg = {
        tone: "text-emerald-400",
        text: `Valid format · ${gstin.slice(0, 2)} = ${gstStateName}, matches your state.`,
      };
    } else {
      gstMsg = {
        tone: "text-amber-400",
        text: `GSTIN is registered in ${gstStateName}, but your state is "${form.state || "empty"}".`,
        fix: gstStateName,
      };
    }
  }

  const showPreview = tab < 2 && tab !== 6;
  const waSample = { ...SAMPLE, gym_name: form?.name || "Your Gym" };
  const textarea =
    "w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none";

  return (
    <div className="space-y-5">
      {/* 1. COMPACT COMMAND HEADER */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Gym Settings
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Configure branding, GST receipts, WhatsApp reminders, check-in rules, role access, and hardware
          </p>
        </div>

        {code && (
          <button
            type="button"
            onClick={copyCode}
            title="Copy gym code for instant staff login IDs"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/85 px-3.5 py-2 text-xs transition hover:border-emerald-500/40"
          >
            <span className="text-slate-400">Gym code</span>
            <b className="font-mono text-slate-100">{code}</b>
            {copied ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                <Check size={13} /> Copied
              </span>
            ) : (
              <Copy size={13} className="text-slate-400" />
            )}
          </button>
        )}
      </header>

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
            <CheckCircle2 size={14} className="text-emerald-400" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice("")} className="p-1 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {form === null ? (
        !error && <div className="skeleton h-72 rounded-2xl" />
      ) : (
        <form onSubmit={save} className="space-y-5">
          {/* 2. PILL TAB NAVIGATION */}
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/[0.08] bg-slate-900/85 p-1.5">
            {TABS.map(({ label, Icon }, i) => {
              const active = tab === i;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setTab(i)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? "bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/20"
                      : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                  }`}
                >
                  <Icon size={14} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* 3. TAB CONTENT AREA */}
          <div className={`grid gap-6 ${showPreview ? "lg:grid-cols-5" : ""}`}>
            <div
              className={`space-y-5 rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5 sm:p-6 ${
                showPreview ? "lg:col-span-3" : ""
              }`}
            >
              {tab === 0 && (
                <>
                  <div className="border-b border-white/[0.06] pb-3">
                    <h2 className="text-base font-bold text-slate-100">Gym Identity &amp; Receipt Header</h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      These details appear on member receipts, passes, and WhatsApp messages.
                    </p>
                  </div>

                  <div className="flex items-end gap-4">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-slate-950">
                      {logo ? (
                        <img src={logo} alt="Gym logo" className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-base font-bold text-emerald-400">
                          {initials(form.name)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <Field label="Gym Name" required value={form.name} onChange={set("name")} />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      disabled={logoBusy}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08] disabled:opacity-50"
                    >
                      <ImagePlus size={14} className="text-emerald-400" />
                      {logoBusy ? "Uploading..." : logo ? "Change Logo" : "Upload Logo"}
                    </button>
                    {logo && (
                      <button
                        type="button"
                        onClick={removeLogo}
                        disabled={logoBusy}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-rose-400"
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    )}
                    <span className="text-[11px] text-slate-500">
                      PNG, JPG or WebP up to 1 MB · Saves immediately
                    </span>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={uploadLogo}
                      className="hidden"
                    />
                  </div>

                  <Field label="Street Address" value={form.address} onChange={set("address")} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="City" value={form.city} onChange={set("city")} />
                    <div>
                      <Field
                        label="State"
                        value={form.state}
                        onChange={set("state")}
                        list="state-list"
                        autoComplete="off"
                      />
                      <datalist id="state-list">
                        {STATES.map(([, n]) => (
                          <option key={n} value={n} />
                        ))}
                      </datalist>
                      {form.state && chosenCode === undefined && (
                        <p className="mt-1 text-[11px] text-amber-400">
                          Select a valid Indian state from the list for GSTIN matching.
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      label="Contact Phone"
                      value={form.contact_phone}
                      onChange={set("contact_phone")}
                    />
                    <Field
                      label="Opening Hours (e.g. Mon–Sat 5 AM – 10 PM)"
                      value={form.timings}
                      onChange={set("timings")}
                    />
                  </div>
                </>
              )}

              {tab === 1 && (
                <>
                  <div className="border-b border-white/[0.06] pb-3">
                    <h2 className="text-base font-bold text-slate-100">Tax &amp; Receipt Configuration</h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Configure GSTIN and inclusive tax breakdown on generated payment receipts.
                    </p>
                  </div>

                  <div>
                    <Field
                      label="GSTIN (Optional)"
                      value={form.gst_number}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, gst_number: e.target.value.toUpperCase() }))
                      }
                      maxLength={15}
                      placeholder="e.g. 27ABCDE1234F1Z5"
                    />
                    {gstMsg && (
                      <p className={`mt-1.5 text-xs ${gstMsg.tone}`}>
                        {gstMsg.text}
                        {gstMsg.fix && (
                          <button
                            type="button"
                            onClick={() => setForm((f) => ({ ...f, state: gstMsg.fix }))}
                            className="ml-2 font-semibold underline"
                          >
                            Set state to {gstMsg.fix}
                          </button>
                        )}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-300">GST Rate</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {RATE_CHIPS.map(([v, label]) => (
                        <Chip
                          key={v}
                          active={!customRate && form.gst_rate === v}
                          onClick={() => {
                            setCustomRate(false);
                            setForm((f) => ({ ...f, gst_rate: v }));
                          }}
                        >
                          {label}
                        </Chip>
                      ))}
                      <Chip active={customRate} onClick={() => setCustomRate(true)}>
                        Custom
                      </Chip>
                      {customRate && (
                        <input
                          type="number"
                          min="0"
                          max="40"
                          step="0.01"
                          value={form.gst_rate}
                          onChange={set("gst_rate")}
                          className="w-24 rounded-xl border border-white/10 bg-slate-950/80 px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                        />
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-400">
                      18% is the standard rate for gym and fitness services. Plan prices are treated as GST-inclusive, splitting tax into CGST + SGST on receipts.
                    </p>
                  </div>

                  <div className="rounded-xl border border-white/[0.06] bg-slate-950/60 p-3.5 text-xs text-slate-400">
                    Members pay in person at your gym, so GST splits equally into{" "}
                    <strong className="text-slate-200">CGST + SGST</strong> (50% each).
                  </div>
                </>
              )}

              {tab === 2 && (
                <>
                  <div className="border-b border-white/[0.06] pb-3">
                    <h2 className="text-base font-bold text-slate-100">WhatsApp Message Templates</h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Customize default reminder wording. Click any variable chip to insert it into your message.
                    </p>
                  </div>

                  {Object.keys(DEFAULT_WA).map((key) => (
                    <div
                      key={key}
                      className="space-y-2 rounded-xl border border-white/[0.06] bg-slate-950/50 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-slate-200">{WA_LABELS[key]}</p>
                        {form.wa[key] !== DEFAULT_WA[key] && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                wa: { ...f.wa, [key]: DEFAULT_WA[key] },
                              }))
                            }
                            className="text-[11px] font-semibold text-slate-400 hover:text-emerald-400"
                          >
                            Reset default
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        maxLength={500}
                        className={textarea}
                        value={form.wa[key]}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            wa: { ...f.wa, [key]: e.target.value },
                          }))
                        }
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {PLACEHOLDERS.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                wa: { ...f.wa, [key]: `${f.wa[key]} {${p}}`.trim() },
                              }))
                            }
                            className="rounded-md border border-white/[0.07] bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300"
                          >
                            {`{${p}}`}
                          </button>
                        ))}
                      </div>
                      <p className="rounded-lg border border-white/[0.05] bg-slate-900/70 p-2.5 text-xs text-slate-300">
                        <span className="mr-1.5 text-[10px] font-bold uppercase text-emerald-400">
                          Preview:
                        </span>
                        {fill(form.wa[key], waSample)}
                      </p>
                    </div>
                  ))}
                  <AutoWhatsappCard form={form} setForm={setForm} />
                  <WhatsappLogCard log={waLog} />
                </>
              )}

              {tab === 3 && (
                <>
                  <div className="border-b border-white/[0.06] pb-3">
                    <h2 className="text-base font-bold text-slate-100">Check-in &amp; Renewal Thresholds</h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Control grace-period check-in overrides and expiration warning windows.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="“Expiring Soon” Window (Days)"
                      type="number"
                      min="1"
                      max="30"
                      value={form.expiring_days}
                      onChange={set("expiring_days")}
                    />
                    <Field
                      label="Post-Expiry Grace Period (Days)"
                      type="number"
                      min="0"
                      max="30"
                      value={form.grace_days}
                      onChange={set("grace_days")}
                    />
                  </div>

                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-semibold text-slate-300">
                      When a member with pending dues checks in
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Chip
                        active={!form.block_on_dues}
                        onClick={() => setForm((f) => ({ ...f, block_on_dues: false }))}
                      >
                        Allow with pending due warning
                      </Chip>
                      <Chip
                        active={form.block_on_dues}
                        onClick={() => setForm((f) => ({ ...f, block_on_dues: true }))}
                      >
                        Block until dues are cleared
                      </Chip>
                    </div>
                  </div>
                </>
              )}

              {tab === 4 && form.catalog && <AccessPanel form={form} setForm={setForm} />}
              {tab === 5 && <DevicesPanel form={form} setForm={setForm} />}
              {tab === 6 && (
                <ScheduleSettings form={form} setForm={setForm} />
              )}
{tab === 6 && (
             <div className="lg:col-span-3">
               <OrganizationBranchesPanel />
             </div>
           )}
           {tab === 7 && (
             <div className="lg:col-span-3">
               <PublicProfileSettings />
             </div>
           )}
         </div>

         {showPreview && tab !== 6 && tab !== 7 && (
              <div className="lg:col-span-2">
                <div className="lg:sticky lg:top-24">
                  <ReceiptPreview form={form} logo={logo} />
                </div>
              </div>
            )}
          </div>

          {/* 4. FLOATING SAVE BAR */}
          <div className="sticky bottom-20 z-20 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/95 px-4 py-3 shadow-xl backdrop-blur md:bottom-4">
            <span
              className={`flex items-center gap-2 text-xs font-medium ${
                dirty ? "text-amber-300" : "text-slate-400"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  dirty ? "animate-pulse bg-amber-400" : "bg-emerald-500/60"
                }`}
              />
              {dirty ? "You have unsaved changes" : "All changes saved"}
            </span>
            <div className="flex items-center gap-2.5">
              {dirty && (
                <button
                  type="button"
                  onClick={() => setForm(JSON.parse(saved))}
                  className="rounded-xl border border-white/10 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5"
                >
                  Discard
                </button>
              )}
              <button
                type="submit"
                disabled={busy || !dirty}
                className="whitespace-nowrap rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-40"
              >
                {busy ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
