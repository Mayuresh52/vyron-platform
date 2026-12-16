import { useState } from "react";
import {
  BarChart3,
  Check,
  CreditCard,
  IndianRupee,
  LayoutDashboard,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";

const TOUR_TABS = [
  { id: "dashboard", label: "Dashboard", route: "vyron.app/dashboard", caption: "Live footfall, collection velocity & renewal alerts.", icon: LayoutDashboard },
  { id: "members", label: "Members", route: "vyron.app/members", caption: "Instant filter pills, plan timelines & birthday alerts.", icon: Users },
  { id: "checkin", label: "Check-in", route: "vyron.app/check-in", caption: "QR pass scanner, USB RFID card tap & kiosk mode.", icon: QrCode },
  { id: "payments", label: "Payments", route: "vyron.app/payments", caption: "Partial dues recovery, GST receipts & audited voids.", icon: IndianRupee },
  { id: "rewards", label: "Rewards", route: "vyron.app/rewards", caption: "CP earning rules, festival boosts, renewal coupons & 7-tier leaderboard.", icon: Trophy },
  { id: "statistics", label: "Statistics", route: "vyron.app/statistics", caption: "Owner-only revenue trends, peak hours & retention.", icon: BarChart3 },
  { id: "staff", label: "Staff", route: "vyron.app/staff", caption: "Role switches & trainer-to-member scoping.", icon: ShieldCheck },
];

export default function LandingPreviewTabs() {
  const [active, setActive] = useState("dashboard");
  const [memberFilter, setMemberFilter] = useState("all");
  const [scanPulse, setScanPulse] = useState(0);
  const current = TOUR_TABS.find((t) => t.id === active) || TOUR_TABS[0];

  const sampleMembers = [
    { name: "Rohan Deshmukh", plan: "Quarterly Strength", status: "Active", due: "₹0", badge: "bg-emerald-500/15 text-emerald-300" },
    { name: "Sneha Kulkarni", plan: "Monthly Cardio", status: "Expiring 2d", due: "₹0", badge: "bg-amber-500/15 text-amber-300" },
    { name: "Amit Shinde", plan: "Annual Pro", status: "Active", due: "₹1,500 due", badge: "bg-rose-500/15 text-rose-300" },
  ].filter((m) => {
    if (memberFilter === "expiring") return m.status.includes("Expiring");
    if (memberFilter === "dues") return m.due !== "₹0";
    return true;
  });

  return (
    <div className="mx-auto max-w-6xl">
      {/* Selectable Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Vyron product tour"
        className="flex gap-2 overflow-x-auto pb-2 sm:flex-wrap sm:justify-center sm:overflow-visible"
      >
        {TOUR_TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = active === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActive(tab.id)}
              className={`flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-all duration-200 sm:text-sm ${
                selected
                  ? "border-emerald-500/70 bg-emerald-500/15 text-emerald-300 shadow-[0_0_25px_-5px_rgba(16,185,129,0.3)]"
                  : "border-white/[0.08] bg-[#0b111d] text-slate-400 hover:border-white/20 hover:text-slate-100"
              }`}
            >
              <Icon size={15} className={selected ? "text-emerald-400" : "text-slate-500"} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* App Shell Window */}
      <div className="mt-5 overflow-hidden rounded-2xl border border-white/10 bg-[#080d17] shadow-[0_30px_100px_-20px_rgba(16,185,129,0.18)]">
        {/* Window Top Chrome */}
        <div className="flex items-center justify-between border-b border-white/[0.07] bg-[#05080f] px-4 py-3">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
          </div>
          <div className="rounded-lg border border-white/[0.07] bg-[#0c1220] px-3 py-1 font-mono text-[11px] text-slate-400">
            {current.route}
          </div>
          <span className="hidden text-[11px] font-medium text-slate-500 sm:inline">
            Illustrative UI Preview
          </span>
        </div>

        {/* Active Screen Caption Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#0c1322]/90 px-5 py-3 text-xs">
          <span className="font-bold text-white">{current.label}</span>
          <span className="text-slate-400">{current.caption}</span>
        </div>

        {/* Screen Body */}
        <div key={active} className="animate-[fadeIn_240ms_ease-out] p-5 sm:p-7">
          {active === "dashboard" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: "Active Plans", val: "312", hint: "Running today", tone: "text-emerald-400" },
                  { label: "Check-Ins", val: "124", hint: "QR + RFID", tone: "text-white" },
                  { label: "Collected Today", val: "₹16,500", hint: "UPI & Cash", tone: "text-emerald-400" },
                  { label: "Pending Dues", val: "₹8,400", hint: "5 members", tone: "text-rose-400" },
                ].map((k) => (
                  <div key={k.label} className="rounded-xl border border-white/[0.07] bg-[#0e1626] p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{k.label}</p>
                    <p className={`mt-1.5 text-2xl font-extrabold tabular-nums ${k.tone}`}>{k.val}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{k.hint}</p>
                  </div>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-white/[0.07] bg-[#0e1626] p-4 text-xs">
                  <p className="font-bold uppercase tracking-wider text-slate-400">Expiring in 3–5 Days</p>
                  <div className="mt-2.5 space-y-2">
                    <div className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-2">
                      <span className="font-semibold text-slate-100">Sneha Kulkarni</span>
                      <span className="text-emerald-400">WhatsApp Nudge →</span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-2">
                      <span className="font-semibold text-slate-100">Karan Jadhav</span>
                      <span className="text-emerald-400">WhatsApp Nudge →</span>
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#0e1626] p-4 text-xs">
                  <p className="font-bold uppercase tracking-wider text-slate-400">Recent Collections</p>
                  <div className="mt-2.5 space-y-2">
                    <div className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-2">
                      <span className="text-slate-200">Rohan D. · Quarterly</span>
                      <span className="font-bold text-emerald-400">+₹4,000 (UPI)</span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-2">
                      <span className="text-slate-200">Pooja M. · Monthly</span>
                      <span className="font-bold text-emerald-400">+₹1,500 (Cash)</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {active === "members" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1.5 text-xs">
                  {[
                    ["all", "All (3)"],
                    ["expiring", "Expiring (1)"],
                    ["dues", "Dues (1)"],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMemberFilter(key)}
                      className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                        memberFilter === key
                          ? "bg-emerald-500 text-slate-950"
                          : "bg-slate-900 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-950 px-3 py-1.5 text-xs text-slate-400">
                  <Search size={13} /> Search name or phone...
                </div>
              </div>

              <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#0e1626]">
                {sampleMembers.map((m) => (
                  <div key={m.name} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                    <div>
                      <p className="font-bold text-white">{m.name}</p>
                      <p className="text-slate-400">{m.plan}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-300">{m.due}</span>
                      <span className={`rounded-full px-2.5 py-0.5 font-semibold ${m.badge}`}>{m.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {active === "checkin" && (
            <div className="grid gap-4 lg:grid-cols-5">
              <div className="flex flex-col justify-between rounded-xl border border-emerald-500/30 bg-[#0d1924] p-5 lg:col-span-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                    <CreditCard size={14} /> Kiosk &amp; Desk Scanner
                  </span>
                  <p className="mt-2 text-base font-bold text-white">Tap RFID or Scan QR</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Duplicate scans within cooldown are blocked automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setScanPulse((n) => n + 1)}
                  className="mt-4 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  Simulate Card Tap ({scanPulse > 0 ? `#${104 + scanPulse} Verified` : "Try Scan"})
                </button>
              </div>
              <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#0e1626] p-4 lg:col-span-3 text-xs">
                <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5">
                  <span className="font-bold text-white">
                    {scanPulse > 0 ? `Member #${104 + scanPulse} · Card Verified` : "Rohan Deshmukh · Card #104"}
                  </span>
                  <span className="font-semibold text-emerald-300">+10 CP Credited</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3.5 py-2.5">
                  <span className="text-slate-200">Sneha Kulkarni · QR Pass</span>
                  <span className="text-emerald-400">Checked In · 07:14 AM</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3.5 py-2.5">
                  <span className="text-slate-200">Vikram P. · Card #072</span>
                  <span className="text-rose-400">Blocked · Plan Expired</span>
                </div>
              </div>
            </div>
          )}

          {active === "payments" && (
            <div className="grid gap-4 sm:grid-cols-3 text-xs">
              <div className="rounded-xl border border-white/[0.08] bg-[#0e1626] p-4">
                <span className="text-slate-400">Pending Dues</span>
                <p className="mt-1 text-2xl font-extrabold text-rose-400">₹8,400</p>
                <p className="mt-1 text-slate-500">1-click collect or WhatsApp nudge</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#0e1626] p-4">
                <span className="text-slate-400">GST Receipt Issued</span>
                <p className="mt-1 text-2xl font-extrabold text-white">RC-0214</p>
                <p className="mt-1 text-slate-500">CGST + SGST split · Email &amp; WhatsApp</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#0e1626] p-4">
                <span className="text-slate-400">Full-Payment CP Bonus</span>
                <p className="mt-1 text-2xl font-extrabold text-emerald-400">+150 CP</p>
                <p className="mt-1 text-slate-500">Credited automatically at ₹0 balance</p>
              </div>
            </div>
          )}

          {active === "rewards" && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-white/[0.08] bg-[#0e1626] p-3.5">
                  <span className="text-slate-400">Total CP Issued</span>
                  <p className="mt-1 text-xl font-extrabold text-emerald-400">48,250 CP</p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#0e1626] p-3.5">
                  <span className="text-slate-400">Coupons Redeemed</span>
                  <p className="mt-1 text-xl font-extrabold text-white">29</p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#0e1626] p-3.5">
                  <span className="text-slate-400">Near Reward</span>
                  <p className="mt-1 text-xl font-extrabold text-amber-300">14 members</p>
                </div>
              </div>
              <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#0e1626] p-4">
                {[
                  { pos: "1", name: "Rohan Deshmukh", rank: "Heroic", cp: "4,820 CP", pct: "88%", next: "2,180 CP to Grandmaster" },
                  { pos: "2", name: "Sneha Kulkarni", rank: "Diamond", cp: "3,410 CP", pct: "72%", next: "1,090 CP to Heroic" },
                ].map((r) => (
                  <div key={r.name} className="rounded-lg bg-slate-950/75 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">
                        #{r.pos} {r.name} · <span className="text-emerald-400">{r.rank}</span>
                      </span>
                      <span className="font-bold text-emerald-300">{r.cp}</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div style={{ width: r.pct }} className="h-full rounded-full bg-emerald-400" />
                    </div>
                    <p className="mt-1 text-[10px] text-slate-400">{r.next}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {active === "statistics" && (
            <div className="grid gap-4 sm:grid-cols-3 text-xs">
              <div className="rounded-xl border border-white/[0.08] bg-[#0e1626] p-4">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Collection Velocity</span>
                  <Sparkles size={14} className="text-emerald-400" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-emerald-400">94.2%</p>
                <p className="mt-1 text-slate-500">Paid vs total billed plan value</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#0e1626] p-4">
                <span className="text-slate-400">Peak Floor Hours</span>
                <p className="mt-2 text-2xl font-extrabold text-white">6 AM – 8 AM</p>
                <p className="mt-1 text-slate-500">Evening peak: 6 PM – 8 PM</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#0e1626] p-4">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Top Loyalty Tier</span>
                  <Trophy size={14} className="text-amber-400" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-amber-300">Grandmaster</p>
                <p className="mt-1 text-slate-500">7,000 lifetime CP milestone</p>
              </div>
            </div>
          )}

          {active === "staff" && (
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              {[
                { role: "Owner", tag: "Full Access", items: ["Revenue & Statistics", "GST & Role Settings", "Staff & CSV Imports"], cls: "border-emerald-500/30 text-emerald-300" },
                { role: "Receptionist", tag: "Configurable", items: ["QR & RFID Check-In", "Register & Collect Dues", "Revenue Hidden by Default"], cls: "border-sky-500/30 text-sky-300" },
                { role: "Trainer", tag: "Scoped Access", items: ["Assigned Members Only", "Workout Split Builder", "Zero Financial Access"], cls: "border-violet-500/30 text-violet-300" },
              ].map((r) => (
                <div key={r.role} className={`rounded-xl border bg-[#0e1626] p-4 ${r.cls.split(" ")[0]}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">{r.role}</span>
                    <span className={`text-[11px] font-semibold ${r.cls.split(" ")[1]}`}>{r.tag}</span>
                  </div>
                  <ul className="mt-3 space-y-1.5 text-slate-300">
                    {r.items.map((it) => (
                      <li key={it} className="flex items-center gap-1.5">
                        <Check size={13} className="text-emerald-400" /> {it}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}