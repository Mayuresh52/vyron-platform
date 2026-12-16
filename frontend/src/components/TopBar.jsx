import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  AlertCircle,
  Bell,
  ChevronDown,
  Dumbbell,
  Gift,
  Hourglass,
  KeyRound,
  LogOut,
  UserCheck,
  UserPlus,
  Wallet,
  Plus,
  ScanLine,
} from "lucide-react";
import { api } from "../api";
import { useAuth } from "../AuthContext";
import { formatDate, formatMoney } from "../format";
import SearchBox from "./SearchBox";
import ThemePicker from "./ThemePicker";
import OrganizationSwitcher from "./OrganizationSwitcher";

const KIND = {
  expired: { icon: AlertCircle, tone: "bg-rose-500/15 text-rose-400" },
  expiring: { icon: Hourglass, tone: "bg-violet-500/15 text-violet-400" },
  checkin: { icon: UserCheck, tone: "bg-sky-500/15 text-sky-400" },
  payment: { icon: Wallet, tone: "bg-emerald-500/15 text-emerald-400" },
  new_member: { icon: UserPlus, tone: "bg-amber-500/15 text-amber-400" },
  reward: { icon: Gift, tone: "bg-yellow-500/15 text-yellow-400" },
};

const METHOD = { cash: "Cash", upi: "UPI", bank_transfer: "Bank transfer" };
const CHECKIN_METHOD = { manual: "Manual check-in", qr: "QR pass", card: "RFID card", device: "Device" };

function initials(name) {
  return (name || "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
}

function describe(a) {
  if (a.kind === "expired") {
    return { title: `${a.full_name}'s plan expired`, sub: `${a.plan_name} ended ${formatDate(a.end_date)}` };
  }
  if (a.kind === "expiring") {
    return { title: `${a.full_name}'s plan ends in ${a.days_left} days`, sub: `${a.plan_name} \u00b7 ${formatDate(a.end_date)}` };
  }
  if (a.kind === "reward") {
    const label = a.tier_name ? `${a.tier_name} (${a.cp_required} CP)` : `${a.cp_required} CP reward`;
    return {
      title: `${a.full_name} unlocked a reward`,
      sub: `${label} \u00b7 ${a.cp_balance} CP available`,
    };
  }
  if (a.kind === "checkin") {
    const cp = a.cp_earned > 0 ? ` \u00b7 +${a.cp_earned} CP` : "";
    return {
      title: `${a.full_name} checked in`,
      sub: `${CHECKIN_METHOD[a.method] || "Check-in"}${cp}`,
    };
  }
  if (a.kind === "payment") {
    return { title: `${formatMoney(a.amount)} received`, sub: `${a.full_name} \u00b7 ${METHOD[a.method] || a.method}` };
  }
  return { title: "New member joined", sub: a.full_name };
}

function loadSeen(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
}

function saveSeen(key, ids) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Storage can be blocked; the bell still works, it just forgets.
  }
}

function useOutside(ref, onOutside) {
  useEffect(() => {
    const click = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onOutside();
    };
    const key = (e) => {
      if (e.key === "Escape") onOutside();
    };
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", click);
      document.removeEventListener("keydown", key);
    };
  }, [ref, onOutside]);
}

function AlertsBell({ storageKey }) {
  const { pathname } = useLocation();
  const [items, setItems] = useState([]);
  const [seen, setSeen] = useState(() => loadSeen(storageKey));
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useOutside(box, () => setOpen(false));

  useEffect(() => {
    let cancelled = false;
    function load() {
      api("/reports/alerts/")
        .then((data) => {
          if (!cancelled) setItems(data.results || []);
        })
        .catch(() => {});
    }
    load();
    window.addEventListener("gym:alerts-refresh", load);
    const intervalMs = pathname === "/checkin" ? 5000 : 30000;
    const timer = setInterval(load, intervalMs);
    return () => {
      cancelled = true;
      window.removeEventListener("gym:alerts-refresh", load);
      clearInterval(timer);
    };
  }, [pathname]);

  const unread = items.filter((a) => !seen.includes(a.id));

  function markSeen(ids) {
    const next = [...new Set([...seen, ...ids])].slice(-300);
    setSeen(next);
    saveSeen(storageKey, next);
  }

  function handleToggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      api("/reports/alerts/")
        .then((data) => setItems(data.results || []))
        .catch(() => {});
    }
  }

  return (
    <div ref={box} className="relative">
      <button
        onClick={handleToggle}
        aria-label="Notifications"
        className="relative rounded-xl border border-slate-700 p-2.5 text-slate-300 transition-colors duration-150 hover:bg-slate-800"
      >
        <Bell size={20} />
        {unread.length > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unread.length > 9 ? "9+" : unread.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-xl">
          <div className="flex items-center justify-between px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-100">Notifications</h2>
            {unread.length > 0 && (
              <button
                onClick={() => markSeen(items.map((a) => a.id))}
                className="text-xs text-emerald-400 hover:text-emerald-300"
              >
                Mark all as read
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="border-t border-slate-800 px-4 py-6 text-center text-sm text-slate-400">
              Nothing needs your attention right now.
            </p>
          ) : (
            <ul className="max-h-96 divide-y divide-slate-800 overflow-y-auto border-t border-slate-800">
              {items.map((a) => {
                const entry = KIND[a.kind] || KIND.new_member;
                const Icon = entry.icon;
                const text = describe(a);
                const isNew = !seen.includes(a.id);
                return (
                  <li key={a.id}>
                    <Link
                      to={`/members/${a.member}`}
                      onClick={() => {
                        markSeen([a.id]);
                        setOpen(false);
                      }}
                      className="flex items-start gap-3 px-4 py-3 transition-colors duration-150 hover:bg-slate-800"
                    >
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${entry.tone}`}>
                        <Icon size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-slate-100">{text.title}</span>
                        <span className="block truncate text-xs text-slate-400">{text.sub}</span>
                      </span>
                      {isNew && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function ProfileMenu() {
  const { session, logout } = useAuth();
  const { user, role } = session;
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useOutside(box, () => setOpen(false));

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-xl border border-slate-700 p-1.5 pr-2 transition-colors duration-150 hover:bg-slate-800"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/20 text-sm font-semibold text-emerald-400">
          {initials(user.full_name)}
        </span>
        <span className="hidden text-left md:block">
          <span className="block text-sm font-medium leading-tight text-slate-100">{user.full_name}</span>
          <span className="block text-xs capitalize leading-tight text-slate-500">{role}</span>
        </span>
        <ChevronDown size={16} className="text-slate-500" />
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-xl">
          <div className="px-4 py-3">
            <p className="truncate text-sm font-semibold text-slate-100">{user.full_name}</p>
            {user.email && <p className="truncate text-xs text-slate-400">{user.email}</p>}
            <p className="mt-1 text-xs capitalize text-emerald-400">{role}</p>
          </div>
          <Link
            to="/change-password"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 border-t border-slate-800 px-4 py-3 text-sm text-slate-300 transition-colors duration-150 hover:bg-slate-800"
          >
            <KeyRound size={16} />
            Change password
          </Link>
          <button
            onClick={logout}
            className="flex w-full items-center gap-2 border-t border-slate-800 px-4 py-3 text-sm text-slate-300 transition-colors duration-150 hover:bg-slate-800"
          >
            <LogOut size={16} />
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

export default function TopBar() {
  const { session, can } = useAuth();
  const { user, gym, role } = session;
  const { pathname } = useLocation();
  const showBell = role === "owner" || role === "receptionist";

  return (
    <div className="sticky top-0 z-20 flex items-center justify-between gap-3 h-14 border-b border-white/[0.06] bg-slate-900/90 px-4 backdrop-blur md:px-6">
      <span className="flex items-center gap-2 font-bold text-emerald-400 md:hidden">
        <Dumbbell size={20} />
        {gym ? gym.name : ""}
      </span>
      {showBell && <SearchBox role={role} />}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {showBell && (
          <>
            {can("check_in") && pathname !== "/checkin" && (
              <Link
                to="/checkin"
                className="hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 transition-colors duration-150 hover:bg-slate-800 lg:flex"
              >
                <ScanLine size={16} />
                Check-in
              </Link>
            )}
            {can("add_members") && (
              <Link
                to="/members/new"
                className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-900 transition-colors duration-150 hover:bg-emerald-400"
              >
                <Plus size={16} />
                <span className="hidden sm:inline">Add member</span>
              </Link>
            )}
            <span className="mx-1 hidden h-6 w-px bg-slate-700 md:block" />
            <AlertsBell storageKey={`gym-seen-alerts-${user.id ?? user.email}`} />
          </>
        )}
        <ThemePicker />
        <OrganizationSwitcher />
        <ProfileMenu />
      </div>
    </div>
  );
}