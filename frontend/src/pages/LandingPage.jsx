import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  CreditCard,
  Database,
  Dumbbell,
  Flame,
  Gift,
  IndianRupee,
  Layers,
  Lock,
  Mail,
  Menu,
  MessageCircle,
  MessageSquarePlus,
  Phone,
  QrCode,
  Search,
  Send,
  Sparkles,
  Trophy,
  UserPlus,
  X,
  Zap,
} from "lucide-react";
import LandingPreviewTabs from "../components/LandingPreviewTabs";

const WHATSAPP_NUMBER = "919822189548";
const DISPLAY_PHONE = "+91 98221 89548";
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  "Hi Mayuresh, I'd like to explore VYRON Gym Management SaaS."
)}`;
const PRICING_WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  "Hi Mayuresh, please share monthly subscription pricing details for VYRON."
)}`;
const CONTACT_EMAIL = "mayureshchilka42@gmail.com";
const INSTAGRAM_URL = "";

/* Viewport reveal hook respecting prefers-reduced-motion */
function useInView(threshold = 0.14) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setInView(true);
      return undefined;
    }
    const el = ref.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          obs.disconnect();
        }
      },
      { threshold }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);

  return [ref, inView];
}

function Reveal({ children, className = "", delay = 0 }) {
  const [ref, inView] = useInView(0.12);
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-out ${
        inView ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
      } ${className}`}
    >
      {children}
    </div>
  );
}

/* Smooth animated counter for illustrative dashboard KPIs */
function AnimatedNumber({ target, prefix = "", suffix = "", active = true }) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    if (!active) return undefined;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setVal(target);
      return undefined;
    }
    let frame;
    const duration = 900;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(target * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, active]);

  return (
    <span className="tabular-nums">
      {prefix}
      {val.toLocaleString("en-IN")}
      {suffix}
    </span>
  );
}

function VyronLogo({ className = "h-9 w-9" }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="11"
        fill="#091312"
        stroke="#10B981"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      <path d="M11 12.5L20 28.5L29 12.5H24.2L20 20.5L15.8 12.5H11Z" fill="#34D399" />
      <path d="M17.5 11.5L20 16L22.5 11.5H17.5Z" fill="#A7F3D0" />
    </svg>
  );
}

/* 7-Tier Rank Crest Visuals */
const RANK_TIERS = [
  { key: "bronze", name: "Bronze", cp: 600, level: 1, primary: "#D97706", secondary: "#78350F", glow: "border-amber-600/35 bg-amber-950/20" },
  { key: "silver", name: "Silver", cp: 1000, level: 2, primary: "#CBD5E1", secondary: "#475569", glow: "border-slate-400/35 bg-slate-900/60" },
  { key: "gold", name: "Gold", cp: 1500, level: 3, primary: "#FACC15", secondary: "#A16207", glow: "border-yellow-400/40 bg-yellow-950/20" },
  { key: "platinum", name: "Platinum", cp: 2200, level: 4, primary: "#2DD4BF", secondary: "#0F766E", glow: "border-teal-400/40 bg-teal-950/20" },
  { key: "diamond", name: "Diamond", cp: 3000, level: 5, primary: "#38BDF8", secondary: "#0369A1", glow: "border-sky-400/40 bg-sky-950/25" },
  { key: "heroic", name: "Heroic", cp: 4500, level: 6, primary: "#FB7185", secondary: "#9F1239", glow: "border-rose-400/45 bg-rose-950/25" },
  { key: "grandmaster", name: "Grandmaster", cp: 7000, level: 7, primary: "#34D399", secondary: "#047857", glow: "border-emerald-400/55 bg-emerald-950/30 shadow-[0_0_24px_-6px_rgba(16,185,129,0.4)]" },
];

function RankCrest({ tier, size = 48 }) {
  const gradId = `crest_${tier.key}_${size}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={tier.primary} />
          <stop offset="100%" stopColor={tier.secondary} />
        </linearGradient>
      </defs>
      {/* Outer Shield */}
      <path
        d="M32 4L54 14V31C54 45.2 44.6 55.6 32 60C19.4 55.6 10 45.2 10 31V14L32 4Z"
        fill={`url(#${gradId})`}
        fillOpacity="0.22"
        stroke={`url(#${gradId})`}
        strokeWidth="2.5"
      />
      {/* Inner Faceted Emblem */}
      <polygon
        points="32,14 45,23 41,41 32,49 23,41 19,23"
        fill={`url(#${gradId})`}
        fillOpacity="0.88"
      />
      {/* Center Highlight Chevron */}
      <path
        d="M25 27L32 35L39 27"
        stroke="#05080E"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {tier.level >= 5 && (
        <circle cx="32" cy="11" r="2.5" fill={tier.primary} />
      )}
    </svg>
  );
}

const LEADERBOARD_DEMO = [
  {
    pos: 1,
    medal: "🥇",
    name: "Rohan Deshmukh",
    tier: RANK_TIERS[5],
    earned: 4820,
    balance: 1320,
    nextName: "Grandmaster",
    remaining: 2180,
    pct: 84,
    rowStyle: "border-yellow-400/35 bg-yellow-400/[0.06]",
    numStyle: "bg-yellow-400 text-slate-950",
  },
  {
    pos: 2,
    medal: "🥈",
    name: "Sneha Kulkarni",
    tier: RANK_TIERS[4],
    earned: 3410,
    balance: 910,
    nextName: "Heroic",
    remaining: 1090,
    pct: 72,
    rowStyle: "border-slate-300/30 bg-slate-300/[0.05]",
    numStyle: "bg-slate-300 text-slate-950",
  },
  {
    pos: 3,
    medal: "🥉",
    name: "Vikram Shinde",
    tier: RANK_TIERS[3],
    earned: 2490,
    balance: 690,
    nextName: "Diamond",
    remaining: 510,
    pct: 64,
    rowStyle: "border-amber-600/35 bg-amber-600/[0.06]",
    numStyle: "bg-amber-600 text-white",
  },
];

const ANALYTICS_DATA = {
  "7d": {
    label: "Last 7 Days",
    revenue: 48500,
    prevRevenue: 42000,
    revenueSeries: [5200, 6800, 6100, 7400, 8100, 8600, 6300],
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    checkins: [108, 122, 117, 131, 138, 129, 84],
    peakHour: "6:30 AM – 8:30 AM",
    dist: { active: 318, expired: 34, upcoming: 19, noPlan: 12 },
    payments: { upi: 72, cash: 20, bank: 8 },
    growth: { newMembers: 14, renewals: 23, collectionRate: "96%", dues: "₹8,500" },
  },
  "30d": {
    label: "Last 30 Days",
    revenue: 194000,
    prevRevenue: 168500,
    revenueSeries: [38000, 44000, 51000, 61000],
    labels: ["Wk 1", "Wk 2", "Wk 3", "Wk 4"],
    checkins: [104, 118, 112, 128, 134, 121, 79],
    peakHour: "6:00 AM – 8:30 AM",
    dist: { active: 326, expired: 31, upcoming: 22, noPlan: 11 },
    payments: { upi: 68, cash: 22, bank: 10 },
    growth: { newMembers: 46, renewals: 78, collectionRate: "95%", dues: "₹11,200" },
  },
  "3m": {
    label: "Last 3 Months",
    revenue: 562000,
    prevRevenue: 490000,
    revenueSeries: [168000, 189000, 205000],
    labels: ["Month 1", "Month 2", "Month 3"],
    checkins: [110, 122, 119, 132, 139, 126, 84],
    peakHour: "6:00 PM – 8:30 PM",
    dist: { active: 348, expired: 27, upcoming: 25, noPlan: 9 },
    payments: { upi: 71, cash: 19, bank: 10 },
    growth: { newMembers: 128, renewals: 214, collectionRate: "96%", dues: "₹9,800" },
  },
  "1y": {
    label: "Last 12 Months",
    revenue: 2240000,
    prevRevenue: 1840000,
    revenueSeries: [155000, 172000, 184000, 196000, 210000, 228000],
    labels: ["Q1", "Q2", "Q3", "Q4", "Q5", "Q6"],
    checkins: [115, 126, 124, 138, 145, 132, 88],
    peakHour: "6:00 AM & 6:30 PM",
    dist: { active: 382, expired: 24, upcoming: 28, noPlan: 8 },
    payments: { upi: 73, cash: 17, bank: 10 },
    growth: { newMembers: 490, renewals: 812, collectionRate: "97%", dues: "₹7,500" },
  },
};

const WORKFLOW_NODES = [
  { id: "reg", title: "Gym Registration", hint: "Brand, GSTIN & gym code", icon: Building2 },
  { id: "onboard", title: "Member Onboarding", hint: "Direct or Excel/CSV import", icon: UserPlus },
  { id: "plan", title: "Membership Plan", hint: "Duration, fee & CP bonus", icon: Layers },
  { id: "pay", title: "Payment Recording", hint: "Full/partial + GST receipt", icon: IndianRupee },
  { id: "scan", title: "QR / RFID Check-In", hint: "Sub-second desk scan", icon: QrCode },
  { id: "remind", title: "Renewal Reminders", hint: "WhatsApp due & expiry alerts", icon: MessageCircle },
  { id: "stats", title: "Business Analytics", hint: "Revenue & retention insights", icon: BarChart3 },
];

const FAQS = [
  {
    q: "What is VYRON?",
    a: "VYRON is a dedicated gym management SaaS built for member registrations, plans, QR/RFID check-ins, full and partial payments, GST receipts, WhatsApp reminders, loyalty points, workouts, and role-based staff control.",
  },
  {
    q: "Is VYRON suitable for small gyms?",
    a: "Yes. VYRON runs on any standard laptop, desktop, or smartphone at the front desk—no expensive hardware required.",
  },
  {
    q: "Can I import existing members from Excel or CSV?",
    a: "Yes. Upload .csv or .xlsx files up to 2,000 rows per batch with row-by-row validation preview and a 24-hour undo safety net.",
  },
  {
    q: "Does VYRON support QR and RFID check-ins?",
    a: "Yes. Members get digital QR passes, and you can pair any USB RFID card reader at the desk with duplicate-scan cooldowns.",
  },
  {
    q: "Do I need biometric equipment?",
    a: "No. Biometric machines are not required—QR passes, RFID cards, and quick phone/name lookup work immediately.",
  },
  {
    q: "Can I manage partial payments?",
    a: "Yes. Record partial installments at registration or renewal; VYRON tracks remaining balances on the Pending Dues screen automatically.",
  },
  {
    q: "How do WhatsApp reminders work?",
    a: "Use 1-click pre-filled WhatsApp messages from your desk using customizable templates, or enable optional official WhatsApp Business API automation with dry-run testing.",
  },
  {
    q: "Can I restrict receptionist permissions?",
    a: "Yes. Owners toggle individual permissions for receptionists—such as hiding revenue analytics or restricting payment voids.",
  },
  {
    q: "Can trainers have separate accounts?",
    a: "Yes. Trainers get their own logins scoped strictly to their assigned members and workout builders, with zero financial access.",
  },
  {
    q: "Is my gym data isolated?",
    a: "Yes. Every gym workspace is strictly tenant-isolated so members, receipts, and reports stay private to your gym.",
  },
  {
    q: "What happens if I stop using VYRON?",
    a: "You can export your member directory and payment records to CSV spreadsheets anytime.",
  },
];

export default function LandingPage() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [range, setRange] = useState("30d");
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const [memberSearch, setMemberSearch] = useState("");
  const [partialPaid, setPartialPaid] = useState(2000);
  const [festivalBoost, setFestivalBoost] = useState(false);
  const [selectedTierKey, setSelectedTierKey] = useState("gold");
  const [workflowIdx, setWorkflowIdx] = useState(0);
  const [beforeAfterMode, setBeforeAfterMode] = useState("after");
  const [perms, setPerms] = useState({
    recRevenue: false,
    recCollect: true,
    recVoid: false,
    trWorkouts: true,
    trFinancials: false,
  });
  const [openFaq, setOpenFaq] = useState(0);
  const [showcaseRef, showcaseInView] = useInView(0.15);

  const metrics = ANALYTICS_DATA[range];
  const revMax = Math.max(...metrics.revenueSeries);
  const revMin = Math.min(...metrics.revenueSeries) * 0.85;
  const linePoints = metrics.revenueSeries
    .map((val, i) => {
      const x = (i / Math.max(1, metrics.revenueSeries.length - 1)) * 280 + 10;
      const y = 95 - ((val - revMin) / Math.max(1, revMax - revMin)) * 75;
      return `${x},${y}`;
    })
    .join(" ");

  const totalDist =
    metrics.dist.active + metrics.dist.expired + metrics.dist.upcoming + metrics.dist.noPlan;
  const activePct = Math.round((metrics.dist.active / totalDist) * 100);
  const expiredPct = Math.round((metrics.dist.expired / totalDist) * 100);
  const upcomingPct = Math.round((metrics.dist.upcoming / totalDist) * 100);

  const cpPerVisit = festivalBoost ? 15 : 10;
  const visitsFor500 = Math.ceil(500 / cpPerVisit);
  const activeTierObj = RANK_TIERS.find((t) => t.key === selectedTierKey) || RANK_TIERS[2];

  const demoMembers = [
    { name: "Rahul Patil", phone: "98765 43210", plan: "Quarterly", status: "Active" },
    { name: "Sneha Kulkarni", phone: "98220 11402", plan: "Monthly", status: "Expiring 2d" },
    { name: "Vikram Shinde", phone: "97654 88910", plan: "Annual Pro", status: "Active" },
  ].filter(
    (m) =>
      !memberSearch.trim() ||
      m.name.toLowerCase().includes(memberSearch.toLowerCase()) ||
      m.phone.includes(memberSearch)
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#05080e] pb-16 text-slate-100 selection:bg-emerald-500 selection:text-slate-950 md:pb-0">
      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      {/* Atmospheric Lighting */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-52 left-1/2 h-[560px] w-[1020px] -translate-x-1/2 rounded-full bg-emerald-500/[0.08] blur-[150px]" />
      </div>

      {/* 1. NAVIGATION */}
      <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-[#05080e]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-8">
          <a href="#" className="flex items-center gap-3">
            <VyronLogo />
            <div>
              <span
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className="block text-lg font-extrabold tracking-wider text-white"
              >
                VYRON
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-400">
                Own Your Performance
              </span>
            </div>
          </a>

          <nav className="hidden items-center gap-5 text-xs font-semibold text-slate-400 lg:flex">
            <Link
              to="/explore"
              className="inline-flex items-center gap-1.5 text-emerald-400 transition hover:text-emerald-300"
            >
              <Compass size={14} /> Explore Facilities
            </Link>
            <a href="#showcase" className="transition hover:text-white">
              Live Dashboard
            </a>
            <a href="#analytics" className="transition hover:text-white">
              Analytics
            </a>
            <a href="#rewards" className="transition hover:text-white">
              Rewards &amp; Ranks
            </a>
            <a href="#features" className="transition hover:text-white">
              Features
            </a>
            <a href="#tour" className="transition hover:text-white">
              Product Tour
            </a>
            <a href="#contact" className="transition hover:text-emerald-400">
              Contact
            </a>
            <Link to="/feedback" className="transition hover:text-emerald-400">
              Feedback
            </Link>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              title={`WhatsApp Mayuresh (${DISPLAY_PHONE})`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <MessageCircle size={14} />
              <span>Contact</span>
            </a>
            <Link
              to="/login"
              className="rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
            >
              Start for Free <ArrowRight size={15} />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle menu"
            className="rounded-xl border border-white/10 bg-slate-900/90 p-2 text-slate-300 md:hidden"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {mobileOpen && (
          <div className="space-y-4 border-t border-white/[0.07] bg-[#080c15] px-5 py-5 md:hidden">
            <nav className="flex flex-col space-y-3 text-sm font-medium text-slate-300">
              <Link
                to="/explore"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-2 font-semibold text-emerald-400"
              >
                <Compass size={16} /> Explore Facilities
              </Link>
              <a href="#showcase" onClick={() => setMobileOpen(false)}>
                Live Dashboard
              </a>
              <a href="#analytics" onClick={() => setMobileOpen(false)}>
                Analytics
              </a>
              <a href="#rewards" onClick={() => setMobileOpen(false)}>
                Rewards &amp; Ranks
              </a>
              <a href="#features" onClick={() => setMobileOpen(false)}>
                Features
              </a>
              <a href="#tour" onClick={() => setMobileOpen(false)}>
                Product Tour
              </a>
              <a href="#contact" onClick={() => setMobileOpen(false)}>
                Contact
              </a>
              <Link to="/feedback" onClick={() => setMobileOpen(false)}>
                Feedback
              </Link>
            </nav>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl border border-white/10 py-2.5 text-center text-xs font-semibold text-slate-200"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl bg-emerald-500 py-2.5 text-center text-xs font-bold text-slate-950"
              >
                Start for Free
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* 2. HERO — VISUAL-DOMINANT FIRST IMPRESSION */}
      <section className="pt-12 pb-20 sm:pt-18 sm:pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="mx-auto max-w-4xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-bold text-emerald-300">
              <Sparkles size={13} /> VYRON GYM OPERATING SYSTEM
            </span>

            <h1
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              className="mt-5 text-4xl font-extrabold leading-[1.06] tracking-tight text-white sm:text-6xl lg:text-[66px]"
            >
              YOUR GYM. YOUR RULES.{" "}
              <span className="bg-gradient-to-r from-emerald-300 via-emerald-400 to-teal-300 bg-clip-text text-transparent">
                ZERO CHAOS.
              </span>
            </h1>

            <p className="mx-auto mt-4 max-w-xl text-base text-slate-400 sm:text-lg">
              One powerful platform to manage members, payments, attendance and growth.
            </p>

            {/* Primary, Explore & Direct WhatsApp Contact CTAs */}
            <div className="mt-7 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
              <Link
                to="/register"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-7 py-3.5 text-sm font-bold text-slate-950 shadow-[0_0_40px_-8px_rgba(16,185,129,0.55)] transition hover:bg-emerald-400 sm:w-auto sm:text-base"
              >
                Start for Free <ArrowRight size={17} />
              </Link>
              <Link
                to="/explore"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-7 py-3.5 text-sm font-semibold text-white transition hover:border-white/30 hover:bg-white/[0.06] sm:w-auto sm:text-base"
              >
                <Compass size={17} className="text-emerald-400" /> Explore Facilities
              </Link>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-6 py-3.5 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/20 sm:w-auto sm:text-base"
              >
                <MessageCircle size={17} /> Talk on WhatsApp
              </a>
            </div>
          </div>

          {/* Dominant Live Hero Dashboard Composition */}
          <div className="mx-auto mt-12 max-w-6xl overflow-hidden rounded-2xl border border-white/10 bg-[#090e18] shadow-[0_32px_110px_-20px_rgba(16,185,129,0.22)]">
            <div className="flex items-center justify-between border-b border-white/[0.07] bg-[#060911] px-4 py-2.5 text-[11px] text-slate-400">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
              </div>
              <span className="font-mono">vyron.app/dashboard</span>
              <span className="text-emerald-400">Illustrative Sample Data</span>
            </div>

            <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-8">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: "Monthly Revenue", val: 194000, prefix: "₹", cls: "text-emerald-400" },
                    { label: "Active Members", val: 326, prefix: "", cls: "text-white" },
                    { label: "Today's Check-Ins", val: 124, prefix: "", cls: "text-sky-300" },
                    { label: "Pending Dues", val: 11200, prefix: "₹", cls: "text-rose-400" },
                  ].map((k) => (
                    <div key={k.label} className="rounded-xl border border-white/[0.07] bg-[#0d1525] p-3.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {k.label}
                      </p>
                      <p className={`mt-1 text-xl font-extrabold sm:text-2xl ${k.cls}`}>
                        <AnimatedNumber target={k.val} prefix={k.prefix} />
                      </p>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-white/[0.07] bg-[#0d1525] p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">Revenue Trajectory (Illustrative)</span>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      +15.1% vs prior period
                    </span>
                  </div>
                  <svg viewBox="0 0 300 95" className="mt-3 h-28 w-full overflow-visible">
                    <defs>
                      <linearGradient id="heroArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10B981" stopOpacity="0.32" />
                        <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <polygon
                      points="10,92 10,72 68,60 126,52 184,38 242,26 290,14 290,92"
                      fill="url(#heroArea)"
                    />
                    <polyline
                      fill="none"
                      stroke="#34D399"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      points="10,72 68,60 126,52 184,38 242,26 290,14"
                    />
                    {[
                      [10, 72],
                      [68, 60],
                      [126, 52],
                      [184, 38],
                      [242, 26],
                      [290, 14],
                    ].map(([cx, cy], i) => (
                      <circle
                        key={i}
                        cx={cx}
                        cy={cy}
                        r="3.5"
                        fill="#10B981"
                        stroke="#05080e"
                        strokeWidth="1.5"
                      />
                    ))}
                  </svg>
                </div>
              </div>

              <div className="space-y-3 lg:col-span-4">
                <div className="rounded-xl border border-white/[0.07] bg-[#0d1525] p-4 text-xs">
                  <p className="font-bold uppercase tracking-wider text-slate-400">
                    Membership Overview
                  </p>
                  <div className="mt-3 space-y-2">
                    {[
                      { label: "Active Running", pct: "84%", w: "84%", bar: "bg-emerald-400" },
                      { label: "Expiring Soon", pct: "9%", w: "9%", bar: "bg-amber-400" },
                      { label: "Expired", pct: "7%", w: "7%", bar: "bg-rose-400" },
                    ].map((row) => (
                      <div key={row.label}>
                        <div className="flex justify-between text-[11px] text-slate-300">
                          <span>{row.label}</span>
                          <span className="font-bold">{row.pct}</span>
                        </div>
                        <div className="mt-1 h-1.5 rounded-full bg-slate-800">
                          <div style={{ width: row.w }} className={`h-full rounded-full ${row.bar}`} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.07] bg-[#0d1525] p-4 text-xs">
                  <p className="font-bold uppercase tracking-wider text-slate-400">
                    Live Desk Activity
                  </p>
                  <div className="mt-2.5 space-y-2">
                    <div className="flex items-center justify-between rounded-lg bg-slate-950/75 px-3 py-2">
                      <span className="text-slate-200">QR Check-in · Rohan D.</span>
                      <span className="text-emerald-400">+10 CP</span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-slate-950/75 px-3 py-2">
                      <span className="text-slate-200">UPI Fee · Sneha K.</span>
                      <span className="text-emerald-400">₹4,000</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. ANIMATED PRODUCT DASHBOARD SHOWCASE */}
      <section
        id="showcase"
        ref={showcaseRef}
        className="border-t border-white/[0.07] bg-[#080c15] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
                Real-Time Command Telemetry
              </span>
              <h2
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className="mt-2 text-3xl font-extrabold text-white sm:text-4xl"
              >
                Every metric updates the moment it happens.
              </h2>
            </div>
            <span className="rounded-full border border-white/10 bg-slate-900 px-3 py-1 text-[11px] text-slate-400">
              Illustrative demonstration metrics
            </span>
          </div>

          <div className="mt-8 grid gap-4 lg:grid-cols-12">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0c1220] p-5 lg:col-span-5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">Member Growth &amp; Check-In Bars</span>
                <span className="text-emerald-400">6-Month Trajectory</span>
              </div>
              <div className="mt-6 grid h-40 grid-cols-6 items-end gap-2.5">
                {[42, 54, 63, 75, 86, 98].map((height, idx) => (
                  <div key={idx} className="flex h-full flex-col justify-end gap-1.5">
                    <div
                      style={{ height: showcaseInView ? `${height}%` : "8%" }}
                      className="w-full rounded-t-lg bg-gradient-to-t from-emerald-600 to-emerald-400 transition-all duration-700"
                    />
                    <span className="text-center text-[10px] text-slate-500">M{idx + 1}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0c1220] p-5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                    Pending Dues Tracker
                  </span>
                  <p className="mt-2 text-3xl font-extrabold text-white">
                    <AnimatedNumber target={18400} prefix="₹" active={showcaseInView} />
                  </p>
                  <p className="mt-1 text-xs text-slate-400">Across 7 partial-payment plans</p>
                </div>
                <div className="mt-4 space-y-2 text-xs">
                  <div className="flex justify-between rounded-lg bg-slate-950/75 px-3 py-2">
                    <span className="text-slate-200">Amit S. (Quarterly)</span>
                    <span className="font-bold text-rose-400">₹1,500 due</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-slate-950/75 px-3 py-2">
                    <span className="text-slate-200">Neha R. (Annual)</span>
                    <span className="font-bold text-rose-400">₹3,000 due</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0c1220] p-5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                    Recent Verified Receipts
                  </span>
                  <p className="mt-2 text-3xl font-extrabold text-white">
                    <AnimatedNumber target={142} active={showcaseInView} />
                  </p>
                  <p className="mt-1 text-xs text-slate-400">GST receipts issued this month</p>
                </div>
                <div className="mt-4 space-y-2 text-xs">
                  <div className="flex justify-between rounded-lg bg-slate-950/75 px-3 py-2">
                    <span className="font-mono text-slate-300">RC-0142 · UPI</span>
                    <span className="font-bold text-emerald-400">₹4,000</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-slate-950/75 px-3 py-2">
                    <span className="font-mono text-slate-300">RC-0141 · Cash</span>
                    <span className="font-bold text-emerald-400">₹1,500</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. INTERACTIVE ANALYTICS SECTION */}
      <section id="analytics" className="border-t border-white/[0.07] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
                Business Intelligence
              </span>
              <h2
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className="mt-2 text-3xl font-extrabold text-white sm:text-4xl"
              >
                KNOW YOUR GYM. AT A GLANCE.
              </h2>
            </div>

            <div className="inline-flex rounded-xl border border-white/10 bg-[#0b111d] p-1 text-xs">
              {[
                ["7d", "7 Days"],
                ["30d", "30 Days"],
                ["3m", "3 Months"],
                ["1y", "1 Year"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setRange(id);
                    setHoveredPoint(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 font-bold transition ${
                    range === id
                      ? "bg-emerald-500 text-slate-950"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-2 text-xs text-slate-500">
            Interactive marketing preview using illustrative sample data ({metrics.label}).
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "New Members", val: metrics.growth.newMembers, tone: "text-white" },
              { label: "Renewals Completed", val: metrics.growth.renewals, tone: "text-emerald-400" },
              { label: "Collection Rate", val: metrics.growth.collectionRate, tone: "text-sky-300" },
              { label: "Outstanding Dues", val: metrics.growth.dues, tone: "text-rose-400" },
            ].map((g) => (
              <div key={g.label} className="rounded-xl border border-white/[0.08] bg-[#0b111d] p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {g.label}
                </span>
                <p className={`mt-1.5 text-2xl font-extrabold tabular-nums ${g.tone}`}>{g.val}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-12">
            {/* A. Revenue Growth Line Chart */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0b111d] p-5 lg:col-span-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    A. Revenue Growth
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-white">
                    ₹{metrics.revenue.toLocaleString("en-IN")}
                  </p>
                </div>
                <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                  Prior: ₹{metrics.prevRevenue.toLocaleString("en-IN")}
                </span>
              </div>

              <div className="relative mt-4">
                <svg viewBox="0 0 300 105" className="h-36 w-full overflow-visible">
                  <polyline
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    points={linePoints}
                  />
                  {metrics.revenueSeries.map((val, i) => {
                    const x = (i / Math.max(1, metrics.revenueSeries.length - 1)) * 280 + 10;
                    const y = 95 - ((val - revMin) / Math.max(1, revMax - revMin)) * 75;
                    return (
                      <g
                        key={i}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredPoint({ label: metrics.labels[i], val })}
                        onMouseLeave={() => setHoveredPoint(null)}
                      >
                        <circle cx={x} cy={y} r="5" fill="#10B981" stroke="#05080e" strokeWidth="2" />
                      </g>
                    );
                  })}
                </svg>
                {hoveredPoint && (
                  <div className="mt-1 inline-block rounded-lg border border-emerald-500/30 bg-slate-950 px-3 py-1 text-xs text-emerald-300">
                    {hoveredPoint.label}:{" "}
                    <strong>₹{hoveredPoint.val.toLocaleString("en-IN")}</strong>
                  </div>
                )}
              </div>
            </div>

            {/* B. Attendance Daily Bar Chart */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0b111d] p-5 lg:col-span-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    B. Weekly Attendance Pattern
                  </p>
                  <p className="mt-1 text-base font-bold text-white">
                    Peak Window: {metrics.peakHour}
                  </p>
                </div>
                <Activity size={18} className="text-emerald-400" />
              </div>

              <div className="mt-6 grid h-32 grid-cols-7 items-end gap-2">
                {metrics.checkins.map((count, i) => {
                  const pct = Math.round((count / 150) * 100);
                  return (
                    <div
                      key={i}
                      className="group flex h-full flex-col items-center justify-end gap-1.5"
                    >
                      <span className="text-[10px] font-bold text-slate-400 group-hover:text-emerald-300">
                        {count}
                      </span>
                      <div
                        style={{ height: `${pct}%` }}
                        className="w-full rounded-t-md bg-sky-500/70 transition-all duration-300 group-hover:bg-emerald-400"
                      />
                      <span className="text-[10px] text-slate-500">
                        {["M", "T", "W", "T", "F", "S", "S"][i]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* C. Membership Distribution Donut */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0b111d] p-5 lg:col-span-6">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                C. Membership Distribution
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-6">
                <div
                  style={{
                    background: `conic-gradient(#10B981 0% ${activePct}%, #F43F5E ${activePct}% ${
                      activePct + expiredPct
                    }%, #38BDF8 ${activePct + expiredPct}% ${
                      activePct + expiredPct + upcomingPct
                    }%, #475569 ${activePct + expiredPct + upcomingPct}% 100%)`,
                  }}
                  className="relative flex h-28 w-28 shrink-0 items-center justify-center rounded-full"
                >
                  <div className="flex h-18 w-18 flex-col items-center justify-center rounded-full bg-[#0b111d] text-center">
                    <span className="text-sm font-extrabold text-white">{totalDist}</span>
                    <span className="text-[9px] uppercase text-slate-400">Total</span>
                  </div>
                </div>

                <div className="grid flex-1 grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400" />
                    Active: <strong className="text-white">{metrics.dist.active}</strong>
                  </div>
                  <div>
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-rose-400" />
                    Expired: <strong className="text-white">{metrics.dist.expired}</strong>
                  </div>
                  <div>
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-sky-400" />
                    Upcoming: <strong className="text-white">{metrics.dist.upcoming}</strong>
                  </div>
                  <div>
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-slate-500" />
                    No Plan: <strong className="text-white">{metrics.dist.noPlan}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* D. Payment Method Breakdown */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0b111d] p-5 lg:col-span-6">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                D. Payment Channel Breakdown
              </p>
              <div className="mt-5 flex h-4 overflow-hidden rounded-full bg-slate-800">
                <div
                  style={{ width: `${metrics.payments.upi}%` }}
                  className="bg-emerald-400 transition-all duration-500"
                />
                <div
                  style={{ width: `${metrics.payments.cash}%` }}
                  className="bg-sky-400 transition-all duration-500"
                />
                <div
                  style={{ width: `${metrics.payments.bank}%` }}
                  className="bg-violet-400 transition-all duration-500"
                />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-white/[0.06] bg-slate-950/60 p-3">
                  <span className="font-bold text-emerald-400">UPI</span>
                  <p className="mt-1 text-lg font-extrabold text-white">{metrics.payments.upi}%</p>
                </div>
                <div className="rounded-xl border border-white/[0.06] bg-slate-950/60 p-3">
                  <span className="font-bold text-sky-400">Cash</span>
                  <p className="mt-1 text-lg font-extrabold text-white">{metrics.payments.cash}%</p>
                </div>
                <div className="rounded-xl border border-white/[0.06] bg-slate-950/60 p-3">
                  <span className="font-bold text-violet-300">Bank Transfer</span>
                  <p className="mt-1 text-lg font-extrabold text-white">{metrics.payments.bank}%</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. DEDICATED CP REWARDS & 7-TIER RANKINGS VISUAL SECTION */}
      <section
        id="rewards"
        className="scroll-mt-16 border-t border-white/[0.07] bg-[#080c15] py-20 sm:py-28"
      >
        <div className="mx-auto max-w-7xl space-y-10 px-4 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
                <Trophy size={13} /> Gamified Member Retention
              </span>
              <h2
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className="mt-2 text-3xl font-extrabold text-white sm:text-4xl"
              >
                CP REWARDS &amp; 7-TIER RANKINGS.
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Members earn Check-in Points (CP) for showing up and paying plans in full—unlocking permanent rank badges and renewal discount coupons.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setFestivalBoost((b) => !b)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition ${
                festivalBoost
                  ? "border-amber-400 bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/20"
                  : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
              }`}
            >
              <Flame size={15} />
              {festivalBoost ? "Festival Boost Live (+15 CP/visit)" : "Test Festival Boost (+15 CP)"}
            </button>
          </div>

          {/* 7-Tier Rank Crest Progression Ladder */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0b111d] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3.5 text-xs">
              <span className="font-bold uppercase tracking-wider text-slate-200">
                7 Lifetime Rank Milestones (Click any rank badge)
              </span>
              <span className="text-slate-400">
                Spending CP on renewal coupons <strong className="text-emerald-400">never lowers</strong> a member&apos;s rank
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {RANK_TIERS.map((tier) => {
                const isSelected = selectedTierKey === tier.key;
                return (
                  <button
                    key={tier.key}
                    type="button"
                    onClick={() => setSelectedTierKey(tier.key)}
                    className={`group flex flex-col items-center rounded-2xl border p-4 text-center transition duration-200 hover:-translate-y-1 ${
                      isSelected
                        ? `${tier.glow} ring-1 ring-emerald-400/40`
                        : "border-white/[0.07] bg-slate-950/60 hover:border-white/20"
                    }`}
                  >
                    <div className="transition-transform duration-200 group-hover:scale-110">
                      <RankCrest tier={tier} size={52} />
                    </div>
                    <p className="mt-2.5 text-sm font-extrabold text-white">{tier.name}</p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-emerald-400">
                      {tier.cp.toLocaleString("en-IN")} CP
                    </p>
                    <span className="mt-2 rounded bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-slate-400">
                      LEVEL {tier.level}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-slate-950/75 px-4 py-3 text-xs">
              <div className="flex items-center gap-3">
                <RankCrest tier={activeTierObj} size={30} />
                <span className="text-slate-200">
                  <strong className="text-white">
                    {activeTierObj.name} (Level {activeTierObj.level})
                  </strong>{" "}
                  unlocks at{" "}
                  <strong className="text-emerald-400">
                    {activeTierObj.cp.toLocaleString("en-IN")} lifetime CP
                  </strong>{" "}
                  (~{Math.ceil(activeTierObj.cp / cpPerVisit)} check-ins at {cpPerVisit} CP/visit).
                </span>
              </div>
              <span className="font-semibold text-emerald-300">Permanent Achievement Badge</span>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Podium Leaderboard Visual */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0b111d] p-5 sm:p-6 lg:col-span-7">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Trophy size={17} className="text-yellow-400" />
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                    Live Member Leaderboard (Illustrative)
                  </h3>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  Ranked by Lifetime CP
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {LEADERBOARD_DEMO.map((row) => (
                  <div
                    key={row.name}
                    className={`rounded-xl border p-3.5 transition ${row.rowStyle}`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${row.numStyle}`}
                      >
                        {row.pos}
                      </span>

                      <RankCrest tier={row.tier} size={36} />

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-white">{row.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {row.tier.name} · Available balance:{" "}
                          <span className="text-slate-200">
                            {row.balance.toLocaleString("en-IN")} CP
                          </span>
                        </p>
                      </div>

                      <div className="text-right">
                        <span className="mr-1 text-xs">{row.medal}</span>
                        <span className="text-sm font-extrabold text-emerald-400">
                          {row.earned.toLocaleString("en-IN")} CP
                        </span>
                        <p className="text-[10px] text-slate-500">Lifetime earned</p>
                      </div>
                    </div>

                    <div className="ml-11 mt-2.5">
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="text-slate-400">
                          Next: <strong className="text-slate-200">{row.nextName}</strong>
                        </span>
                        <span className="font-semibold text-emerald-400">
                          {row.remaining.toLocaleString("en-IN")} CP to go
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                        <div
                          style={{ width: `${row.pct}%` }}
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Earning Rules & Renewal Coupon Simulator */}
            <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-white/[0.08] bg-[#0b111d] p-5 text-xs sm:p-6 lg:col-span-5">
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Zap size={16} className="text-emerald-400" />
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                    Earning &amp; Coupon Rules
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/[0.07] bg-slate-950/75 p-3.5">
                    <span className="text-[10px] font-bold uppercase text-slate-400">
                      Daily Check-In
                    </span>
                    <p className="mt-1 text-2xl font-extrabold text-emerald-400">+{cpPerVisit} CP</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {festivalBoost ? "Festival boost active" : "Standard daily rate"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-slate-950/75 p-3.5">
                    <span className="text-[10px] font-bold uppercase text-slate-400">
                      Full Plan Payment
                    </span>
                    <p className="mt-1 text-2xl font-extrabold text-white">+200 CP</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">Configurable per plan</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="font-bold text-slate-300">Owner-Configured Renewal Coupons</p>
                  <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5">
                    <span className="flex items-center gap-2 font-semibold text-white">
                      <Gift size={14} className="text-emerald-400" /> 500 CP → 10% Off Renewal
                    </span>
                    <span className="text-emerald-300">{visitsFor500} visits</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-slate-950/75 px-3.5 py-2.5">
                    <span className="flex items-center gap-2 font-semibold text-slate-200">
                      <Gift size={14} className="text-amber-400" /> 1,000 CP → 15% Off Renewal
                    </span>
                    <span className="text-slate-400">{Math.ceil(1000 / cpPerVisit)} visits</span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-emerald-200">
                <strong>Live Preview:</strong> Checking in today awards{" "}
                <strong className="text-white">{cpPerVisit} CP</strong> —{" "}
                <strong className="text-white">{visitsFor500} visits</strong> to unlock 10% off at renewal.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. SIX ALTERNATING VISUAL FEATURE DEMONSTRATIONS */}
      <section id="features" className="border-t border-white/[0.07] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl space-y-16 px-4 sm:px-8">
          {/* 1. Member Management */}
          <Reveal className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                Member Management
              </span>
              <h3
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className="text-3xl font-extrabold text-white"
              >
                EVERY MEMBER. ONE PLACE.
              </h3>
              <p className="text-sm text-slate-400">
                Instant search, plan status badges, and clean member profiles without digging through registers.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0b111d] p-5 lg:col-span-7">
              <div className="relative mb-3">
                <Search
                  size={14}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Try typing 'Sneha' or 'Rahul'..."
                  className="w-full rounded-xl border border-white/10 bg-slate-950 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>
              <div className="divide-y divide-white/[0.06] text-xs">
                {demoMembers.map((m) => (
                  <div key={m.name} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-bold text-white">{m.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {m.phone} · {m.plan}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-300">
                      {m.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>

          {/* 2. Smart Check-In */}
          <Reveal className="grid items-center gap-8 lg:grid-cols-12">
            <div className="order-2 rounded-2xl border border-white/10 bg-[#0b111d] p-5 lg:order-1 lg:col-span-7">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-500/30 bg-slate-950 p-4 text-center">
                  <QrCode size={52} className="text-emerald-400" />
                  <p className="mt-2 text-xs font-bold text-white">Digital QR Pass</p>
                  <p className="text-[11px] text-slate-400">Instant camera scan verification</p>
                </div>
                <div className="flex flex-col justify-between rounded-xl border border-white/[0.07] bg-slate-950 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Live Occupancy</span>
                    <span className="font-bold text-emerald-400">42 on floor</span>
                  </div>
                  <div className="my-3 rounded-lg bg-emerald-500/15 px-3 py-2 text-emerald-300">
                    <CheckCircle2 size={14} className="mr-1.5 inline" />
                    RFID #104 Verified · +10 CP
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Duplicate scan protection active
                  </span>
                </div>
              </div>
            </div>
            <div className="order-1 space-y-3 lg:order-2 lg:col-span-5">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                Smart Check-In
              </span>
              <h3
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className="text-3xl font-extrabold text-white"
              >
                CHECK IN. MOVE ON.
              </h3>
              <p className="text-sm text-slate-400">
                QR passes, USB RFID card taps, and kiosk mode keep front-desk lines moving in under a second.
              </p>
            </div>
          </Reveal>

          {/* 3. Payments & Partial Balance Interactive Simulator */}
          <Reveal className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                Payments &amp; GST
              </span>
              <h3
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className="text-3xl font-extrabold text-white"
              >
                EVERY RUPEE ACCOUNTED FOR.
              </h3>
              <p className="text-sm text-slate-400">
                Drag the slider to preview how VYRON tracks partial installments and unlocks full-payment CP bonuses.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0b111d] p-5 text-xs lg:col-span-7">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">
                  Quarterly Plan Fee: <strong>₹4,000</strong>
                </span>
                <span className="font-bold text-emerald-400">
                  Paid: ₹{partialPaid.toLocaleString("en-IN")}
                </span>
              </div>
              <input
                type="range"
                min="1000"
                max="4000"
                step="500"
                value={partialPaid}
                onChange={(e) => setPartialPaid(Number(e.target.value))}
                aria-label="Simulate payment amount"
                className="mt-3 w-full accent-emerald-500"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950 p-3.5">
                <span>
                  Remaining Due:{" "}
                  <strong
                    className={4000 - partialPaid === 0 ? "text-emerald-400" : "text-rose-400"}
                  >
                    ₹{(4000 - partialPaid).toLocaleString("en-IN")}
                  </strong>
                </span>
                <span className="font-semibold text-emerald-300">
                  {4000 - partialPaid === 0
                    ? "Full Payment! +200 CP Bonus Unlocked"
                    : "Receipt RC-0195 · CGST/SGST Ready"}
                </span>
              </div>
            </div>
          </Reveal>

          {/* 4. WhatsApp Communication */}
          <Reveal className="grid items-center gap-8 lg:grid-cols-12">
            <div className="order-2 rounded-2xl border border-white/10 bg-[#0b111d] p-5 text-xs lg:order-1 lg:col-span-7">
              <div className="space-y-2.5 rounded-xl bg-[#070b14] p-4">
                <div className="ml-auto max-w-sm rounded-2xl rounded-tr-sm bg-emerald-500/20 px-3.5 py-2.5 text-emerald-100">
                  Hi Rahul, your Quarterly plan at Iron Hub ends in 3 days. Renew at the desk and redeem your 500 CP coupon for 10% off!
                </div>
                <div className="max-w-xs rounded-2xl rounded-tl-sm bg-slate-800 px-3.5 py-2 text-slate-200">
                  Thanks! Coming in tonight at 7 PM to renew via UPI.
                </div>
                <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 text-[11px] text-slate-500">
                  <span>Illustrative conversation · Custom templates</span>
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <Send size={11} /> 1-Click Desk Send
                  </span>
                </div>
              </div>
            </div>
            <div className="order-1 space-y-3 lg:order-2 lg:col-span-5">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                WhatsApp Desk
              </span>
              <h3
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className="text-3xl font-extrabold text-white"
              >
                THE RIGHT REMINDER. AT THE RIGHT TIME.
              </h3>
              <p className="text-sm text-slate-400">
                Send renewal alerts, pending balance nudges, and digital receipts straight from your desk templates.
              </p>
            </div>
          </Reveal>

          {/* 5. Workouts & Trainer Scoping */}
          <Reveal className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                Workouts &amp; Coaching
              </span>
              <h3
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className="text-3xl font-extrabold text-white"
              >
                STRUCTURED PLANS IN ONE CLICK.
              </h3>
              <p className="text-sm text-slate-400">
                Deploy pre-built Bro Splits, Push/Pull/Legs, or HIIT Cardio routines, link supersets, and share on WhatsApp.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0b111d] p-5 text-xs lg:col-span-7">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-950/75 p-3.5">
                  <Dumbbell size={15} className="text-emerald-400" />
                  <p className="mt-1.5 font-bold text-white">Classic Bro Split (5-Day)</p>
                  <p className="text-slate-400">Chest · Back · Shoulders · Arms · Legs</p>
                </div>
                <div className="rounded-xl bg-slate-950/75 p-3.5">
                  <Flame size={15} className="text-amber-400" />
                  <p className="mt-1.5 font-bold text-white">HIIT &amp; Cardio Conditioning</p>
                  <p className="text-slate-400">Sprints, Rowing, Battle Ropes &amp; Core</p>
                </div>
              </div>
            </div>
          </Reveal>

          {/* 6. Staff & Interactive Permission Matrix */}
          <Reveal className="grid items-center gap-8 lg:grid-cols-12">
            <div className="order-2 rounded-2xl border border-white/10 bg-[#0b111d] p-5 text-xs lg:order-1 lg:col-span-7">
              <p className="mb-3 font-bold uppercase tracking-wider text-slate-400">
                Interactive Role Permission Matrix (Click to test)
              </p>
              <div className="space-y-2">
                {[
                  ["recRevenue", "Receptionist · View Total Monthly Revenue"],
                  ["recCollect", "Receptionist · Record Payments & Check-Ins"],
                  ["recVoid", "Receptionist · Void Payment Receipts"],
                  ["trWorkouts", "Trainer · Build Workouts for Assigned Members"],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPerms((p) => ({ ...p, [key]: !p[key] }))}
                    className="flex w-full items-center justify-between rounded-xl border border-white/[0.06] bg-slate-950/80 px-4 py-2.5 text-left"
                  >
                    <span className="text-slate-200">{label}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        perms[key]
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {perms[key] ? "ALLOWED" : "RESTRICTED"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="order-1 space-y-3 lg:order-2 lg:col-span-5">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                Staff Governance
              </span>
              <h3
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className="text-3xl font-extrabold text-white"
              >
                YOUR TEAM. YOUR CONTROL.
              </h3>
              <p className="text-sm text-slate-400">
                Separate logins for owners, receptionists, and trainers with instant permission switches.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 7. BEFORE VS AFTER SPLIT TRANSFORM */}
      <section className="border-t border-white/[0.07] bg-[#080c15] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              className="text-3xl font-extrabold text-white sm:text-4xl"
            >
              Registers vs. VYRON
            </h2>
            <div className="inline-flex rounded-xl border border-white/10 bg-[#0b111d] p-1 text-xs md:hidden">
              <button
                type="button"
                onClick={() => setBeforeAfterMode("before")}
                className={`rounded-lg px-3 py-1 font-bold ${
                  beforeAfterMode === "before" ? "bg-rose-500 text-white" : "text-slate-400"
                }`}
              >
                Before
              </button>
              <button
                type="button"
                onClick={() => setBeforeAfterMode("after")}
                className={`rounded-lg px-3 py-1 font-bold ${
                  beforeAfterMode === "after" ? "bg-emerald-500 text-slate-950" : "text-slate-400"
                }`}
              >
                With Vyron
              </button>
            </div>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <div
              className={`${
                beforeAfterMode === "after" ? "hidden md:block" : "block"
              } rounded-2xl border border-rose-500/25 bg-[#0d1018] p-6`}
            >
              <span className="rounded-full bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-300">
                Traditional Gym Management
              </span>
              <ul className="mt-5 space-y-3 text-sm text-slate-400">
                {[
                  "Paper registers",
                  "Spreadsheet chaos",
                  "Manual dues tracking",
                  "Missed renewals",
                  "Scattered member information",
                ].map((i) => (
                  <li key={i} className="flex items-center gap-2.5">
                    <X size={15} className="text-rose-400" /> {i}
                  </li>
                ))}
              </ul>
            </div>

            <div
              className={`${
                beforeAfterMode === "before" ? "hidden md:block" : "block"
              } rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/[0.08] to-[#0b111d] p-6`}
            >
              <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                VYRON Gym Operating System
              </span>
              <ul className="mt-5 space-y-3 text-sm text-slate-100">
                {[
                  "Centralized member records",
                  "Organized payments",
                  "QR/RFID check-ins",
                  "Renewal reminders",
                  "Business analytics",
                ].map((i) => (
                  <li key={i} className="flex items-center gap-2.5">
                    <CheckCircle2 size={15} className="text-emerald-400" /> {i}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 8. INTERACTIVE WORKFLOW DIAGRAM */}
      <section className="border-t border-white/[0.07] py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <h2
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            className="text-3xl font-extrabold text-white sm:text-4xl"
          >
            End-to-End Operational Flow
          </h2>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
            {WORKFLOW_NODES.map((node, i) => {
              const Icon = node.icon;
              const active = workflowIdx === i;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setWorkflowIdx(i)}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                    active
                      ? "border-emerald-500 bg-emerald-500/15 shadow-lg shadow-emerald-500/10"
                      : "border-white/[0.08] bg-[#0b111d] hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold text-emerald-400">
                      0{i + 1}
                    </span>
                    <Icon size={16} className={active ? "text-emerald-300" : "text-slate-400"} />
                  </div>
                  <div className="mt-4">
                    <p className="text-xs font-bold text-white">{node.title}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{node.hint}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 9. INTERACTIVE PRODUCT TOUR */}
      <section id="tour" className="border-t border-white/[0.07] bg-[#080c15] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
              Interactive Tour
            </span>
            <h2
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              className="mt-2 text-3xl font-extrabold text-white sm:text-4xl"
            >
              Explore Every Screen Inside VYRON.
            </h2>
          </div>
          <LandingPreviewTabs />
        </div>
      </section>

      {/* 10. SECURITY & ISOLATION ARCHITECTURE */}
      <section className="border-t border-white/[0.07] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <h2
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            className="text-3xl font-extrabold text-white sm:text-4xl"
          >
            Tenant-Isolated Data Architecture
          </h2>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {["GYM A", "GYM B", "GYM C"].map((g) => (
              <div key={g} className="rounded-2xl border border-white/10 bg-[#0b111d] p-5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-white">{g}</span>
                  <Database size={15} className="text-emerald-400" />
                </div>
                <div className="mt-3 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 font-semibold text-emerald-300">
                  → ISOLATED GYM DATA
                </div>
                <p className="mt-2.5 text-slate-400">
                  Scoped members, receipts, plans &amp; role permissions.
                </p>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            {[
              "Multi-tenant isolation",
              "Role-based access (Owner / Receptionist / Trainer)",
              "Audited payment voids",
              "Excel/CSV import with 24-hour undo",
            ].map((badge) => (
              <span
                key={badge}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-950 px-3.5 py-1.5 text-slate-300"
              >
                <Lock size={12} className="text-emerald-400" /> {badge}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 11. FREE LAUNCH OFFER */}
      <section id="offer" className="border-t border-white/[0.07] bg-[#080c15] py-20 sm:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-8">
          <div className="rounded-3xl border border-emerald-500/40 bg-gradient-to-br from-[#0f241f] via-[#0b121f] to-[#080c15] p-8 text-center shadow-2xl sm:p-14">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3.5 py-1 text-xs font-bold text-emerald-300">
              <Sparkles size={13} /> Free Launch Offer
            </span>
            <h2
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              className="mt-4 text-3xl font-extrabold text-white sm:text-5xl"
            >
              START STRONG. START FREE.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-slate-300 sm:text-base">
              Move beyond registers and spreadsheets. Create your gym workspace and explore VYRON today.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
              <Link
                to="/register"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-8 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 sm:w-auto sm:text-base"
              >
                Get Started for Free <ArrowRight size={17} />
              </Link>
              <a
                href={PRICING_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-7 py-3.5 text-sm font-semibold text-white hover:bg-white/[0.08] sm:w-auto"
              >
                <MessageCircle size={17} className="text-emerald-400" /> Ask About Monthly INR Plans
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 12. TESTIMONIAL PLACEHOLDERS */}
      <section className="border-t border-white/[0.07] py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <div className="flex items-center justify-between">
            <h2
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              className="text-2xl font-extrabold text-white sm:text-3xl"
            >
              Partner Gyms
            </h2>
            <span className="text-xs text-slate-500">
              Placeholders · Verified stories coming soon
            </span>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-2xl border border-dashed border-white/15 bg-[#0b111d] p-5 text-xs"
              >
                <p className="italic text-slate-400">
                  &ldquo;[Partner testimonial placeholder — ready for verified gym owner feedback.]&rdquo;
                </p>
                <p className="mt-4 font-bold text-slate-300">Gym Partner #{n} · City</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 13. COMPACT FAQ */}
      <section id="faq" className="border-t border-white/[0.07] bg-[#080c15] py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-8">
          <h2
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            className="text-center text-3xl font-extrabold text-white"
          >
            Frequently Asked Questions
          </h2>
          <div className="mt-8 space-y-2">
            {FAQS.map((item, idx) => {
              const open = openFaq === idx;
              return (
                <div key={item.q} className="rounded-xl border border-white/[0.08] bg-[#0b111d]">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? -1 : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left text-xs font-bold text-slate-100 sm:text-sm"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      size={16}
                      className={`shrink-0 text-emerald-400 transition-transform ${
                        open ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {open && (
                    <div className="border-t border-white/[0.06] px-5 py-3.5 text-xs text-slate-400 sm:text-sm">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 14. CINEMATIC FINAL CTA */}
      <section className="border-t border-white/[0.07] py-20">
        <div className="mx-auto max-w-5xl px-4 text-center sm:px-8">
          <h2
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            className="text-3xl font-extrabold text-white sm:text-5xl"
          >
            YOUR GYM DESERVES BETTER.
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-sm text-slate-400 sm:text-base">
            Spend less time managing operations. Spend more time building your gym.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
            <Link
              to="/register"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-8 py-3.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 sm:w-auto sm:text-base"
            >
              Start for Free <ArrowRight size={17} />
            </Link>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-7 py-3.5 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/20 sm:w-auto sm:text-base"
            >
              <MessageCircle size={17} /> Talk on WhatsApp
            </a>
          </div>
        </div>
      </section>

      {/* 15. CONTACT & FOOTER */}
      <footer
        id="contact"
        className="scroll-mt-20 border-t border-white/[0.08] bg-[#04060b] py-12 text-xs text-slate-400"
      >
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 sm:px-8 md:flex-row md:items-center">
          <div className="flex items-center gap-3">
            <VyronLogo className="h-8 w-8" />
            <div>
              <p className="font-extrabold tracking-wider text-white">VYRON</p>
              <p className="text-[11px] text-emerald-400">Own Your Performance</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <MessageCircle size={14} /> WhatsApp: {DISPLAY_PHONE}
            </a>
            <a
              href={`tel:+${WHATSAPP_NUMBER}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/70 px-3.5 py-2 text-slate-200 transition hover:border-white/25"
            >
              <Phone size={13} className="text-emerald-400" /> {DISPLAY_PHONE}
            </a>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/70 px-3.5 py-2 text-slate-200 transition hover:border-white/25"
            >
              <Mail size={13} className="text-emerald-400" /> {CONTACT_EMAIL}
            </a>
            <Link
              to="/feedback"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <MessageSquarePlus size={13} /> Send Feedback
            </Link>
            {INSTAGRAM_URL ? (
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-emerald-400"
              >
                Instagram
              </a>
            ) : (
              <span className="text-slate-600">Instagram (Coming Soon)</span>
            )}
          </div>
        </div>

        <div className="mx-auto mt-6 flex max-w-7xl flex-wrap justify-between gap-3 border-t border-white/[0.06] px-4 pt-5 text-[11px] text-slate-500 sm:px-8">
          <p>© {new Date().getFullYear()} VYRON. All rights reserved.</p>
          <div className="flex gap-4">
            <Link to="/explore" className="hover:text-slate-300">
              Explore Facilities
            </Link>
            <Link to="/feedback" className="hover:text-slate-300">
              Feedback
            </Link>
            <Link to="/login" className="hover:text-slate-300">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-slate-300">
              Start for Free
            </Link>
          </div>
        </div>
      </footer>

      {/* Sticky Mobile CTA */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-2.5 border-t border-white/10 bg-[#05080e]/95 px-4 py-2.5 backdrop-blur-lg md:hidden">
        <Link
          to="/register"
          className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-center text-xs font-bold text-slate-950"
        >
          Start for Free
        </Link>
        <a
          href={WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-300"
        >
          <MessageCircle size={15} /> WhatsApp
        </a>
      </div>
    </div>
  );
}