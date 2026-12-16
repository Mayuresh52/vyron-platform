import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Flame,
  Gift,
  HelpCircle,
  History,
  Maximize2,
  MessageCircle,
  QrCode,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";
import { formatDate, formatDateTime, formatMoney } from "../format";
import { whatsappLink } from "../whatsapp";
import CameraScanner from "../components/CameraScanner";
import useScannerFocus from "../components/useScannerFocus";
import CardModeToggle from "../components/CardModeToggle";
import CheckInHistory from "../components/CheckInHistory";

const CARD = {
  ok: {
    box: "border-emerald-500/40 bg-emerald-500/[0.08] text-emerald-100",
    badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    iconColor: "text-emerald-400",
    bar: "bg-emerald-400",
    Icon: CheckCircle2,
  },
  warn: {
    box: "border-amber-500/40 bg-amber-500/[0.08] text-amber-100",
    badge: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    iconColor: "text-amber-400",
    bar: "bg-amber-400",
    Icon: TriangleAlert,
  },
  blocked: {
    box: "border-rose-500/40 bg-rose-500/[0.08] text-rose-100",
    badge: "bg-rose-500/20 text-rose-300 border-rose-500/30",
    iconColor: "text-rose-400",
    bar: "bg-rose-400",
    Icon: XCircle,
  },
  error: {
    box: "border-rose-500/40 bg-rose-500/[0.08] text-rose-100",
    badge: "bg-rose-500/20 text-rose-300 border-rose-500/30",
    iconColor: "text-rose-400",
    bar: "bg-rose-400",
    Icon: AlertCircle,
  },
};

const days = (n) => `${n} day${n === 1 ? "" : "s"}`;
const todayKey = () => new Date().toLocaleDateString("en-CA");
const deniedKey = () => `gym-denied-${todayKey()}`;
const FLOOR_MINUTES = 90;
const PASS = /^GM-/i;
const PASS_FULL = /^(GM-)?[0-9a-f]{24}$/i;

function playFeedbackTone(good, enabled) {
  if (!enabled) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = good ? "sine" : "triangle";
    osc.frequency.setValueAtTime(good ? 880 : 210, ctx.currentTime);
    if (good) {
      osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.07);
    }
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (good ? 0.18 : 0.38));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => ctx.close();
    osc.start();
    osc.stop(ctx.currentTime + (good ? 0.18 : 0.38));
  } catch {
    /* AudioContext blocked or unsupported */
  }
}

function readDenied() {
  try {
    return Number(localStorage.getItem(deniedKey()) || 0);
  } catch {
    return 0;
  }
}

function bumpDenied() {
  const next = readDenied() + 1;
  try {
    localStorage.setItem(deniedKey(), String(next));
  } catch {
    /* storage unavailable */
  }
  return next;
}

function initials(name) {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function ago(iso) {
  if (!iso) return "No recent visit";
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h ${mins % 60}m ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

function computePeakWindow(records) {
  if (!Array.isArray(records) || records.length === 0) return null;
  const buckets = {};
  for (const r of records) {
    if (!r.checked_in_at) continue;
    const hr = new Date(r.checked_in_at).getHours();
    buckets[hr] = (buckets[hr] || 0) + 1;
  }
  let bestHour = null;
  let maxCount = 0;
  for (const [hr, count] of Object.entries(buckets)) {
    if (count > maxCount) {
      maxCount = count;
      bestHour = Number(hr);
    }
  }
  if (bestHour === null) return null;
  const fmt = (h) => {
    const suffix = h >= 12 ? "PM" : "AM";
    const twelve = h % 12 === 0 ? 12 : h % 12;
    return `${twelve}${suffix}`;
  };
  return `${fmt(bestHour)}\u2013${fmt((bestHour + 1) % 24)} (${maxCount})`;
}

function getMemberStatus(member, recentList) {
  const sub = member?.current_subscription || null;
  const due = Number(member?.pending_due || 0);
  const checkedToday = Array.isArray(recentList)
    ? recentList.find(
        (r) =>
          (r.member === member.id || r.member_id === member.id) &&
          new Date(r.checked_in_at).toLocaleDateString("en-CA") === todayKey()
      )
    : null;

  if (member?.is_active === false) {
    return {
      code: "inactive",
      label: "Inactive Account",
      tone: "blocked",
      canCheckIn: false,
      needsOverride: false,
      reason: "Member profile is marked inactive. Reactivate profile before check-in.",
    };
  }
  if (checkedToday) {
    return {
      code: "already_checked_in",
      label: "Already Checked In",
      tone: "warn",
      canCheckIn: false,
      needsOverride: false,
      reason: `Checked in ${ago(checkedToday.checked_in_at)} (${formatDateTime(checkedToday.checked_in_at)}).`,
    };
  }
  if (!sub) {
    return {
      code: "no_active_subscription",
      label: "No Active Plan",
      tone: "blocked",
      canCheckIn: false,
      needsOverride: true,
      reason: "No active membership plan found on file.",
    };
  }
  if (sub.status === "upcoming") {
    return {
      code: "plan_upcoming",
      label: `Starts ${formatDate(sub.start_date)}`,
      tone: "warn",
      canCheckIn: false,
      needsOverride: false,
      reason: `${sub.plan_name} starts on ${formatDate(sub.start_date)}.`,
    };
  }
  if (sub.days_left < 0) {
    return {
      code: "plan_expired",
      label: `Expired ${days(-sub.days_left)} ago`,
      tone: "blocked",
      canCheckIn: false,
      needsOverride: false,
      reason: `${sub.plan_name} ended ${days(-sub.days_left)} ago. Renewal required.`,
    };
  }
  if (due > 0) {
    return {
      code: "pending_dues",
      label: `Dues Pending \u00b7 ${formatMoney(due)}`,
      tone: "warn",
      canCheckIn: true,
      needsOverride: false,
      reason: `Active ${sub.plan_name} plan, but ${formatMoney(due)} balance is unpaid.`,
    };
  }
  if (sub.days_left <= 7) {
    return {
      code: "expiring_soon",
      label: sub.days_left === 0 ? "Expires Today" : `Expiring in ${days(sub.days_left)}`,
      tone: "warn",
      canCheckIn: true,
      needsOverride: false,
      reason: `${sub.plan_name} is active and nearing renewal.`,
    };
  }
  return {
    code: "active",
    label: "Active Membership",
    tone: "ok",
    canCheckIn: true,
    needsOverride: false,
    reason: `${sub.plan_name} \u00b7 ${days(sub.days_left)} remaining`,
  };
}

function progressMessage(member, loyalty, gymName) {
  const { cp_balance, ready_tier, next_tier } = loyalty;
  let text = `Hi ${member.full_name}, you now have ${cp_balance} CP at ${gymName}.`;
  if (ready_tier) {
    text += ` Your ${ready_tier.name} coupon (${ready_tier.discount_percent}% off your next renewal) is ready to use!`;
  }
  if (next_tier) {
    const visits = next_tier.visits_needed
      ? ` (about ${next_tier.visits_needed} more check-ins)`
      : "";
    text += ` Only ${next_tier.cp_needed} CP more${visits} to unlock ${next_tier.discount_percent}% off.`;
  }
  return text;
}

function LoyaltyPanel({ outcome, gymName, kiosk }) {
  const { loyalty, claimed, member } = outcome;

  if (claimed) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3.5">
        <span className="rounded-full bg-slate-800/90 px-3 py-1 text-xs font-medium text-slate-300">
          Daily CP already claimed
        </span>
        {typeof member?.cp_balance === "number" && (
          <span className="text-xs text-slate-300">Balance: {member.cp_balance} CP</span>
        )}
      </div>
    );
  }

  if (!loyalty || !loyalty.enabled) return null;

  const { awarded, promo_title, cp_balance, ready_tier, next_tier } = loyalty;
  const percent = next_tier
    ? Math.max(0, Math.min(100, Math.round((cp_balance / next_tier.cp_required) * 100)))
    : 0;
  const link =
    !kiosk && (ready_tier || next_tier)
      ? whatsappLink(member.phone, progressMessage(member, loyalty, gymName))
      : null;

  return (
    <div className="mt-4 space-y-2.5 border-t border-white/10 pt-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {awarded > 0 && (
            <span
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                promo_title ? "bg-amber-500/20 text-amber-300" : "bg-emerald-500/20 text-emerald-300"
              }`}
            >
              <Zap size={13} />
              {promo_title ? `${promo_title}: +${awarded} CP!` : `+${awarded} CP earned`}
            </span>
          )}
          <span className="text-xs font-medium text-slate-300">Balance: {cp_balance} CP</span>
        </div>

        {link && (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
          >
            <MessageCircle size={13} />
            WhatsApp Progress
          </a>
        )}
      </div>

      {ready_tier && (
        <p className="flex items-center gap-2 rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-300">
          <Gift size={14} className="shrink-0" />
          Reward Unlocked: {ready_tier.cp_required} CP ({ready_tier.discount_percent}% Renewal Coupon)
        </p>
      )}

      {next_tier && (
        <div className="space-y-1">
          <div
            className="h-1.5 overflow-hidden rounded-full bg-slate-800"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label="Progress to next reward tier"
          >
            <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${percent}%` }} />
          </div>
          <p className="text-xs text-slate-300">
            {cp_balance} / {next_tier.cp_required} CP {"\u00b7"}{" "}
            {next_tier.visits_needed
              ? `${next_tier.visits_needed} more visit${next_tier.visits_needed === 1 ? "" : "s"}`
              : `${next_tier.cp_needed} CP left`}{" "}
            for {next_tier.discount_percent}% OFF
          </p>
        </div>
      )}
    </div>
  );
}

function TelemetryChip({ icon: Icon, label, value, sub, accent = "text-slate-100", iconBg = "bg-emerald-500/10 text-emerald-400" }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-slate-900/75 px-3.5 py-2.5">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
        <Icon size={16} />
      </div>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium text-slate-400">{label}</p>
        <div className="flex items-baseline gap-1.5">
          <p className={`text-lg font-bold leading-tight tracking-tight ${accent}`}>{value}</p>
          {sub && <span className="truncate text-[11px] text-slate-500">{sub}</span>}
        </div>
      </div>
    </div>
  );
}

export default function CheckIn() {
  const { session } = useAuth();
  const isOwner = session.role === "owner";
  const gymName = session.gym?.name || "our gym";
  const inputRef = useRef(null);
  useScannerFocus(inputRef, true);
  const seen = useRef({});
  const lastScanRef = useRef({ token: "", ts: 0 });

  const [kiosk, setKiosk] = useState(false);
  const [mobileTab, setMobileTab] = useState("desk");
  const [cardMode, setCardMode] = useState(() => {
    try {
      return localStorage.getItem("gym-card-mode") === "1";
    } catch {
      return false;
    }
  });
  const [soundOn, setSoundOn] = useState(() => {
    try {
      return localStorage.getItem("gym-checkin-sound") !== "0";
    } catch {
      return true;
    }
  });
  const [autoResetSec, setAutoResetSec] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("gym-checkin-reset"));
      return Number.isFinite(saved) && saved >= 0 ? saved : 5;
    } catch {
      return 5;
    }
  });
  const [showScannerHelp, setShowScannerHelp] = useState(false);

  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedMember, setSelectedMember] = useState(null);

  const [outcome, setOutcome] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [recent, setRecent] = useState(null);
  const [todayRecords, setTodayRecords] = useState([]);
  const [todayCount, setTodayCount] = useState(null);
  const [denied, setDenied] = useState(readDenied);

  const [recentFilter, setRecentFilter] = useState("");
  const [recentTagFilter, setRecentTagFilter] = useState("all");
  const [confirmId, setConfirmId] = useState(null);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [boxFocused, setBoxFocused] = useState(true);

  const toggleCard = () => {
    setCardMode((on) => {
      const next = !on;
      try {
        localStorage.setItem("gym-card-mode", next ? "1" : "0");
      } catch {
        /* storage unavailable */
      }
      if (next) setCameraOpen(false);
      return next;
    });
    setSelectedMember(null);
    inputRef.current?.focus();
  };

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("gym-checkin-sound", next ? "1" : "0");
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  };

  const cycleResetDelay = () => {
    const options = [0, 4, 6, 10];
    const next = options[(options.indexOf(autoResetSec) + 1) % options.length];
    setAutoResetSec(next);
    try {
      localStorage.setItem("gym-checkin-reset", String(next));
    } catch {
      /* storage unavailable */
    }
  };

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") {
        if (selectedMember) {
          setSelectedMember(null);
          inputRef.current?.focus();
          return;
        }
        if (outcome) {
          setOutcome(null);
          inputRef.current?.focus();
          return;
        }
        if (cameraOpen) {
          setCameraOpen(false);
          inputRef.current?.focus();
        }
        return;
      }
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      inputRef.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selectedMember, outcome, cameraOpen]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 260);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (query.length < 2 || PASS.test(query) || cardMode) {
      setMatches([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const params = new URLSearchParams({ search: query });
    api(`/members/?${params}`)
      .then((result) => {
        if (cancelled) return;
        const list = (result.results || []).slice(0, 8);
        list.forEach((m) => (seen.current[m.id] = m));
        setMatches(list);
        setActiveIndex(0);
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      })
      .finally(() => {
        if (!cancelled) setSearching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query, cardMode]);

  useEffect(() => {
    let cancelled = false;
    api("/attendance/")
      .then((result) => {
        if (!cancelled) setRecent(result.results || []);
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    api(`/attendance/?date=${todayKey()}`)
      .then((result) => {
        if (!cancelled) {
          setTodayCount(result.count ?? (result.results ? result.results.length : 0));
          setTodayRecords(result.results || []);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [reload]);

  useEffect(() => {
    if (!outcome) return;
    const delayMs = kiosk ? 6000 : autoResetSec > 0 ? autoResetSec * 1000 : 0;
    if (!delayMs) return;
    const timer = setTimeout(() => {
      setOutcome(null);
      inputRef.current?.focus();
    }, delayMs);
    return () => clearTimeout(timer);
  }, [kiosk, outcome, autoResetSec]);

  useEffect(
    () => () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    },
    []
  );

  function enterKiosk() {
    setKiosk(true);
    setCameraOpen(false);
    setSelectedMember(null);
    setOutcome(null);
    document.documentElement.requestFullscreen?.().catch(() => {});
  }

  function exitKiosk() {
    setKiosk(false);
    setOutcome(null);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  function lastCheckIn(memberId) {
    return recent?.find((r) => r.member === memberId || r.member_id === memberId);
  }

  function selectMemberForPreview(member) {
    seen.current[member.id] = member;
    setSelectedMember(member);
    setOutcome(null);
    setError("");
    setSearch("");
    setQuery("");
    setMatches([]);
  }

  async function checkIn(member, override = false, token = null, methodLabel = null) {
    if (busyId) return;

    if (token) {
      const now = Date.now();
      if (lastScanRef.current.token === token && now - lastScanRef.current.ts < 1800) {
        return;
      }
      lastScanRef.current = { token, ts: now };
    }

    const detectedMethod =
      methodLabel ||
      (token ? (cardMode ? "RFID Card" : cameraOpen ? "Camera QR" : "Pass Scan") : "Manual Desk");

    setError("");
    setBusyId(member ? member.id : "scan");
    if (member) seen.current[member.id] = member;
    if (token) {
      setSearch("");
      setQuery("");
      setMatches([]);
      setSelectedMember(null);
    }

    try {
      const result = token
        ? await api("/attendance/scan/", { method: "POST", body: { token } })
        : await api("/attendance/", {
            method: "POST",
            body: { member: member.id, override },
          });

      if (token) {
        member = result.member;
        seen.current[member.id] = member;
      }

      const plan = result.membership;
      const loyalty = result.loyalty || null;
      const due = kiosk ? 0 : Number(member.pending_due || 0);
      const checkedAt = result.checked_in_at || new Date().toISOString();

      setSelectedMember(null);

      if (!plan) {
        setOutcome({
          kind: "warn",
          member,
          loyalty,
          method: detectedMethod,
          checkedAt,
          validity: "No active plan",
          title: "Access Granted (Override)",
          detail: "No active plan \u00b7 Entry recorded",
        });
      } else {
        const soon = plan.days_left <= 7;
        const left =
          plan.days_left === 0
            ? "Expires today"
            : soon
              ? `Expires in ${days(plan.days_left)}`
              : `${days(plan.days_left)} remaining`;
        const parts = [`${plan.plan_name}`];
        if (due > 0) parts.push(`${formatMoney(due)} dues pending`);
        parts.push(left);
        const kind = due > 0 || soon ? "warn" : "ok";
        setOutcome({
          kind,
          member,
          loyalty,
          method: detectedMethod,
          checkedAt,
          planName: plan.plan_name,
          validity: left,
          title: kind === "ok" ? "Checked In" : "Checked In \u00b7 Notice",
          detail: parts.join(" \u00b7 "),
        });
      }

      playFeedbackTone(true, soundOn);
      setSearch("");
      setQuery("");
      setMatches([]);
      setReload((n) => n + 1);
    } catch (err) {
      const code = err.data?.code;
      if (code === "unknown_pass") {
        setOutcome({
          kind: "error",
          member: null,
          method: detectedMethod,
          title: "Unrecognized Pass",
          detail: kiosk
            ? "Please see the front desk for assistance."
            : "This QR code or RFID card is not linked to any member in this gym.",
        });
        setDenied(bumpDenied());
        playFeedbackTone(false, soundOn);
        return;
      }

      member = member || err.data?.member || null;
      setSelectedMember(null);

      if (code === "already_checked_in") {
        const earlier = member ? lastCheckIn(member.id) : null;
        setOutcome({
          kind: "warn",
          member,
          claimed: true,
          method: detectedMethod,
          title: "Already Checked In",
          detail: earlier
            ? `Already checked in ${ago(earlier.checked_in_at)} (${formatDateTime(earlier.checked_in_at)})`
            : "Member has already checked in today.",
        });
        playFeedbackTone(false, soundOn);
      } else if (code === "plan_upcoming") {
        setOutcome({
          kind: "warn",
          member,
          method: detectedMethod,
          title: "Plan Not Started Yet",
          detail: err.data?.detail || "This membership starts on a future date.",
        });
        playFeedbackTone(false, soundOn);
      } else if (code === "dues_blocked") {
        setOutcome({
          kind: "blocked",
          member,
          method: detectedMethod,
          title: "Dues Pending",
          hard: false,
          duesBlocked: true,
          detail: kiosk
            ? "Pending balance on file \u00b7 Please see the front desk"
            : err.data?.detail || "Pending dues must be cleared before check-in.",
        });
        setDenied(bumpDenied());
        playFeedbackTone(false, soundOn);
      } else if (code === "no_active_subscription" || code === "plan_expired") {
        const sub = member?.current_subscription;
        const why =
          sub && sub.days_left < 0
            ? `${sub.plan_name} expired ${days(-sub.days_left)} ago`
            : "No active membership plan";
        setOutcome({
          kind: "blocked",
          member,
          method: detectedMethod,
          title: "Check-in Blocked",
          hard: code === "plan_expired",
          detail: kiosk ? `${why} \u00b7 Please see the front desk` : why,
        });
        setDenied(bumpDenied());
        playFeedbackTone(false, soundOn);
      } else {
        setOutcome({
          kind: "error",
          member,
          method: detectedMethod,
          title: code === "card_mode_off" ? "RFID Card Mode Off" : "Check-in Failed",
          detail: err.data?.detail || errorText(err),
        });
        playFeedbackTone(false, soundOn);
      }
    } finally {
      setBusyId(null);
      inputRef.current?.focus();
    }
  }

  async function onInputKeyDown(e) {
    if (matches.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % matches.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + matches.length) % matches.length);
        return;
      }
    }

    if (
      e.key !== "Enter" &&
      !(e.key === "Tab" && /^(GM-)?[0-9a-f]{24}$/i.test(e.currentTarget.value.trim()))
    ) {
      return;
    }

    e.preventDefault();
    const q = search.trim();
    if (q.length < 2 || busyId) return;

    if (PASS.test(q) || PASS_FULL.test(q) || cardMode) {
      checkIn(null, false, q, cardMode ? "RFID Card" : "Pass Scan");
      return;
    }

    if (matches.length > 0) {
      const picked = matches[activeIndex] || matches[0];
      if (kiosk) {
        checkIn(picked, false, null, "Kiosk Search");
      } else {
        selectMemberForPreview(picked);
      }
      return;
    }

    try {
      const params = new URLSearchParams({ search: q });
      const result = await api(`/members/?${params}`);
      const list = result.results || [];
      if (list.length === 1) {
        if (kiosk) checkIn(list[0], false, null, "Kiosk Search");
        else selectMemberForPreview(list[0]);
      } else if (list.length === 0) {
        setOutcome({
          kind: "error",
          member: null,
          title: "Member Not Found",
          detail: `No member matched "${q}".`,
        });
      } else {
        setMatches(list.slice(0, 8));
        setActiveIndex(0);
      }
    } catch (err) {
      setError(errorText(err));
    }
  }

  function admitAnyway(targetMember) {
    const m = targetMember || outcome?.member;
    if (!m) return;
    if (window.confirm(`Admit ${m.full_name} with override? This override will be logged.`)) {
      checkIn(m, true, null, "Manual Override");
    }
  }

  async function removeCheckIn(item) {
    setError("");
    setConfirmId(null);
    try {
      await api(`/attendance/${item.id}/`, { method: "DELETE" });
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    }
  }

  function rowInfo(item) {
    const m = seen.current[item.member ?? item.member_id];
    return {
      sub: item.current_subscription ?? m?.current_subscription ?? null,
      due: Number(item.pending_due ?? m?.pending_due ?? 0),
    };
  }

  const onFloor = useMemo(() => {
    if (!recent) return null;
    return recent.filter(
      (i) => Date.now() - new Date(i.checked_in_at).getTime() < FLOOR_MINUTES * 60000
    ).length;
  }, [recent]);

  const peakWindow = useMemo(() => computePeakWindow(todayRecords), [todayRecords]);

  const filteredRecent = useMemo(() => {
    if (!recent) return null;
    return recent.filter((item) => {
      const q = recentFilter.trim().toLowerCase();
      if (q && !(item.member_name || "").toLowerCase().includes(q)) return false;
      const { sub, due } = rowInfo(item);
      if (recentTagFilter === "override") return Boolean(item.was_override);
      if (recentTagFilter === "attention") {
        return due > 0 || !sub || sub.days_left <= 7;
      }
      return true;
    });
  }, [recent, recentFilter, recentTagFilter]);

  const previewStatus = selectedMember ? getMemberStatus(selectedMember, recent) : null;
  const previewLastVisit = selectedMember ? lastCheckIn(selectedMember.id) : null;
  const card = outcome ? CARD[outcome.kind] : null;
  const isIdle = !cameraOpen && !outcome && !selectedMember && matches.length === 0 && query.length < 2;

  const content = (
    <div className={kiosk ? "mx-auto flex min-h-[calc(100vh-3rem)] max-w-2xl flex-col justify-center space-y-6" : "space-y-5"}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
                {kiosk ? `${gymName} \u00b7 Self Check-In` : "Check-in Desk"}
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                {cardMode ? "RFID Armed" : "Scanner Ready"}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              {kiosk
                ? "Scan your member QR pass or enter your registered name / phone number"
                : "Instant pass verification, RFID tap-in, and front-desk attendance control"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!kiosk && (
            <>
              <button
                type="button"
                onClick={toggleSound}
                title={soundOn ? "Mute scan audio feedback" : "Enable scan audio feedback"}
                aria-label="Toggle scan audio"
                className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                  soundOn
                    ? "border-white/10 bg-slate-900/80 text-slate-200 hover:border-white/20"
                    : "border-white/[0.06] bg-slate-900/40 text-slate-500 hover:text-slate-300"
                }`}
              >
                {soundOn ? <Volume2 size={14} className="text-emerald-400" /> : <VolumeX size={14} />}
                <span className="hidden sm:inline">{soundOn ? "Sound On" : "Muted"}</span>
              </button>

              <button
                type="button"
                onClick={cycleResetDelay}
                title="Auto-reset delay after check-in"
                className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/80 px-2.5 py-2 text-xs font-medium text-slate-300 transition hover:border-white/20 sm:flex"
              >
                <RotateCcw size={13} className="text-slate-400" />
                <span>Reset: {autoResetSec === 0 ? "Off" : `${autoResetSec}s`}</span>
              </button>
            </>
          )}

          {kiosk ? (
            <button
              type="button"
              onClick={exitKiosk}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-rose-400/40 hover:text-rose-300"
            >
              <X size={15} /> Exit Kiosk
            </button>
          ) : (
            <button
              type="button"
              onClick={enterKiosk}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <Maximize2 size={14} /> Kiosk Mode
            </button>
          )}
        </div>
      </header>

      {!kiosk && (
        <section aria-label="Today's attendance summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TelemetryChip
            icon={Users}
            label="Checked In Today"
            value={todayCount ?? "\u2013"}
            accent="text-white"
            iconBg="bg-emerald-500/15 text-emerald-400"
          />
          <TelemetryChip
            icon={Activity}
            label="Currently Inside"
            value={onFloor ?? "\u2013"}
            sub={`~${FLOOR_MINUTES}m window`}
            accent="text-emerald-400"
            iconBg="bg-teal-500/15 text-teal-400"
          />
          <TelemetryChip
            icon={ShieldAlert}
            label="Denied Today"
            value={denied}
            accent={denied > 0 ? "text-rose-400" : "text-slate-200"}
            iconBg={denied > 0 ? "bg-rose-500/15 text-rose-400" : "bg-slate-800 text-slate-400"}
          />
          <TelemetryChip
            icon={Flame}
            label="Peak Window"
            value={peakWindow || "\u2013"}
            sub={!peakWindow ? "Awaiting traffic" : undefined}
            accent="text-amber-300"
            iconBg="bg-amber-500/15 text-amber-400"
          />
        </section>
      )}

      {!kiosk && (
        <div className="flex rounded-xl border border-white/[0.07] bg-slate-900/70 p-1 xl:hidden">
          <button
            type="button"
            onClick={() => setMobileTab("desk")}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
              mobileTab === "desk"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Check-in Workspace
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("activity")}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
              mobileTab === "activity"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Activity & History {recent?.length ? `(${recent.length})` : ""}
          </button>
        </div>
      )}

      <div
        className={
          kiosk
            ? "space-y-5"
            : "grid items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
        }
      >
        <div
          className={`min-w-0 space-y-4 ${
            !kiosk && mobileTab !== "desk" ? "hidden xl:block" : ""
          }`}
        >
          {error && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-200"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError("")}
                className="rounded p-1 text-rose-300 hover:bg-rose-500/20"
              >
                <X size={14} />
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-4 shadow-xl shadow-black/20 sm:p-5">
            {!kiosk && (
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl border border-white/[0.07] bg-slate-950/70 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (cardMode) toggleCard();
                      setCameraOpen(false);
                      inputRef.current?.focus();
                    }}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      !cardMode && !cameraOpen
                        ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <QrCode size={13} />
                    Search & QR Pass
                  </button>

                  <button
                    type="button"
                    onClick={toggleCard}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      cardMode
                        ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <CreditCard size={13} />
                    RFID Reader
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (cardMode) toggleCard();
                      setCameraOpen((o) => !o);
                    }}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      cameraOpen
                        ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Camera size={13} />
                    Camera QR
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                      boxFocused ? "text-emerald-400" : "text-amber-400"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        boxFocused ? "bg-emerald-400" : "bg-amber-400"
                      }`}
                    />
                    {boxFocused ? "Input Focused" : "Click input or press /"}
                  </span>

                  <button
                    type="button"
                    onClick={() => setShowScannerHelp((v) => !v)}
                    aria-label="Scanner setup & troubleshooting"
                    title="Scanner setup & troubleshooting"
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-slate-200"
                  >
                    <HelpCircle size={15} />
                  </button>
                </div>
              </div>
            )}

            {!kiosk && cardMode && (
              <div className="mb-3">
                <CardModeToggle
                  on={cardMode}
                  ready={boxFocused}
                  onToggle={toggleCard}
                />
              </div>
            )}

            {!kiosk && showScannerHelp && (
              <div className="mb-3.5 rounded-xl border border-white/10 bg-slate-950/90 p-3.5 text-xs text-slate-300">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-slate-100">Hardware Scanner & RFID Checklist</p>
                  <button
                    type="button"
                    onClick={() => setShowScannerHelp(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X size={14} />
                  </button>
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-400">
                  <li>USB barcode/QR scanners and RFID readers work as keyboard emulators{"\u2014"}keep this input focused.</li>
                  <li>Configure your scanner suffix to send <kbd className="rounded bg-white/10 px-1 text-slate-200">Enter</kbd> after each scan.</li>
                  <li>If a scan types into another window, click anywhere on this box or press <kbd className="rounded bg-white/10 px-1 text-slate-200">/</kbd>.</li>
                </ul>
              </div>
            )}

            <div className="relative">
              <Search
                size={19}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                ref={inputRef}
                type="search"
                autoFocus
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (selectedMember) setSelectedMember(null);
                }}
                onKeyDown={onInputKeyDown}
                onFocus={() => setBoxFocused(true)}
                onBlur={() => setBoxFocused(false)}
                placeholder={
                  cardMode
                    ? "Tap RFID card on reader now..."
                    : kiosk
                      ? "Scan QR pass or enter your name / phone..."
                      : "Search name, phone, member ID \u2014 or scan QR pass..."
                }
                aria-label="Member search or pass scanner input"
                className={`w-full rounded-xl border bg-slate-950/90 py-3.5 pl-11 text-base text-slate-100 placeholder-slate-500 transition focus:outline-none focus:ring-2 ${
                  cardMode
                    ? "border-emerald-500/50 focus:border-emerald-400 focus:ring-emerald-500/30"
                    : "border-white/10 focus:border-emerald-400/70 focus:ring-emerald-500/25"
                } ${kiosk ? "pr-4 py-4 text-lg" : "pr-24"}`}
              />

              {!kiosk && (
                <div className="absolute inset-y-0 right-2.5 flex items-center gap-1.5">
                  {search && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setQuery("");
                        setMatches([]);
                        inputRef.current?.focus();
                      }}
                      aria-label="Clear search"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-200"
                    >
                      <X size={15} />
                    </button>
                  )}
                  <kbd
                    title="Press / anywhere to focus search"
                    className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-slate-400"
                  >
                    /
                  </kbd>
                  <button
                    type="button"
                    onClick={() => setCameraOpen((open) => !open)}
                    title="Toggle camera QR scanner"
                    aria-label="Toggle camera QR scanner"
                    aria-pressed={cameraOpen}
                    className={`rounded-lg p-2 transition hover:bg-white/10 ${
                      cameraOpen ? "bg-emerald-500/20 text-emerald-400" : "text-slate-300"
                    }`}
                  >
                    <Camera size={17} />
                  </button>
                </div>
              )}
            </div>

            {!kiosk && cameraOpen && (
              <div className="mt-3.5 overflow-hidden rounded-xl border border-white/10 bg-slate-950 p-3">
                <CameraScanner
                  onCode={(code) => checkIn(null, false, code, "Camera QR")}
                  onClose={() => setCameraOpen(false)}
                />
              </div>
            )}

            {!cardMode && query.length >= 2 && !PASS.test(query) && (
              <div className="mt-3">
                {searching ? (
                  <div className="rounded-xl border border-white/[0.06] bg-slate-950/60 px-4 py-3 text-xs text-slate-400">
                    Searching members...
                  </div>
                ) : matches.length === 0 ? (
                  <div className="rounded-xl border border-white/[0.06] bg-slate-950/60 px-4 py-4 text-center text-xs text-slate-400">
                    No members match <span className="font-semibold text-slate-200">&ldquo;{query}&rdquo;</span>.
                  </div>
                ) : (
                  <ul
                    role="listbox"
                    aria-label="Matching members"
                    className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/10 bg-slate-950/90"
                  >
                    {matches.map((member, idx) => {
                      const status = getMemberStatus(member, recent);
                      const isHighlighted = idx === activeIndex;
                      return (
                        <li
                          key={member.id}
                          role="option"
                          aria-selected={isHighlighted}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() =>
                            kiosk
                              ? checkIn(member, false, null, "Kiosk Search")
                              : selectMemberForPreview(member)
                          }
                          className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 transition ${
                            isHighlighted ? "bg-emerald-500/10" : "hover:bg-white/[0.03]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {member.photo ? (
                              <img
                                src={member.photo}
                                alt={member.full_name}
                                className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/10"
                              />
                            ) : (
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-emerald-300 ring-1 ring-white/10">
                                {initials(member.full_name)}
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="truncate text-sm font-semibold text-slate-100">
                                  {member.full_name}
                                </p>
                                <span className="text-[11px] text-slate-500">
                                  #{member.member_code || member.id}
                                </span>
                              </div>
                              <p className="truncate text-xs text-slate-400">
                                {member.phone || "No phone"} {"\u00b7"}{" "}
                                {member.current_subscription?.plan_name || "No plan"}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={`hidden rounded-full px-2 py-0.5 text-[11px] font-medium sm:inline-block ${
                                status.tone === "ok"
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : status.tone === "warn"
                                    ? "bg-amber-500/15 text-amber-300"
                                    : "bg-rose-500/15 text-rose-300"
                              }`}
                            >
                              {status.label}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (kiosk || status.canCheckIn) {
                                  checkIn(member, false, null, "Manual Desk");
                                } else {
                                  selectMemberForPreview(member);
                                }
                              }}
                              disabled={busyId === member.id}
                              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                            >
                              {busyId === member.id ? "..." : kiosk ? "Check In" : "Select"}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {selectedMember && previewStatus && !kiosk && (
              <div className="mt-4 rounded-xl border border-white/10 bg-slate-950/90 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    {selectedMember.photo ? (
                      <img
                        src={selectedMember.photo}
                        alt={selectedMember.full_name}
                        className="h-12 w-12 rounded-full object-cover ring-2 ring-emerald-500/30"
                      />
                    ) : (
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-sm font-bold text-emerald-300 ring-1 ring-emerald-500/30">
                        {initials(selectedMember.full_name)}
                      </span>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-white">
                          {selectedMember.full_name}
                        </h3>
                        <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
                          ID #{selectedMember.member_code || selectedMember.id}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {selectedMember.phone || "No phone on file"}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMember(null);
                      inputRef.current?.focus();
                    }}
                    aria-label="Close member preview"
                    className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="mt-3.5 grid grid-cols-2 gap-2.5 rounded-xl border border-white/[0.06] bg-slate-900/70 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-[11px] text-slate-400">Plan</span>
                    <p className="mt-0.5 font-semibold text-slate-100">
                      {selectedMember.current_subscription?.plan_name || "None"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400">Validity / Expiry</span>
                    <p className="mt-0.5 font-semibold text-slate-100">
                      {selectedMember.current_subscription
                        ? selectedMember.current_subscription.status === "upcoming"
                          ? `Starts ${formatDate(selectedMember.current_subscription.start_date)}`
                          : selectedMember.current_subscription.days_left >= 0
                            ? `${days(selectedMember.current_subscription.days_left)} left`
                            : `Expired (${days(-selectedMember.current_subscription.days_left)} ago)`
                        : "\u2013"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400">Last Check-in</span>
                    <p className="mt-0.5 font-semibold text-slate-100">
                      {previewLastVisit ? ago(previewLastVisit.checked_in_at) : "First / N/A"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400">Pending Dues</span>
                    <p
                      className={`mt-0.5 font-semibold ${
                        Number(selectedMember.pending_due || 0) > 0
                          ? "text-amber-400"
                          : "text-emerald-400"
                      }`}
                    >
                      {Number(selectedMember.pending_due || 0) > 0
                        ? formatMoney(selectedMember.pending_due)
                        : "Clear"}
                    </p>
                  </div>
                </div>

                <div
                  className={`mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                    previewStatus.tone === "ok"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                      : previewStatus.tone === "warn"
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                        : "border-rose-500/30 bg-rose-500/10 text-rose-200"
                  }`}
                >
                  <div>
                    <p className="font-semibold">{previewStatus.label}</p>
                    <p className="opacity-85">{previewStatus.reason}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/members/${selectedMember.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 font-medium text-slate-200 transition hover:bg-white/10"
                    >
                      Profile <ArrowUpRight size={13} />
                    </Link>

                    {(previewStatus.code === "plan_expired" ||
                      previewStatus.code === "no_active_subscription") && (
                      <Link
                        to={`/members/${selectedMember.id}?renew=1`}
                        className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 transition hover:bg-emerald-400"
                      >
                        Renew Plan
                      </Link>
                    )}

                    {previewStatus.needsOverride && (
                      <button
                        type="button"
                        onClick={() => admitAnyway(selectedMember)}
                        className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 font-semibold text-rose-200 transition hover:bg-rose-500/25"
                      >
                        Admit Anyway
                      </button>
                    )}

                    {previewStatus.canCheckIn && (
                      <button
                        type="button"
                        onClick={() => checkIn(selectedMember, false, null, "Manual Desk")}
                        disabled={busyId === selectedMember.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 font-bold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <UserCheck size={14} />
                        {busyId === selectedMember.id ? "Checking in..." : "Confirm Check In"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {outcome && card && (
              <div
                role="status"
                aria-live="polite"
                className={`relative mt-4 overflow-hidden rounded-xl border p-4 sm:p-5 ${card.box}`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setOutcome(null);
                    inputRef.current?.focus();
                  }}
                  aria-label="Dismiss result"
                  className="absolute right-3 top-3 rounded-lg p-1.5 opacity-70 transition hover:bg-white/10 hover:opacity-100"
                >
                  <X size={16} />
                </button>

                <div className="flex flex-wrap items-start justify-between gap-4 pr-7">
                  <div className="flex items-start gap-3.5">
                    {outcome.member?.photo ? (
                      <img
                        src={outcome.member.photo}
                        alt={outcome.member.full_name}
                        className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-white/20"
                      />
                    ) : (
                      <div className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/25 ${card.iconColor}`}>
                        <card.Icon size={26} />
                      </div>
                    )}

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${card.badge}`}>
                          {outcome.title}
                        </span>
                        {outcome.method && (
                          <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                            via {outcome.method}
                          </span>
                        )}
                        {outcome.checkedAt && (
                          <span className="text-[11px] text-slate-300/80">
                            {formatDateTime(outcome.checkedAt)}
                          </span>
                        )}
                      </div>

                      {outcome.member && (
                        <p className="mt-1 text-lg font-bold tracking-tight text-white">
                          {outcome.member.full_name}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs sm:text-sm opacity-90">{outcome.detail}</p>
                    </div>
                  </div>

                  {outcome.kind === "blocked" && outcome.member && !kiosk && (
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={
                          outcome.duesBlocked
                            ? `/members/${outcome.member.id}?pay=1`
                            : `/members/${outcome.member.id}?renew=1`
                        }
                        className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                      >
                        {outcome.duesBlocked ? "Collect Dues" : "Renew Now"}
                      </Link>
                      {!outcome.hard && (
                        <button
                          type="button"
                          onClick={() => admitAnyway(outcome.member)}
                          className="rounded-xl border border-rose-400/50 px-3 py-2 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20"
                        >
                          Admit Anyway
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <LoyaltyPanel outcome={outcome} gymName={gymName} kiosk={kiosk} />

                {(kiosk || autoResetSec > 0) && (
                  <div className="mt-3.5 flex items-center justify-between text-[11px] opacity-70">
                    <span>Ready for next scan immediately {"\u00b7"} Auto-clears in {kiosk ? 6 : autoResetSec}s</span>
                    <span>Press Esc to clear</span>
                  </div>
                )}
              </div>
            )}

            {isIdle && (
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.05] bg-slate-950/50 px-3.5 py-2.5 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <Sparkles size={14} className="shrink-0 text-emerald-400" />
                  <span>
                    {cardMode
                      ? "RFID listener armed \u2014 tap any registered card to log attendance."
                      : "Scan a member QR pass or type at least 2 characters to search."}
                  </span>
                </div>
                {!kiosk && (
                  <div className="flex items-center gap-3 text-[11px] text-slate-500">
                    <span>
                      <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 text-slate-300">{"\u2191\u2193"}</kbd> Navigate
                    </span>
                    <span>
                      <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 text-slate-300">Enter</kbd> Select
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {!kiosk && (
          <aside
            className={`min-w-0 space-y-5 rounded-2xl border border-white/[0.08] bg-slate-900/75 p-4 sm:p-5 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto ${
              mobileTab !== "activity" ? "hidden xl:block" : ""
            }`}
          >
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock size={14} className="text-emerald-400" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Recent Check-ins
                  </h2>
                </div>

                <div className="flex items-center gap-1 rounded-lg border border-white/[0.06] bg-slate-950/70 p-0.5 text-[11px]">
                  {[
                    { id: "all", label: "All" },
                    { id: "attention", label: "Dues / Expiring" },
                    { id: "override", label: "Overrides" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setRecentTagFilter(tab.id)}
                      className={`rounded-md px-2 py-0.5 font-medium transition ${
                        recentTagFilter === tab.id
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {recent && recent.length > 3 && (
                <div className="relative">
                  <Search
                    size={13}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                  />
                  <input
                    type="text"
                    value={recentFilter}
                    onChange={(e) => setRecentFilter(e.target.value)}
                    placeholder="Filter recent activity by name..."
                    className="w-full rounded-lg border border-white/[0.07] bg-slate-950/70 py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 focus:border-emerald-500/40 focus:outline-none"
                  />
                </div>
              )}

              {filteredRecent === null ? (
                <div className="space-y-2 py-2">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-12 animate-pulse rounded-xl bg-white/[0.04]" />
                  ))}
                </div>
              ) : filteredRecent.length === 0 ? (
                <div className="rounded-xl border border-white/[0.05] bg-slate-950/50 px-4 py-6 text-center text-xs text-slate-400">
                  {recent?.length === 0
                    ? "No check-ins recorded yet today."
                    : "No recent check-ins match your filter."}
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.06]">
                  {filteredRecent.map((item) => {
                    const { sub, due } = rowInfo(item);
                    const memberId = item.member ?? item.member_id;
                    const tag = !sub
                      ? null
                      : sub.days_left < 0
                        ? { text: "Expired", cls: "bg-rose-500/15 text-rose-300" }
                        : sub.days_left <= 7
                          ? {
                              text: `${sub.plan_name} \u00b7 ${days(sub.days_left)} left`,
                              cls: "bg-amber-500/15 text-amber-300",
                            }
                          : { text: sub.plan_name, cls: "bg-emerald-500/15 text-emerald-300" };

                    return (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2.5 py-2.5 first:pt-1 last:pb-1"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-bold text-slate-200 ring-1 ring-white/10">
                            {initials(item.member_name)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {memberId ? (
                                <Link
                                  to={`/members/${memberId}`}
                                  className="truncate text-sm font-medium text-slate-100 transition hover:text-emerald-400"
                                >
                                  {item.member_name}
                                </Link>
                              ) : (
                                <p className="truncate text-sm font-medium text-slate-100">
                                  {item.member_name}
                                </p>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400">
                              {formatDateTime(item.checked_in_at)}
                              {item.method ? ` \u00b7 ${item.method}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                          {tag && (
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${tag.cls}`}>
                              {tag.text}
                            </span>
                          )}
                          {due > 0 && (
                            <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                              {formatMoney(due)} due
                            </span>
                          )}
                          {item.was_override && (
                            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                              Override
                            </span>
                          )}
                          {isOwner &&
                            (confirmId === item.id ? (
                              <span className="flex items-center gap-1 rounded-lg bg-rose-500/10 px-1.5 py-0.5 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => removeCheckIn(item)}
                                  className="font-bold text-rose-300 hover:underline"
                                >
                                  Confirm
                                </button>
                                <span className="text-slate-600">/</span>
                                <button
                                  type="button"
                                  onClick={() => setConfirmId(null)}
                                  className="text-slate-400 hover:text-slate-200"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmId(item.id)}
                                title="Undo check-in and revert earned CP"
                                aria-label={`Undo check-in for ${item.member_name}`}
                                className="rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-300"
                              >
                                Undo
                              </button>
                            ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="border-t border-white/[0.07] pt-4">
              <div className="mb-2 flex items-center gap-2">
                <History size={14} className="text-slate-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Attendance Log
                </span>
              </div>
              <CheckInHistory />
            </section>
          </aside>
        )}
      </div>
    </div>
  );

  return kiosk ? (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#0b1120] p-6">{content}</div>
  ) : (
    content
  );
}