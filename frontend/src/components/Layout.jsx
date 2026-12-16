import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Gift,  
  CreditCard,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  ScanLine,
  Settings,
Trash2,
  TrendingUp,
  Upload,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import { useAuth } from "../AuthContext";
import { api, errorText } from "../api";
import TopBar from "./TopBar";

const NAV = [
  { to: "/", label: "Home", icon: LayoutDashboard, end: true, roles: ["owner", "receptionist", "trainer"] },
  { to: "/checkin", label: "Check-in", icon: ScanLine, perms: ["check_in"] },
  { to: "/members", label: "Members", icon: Users, roles: ["owner", "receptionist", "trainer"] },
  { to: "/plans", label: "Plans", icon: CreditCard, perms: ["manage_plans", "add_members", "collect_payments"] },
  { to: "/payments", label: "Payments", icon: Wallet, perms: ["view_payments"] },
  { to: "/rewards", label: "Rewards", icon: Gift, roles: ["owner"] },  
  { to: "/workouts", label: "Workouts", icon: Dumbbell, roles: ["owner", "receptionist", "trainer"] },
  { to: "/import", label: "Import", icon: Upload, roles: ["owner"] },
  { to: "/staff", label: "Staff", icon: UserCog, roles: ["owner"] },
{ to: "/statistics", label: "Statistics", icon: TrendingUp, perms: ["view_revenue"] },
  { to: "/settings", label: "Settings", icon: Settings, roles: ["owner"] },
];

// Pages that are in the sidebar. They do not need a Back button.
const TOP_LEVEL_PATHS = new Set(NAV.map((item) => item.to));

const sideLink = ({ isActive }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 ${
    isActive
      ? "bg-emerald-500/15 text-emerald-400"
      : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
  }`;

const bottomLink = ({ isActive }) =>
  `flex min-w-[68px] flex-1 flex-col items-center gap-1 py-2 text-xs transition-colors duration-150 ${
    isActive ? "text-emerald-400" : "text-slate-400"
  }`;

function initials(name) {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

// Shown only on sub-pages (a member, a plan, a list...). It goes back to the page
// you came from. If there is none (you opened this page directly), it goes to Home.
function BackButton() {
  const navigate = useNavigate();
  const location = useLocation();

  const path = location.pathname.length > 1 ? location.pathname.replace(/\/+$/, "") : "/";
  if (TOP_LEVEL_PATHS.has(path)) return null;

  // "default" is the key of the first page opened in this browser tab.
  const hasPreviousPage = location.key !== "default";

  function goBack() {
    if (hasPreviousPage) navigate(-1);
    else navigate("/", { replace: true });
  }

  return (
    <button
      type="button"
      onClick={goBack}
      title={hasPreviousPage ? "Go back" : "Go to Home"}
      aria-label={hasPreviousPage ? "Go back" : "Go to Home"}
      className="mb-4 flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 transition-colors duration-150 hover:border-emerald-500 hover:bg-slate-800 hover:text-emerald-400"
    >
      <ArrowLeft size={16} />
      Back
    </button>
  );
}

function GymLogo({ gym, canEdit }) {
  const { setGymLogo } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const box = useRef(null);
  const file = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  async function upload(e) {
    const chosen = e.target.files[0];
    e.target.value = "";
    if (!chosen) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("logo", chosen);
      const data = await api("/gym/logo/", { method: "POST", body: form });
      setGymLogo(data.logo_url);
      setOpen(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError("");
    try {
      const data = await api("/gym/logo/", { method: "DELETE" });
      setGymLogo(data.logo_url);
      setOpen(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const logo = gym && gym.logo_url;
  const face = logo ? (
    <img src={logo} alt="Gym logo" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
  ) : (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-sm font-bold text-emerald-400">
      {initials(gym ? gym.name : "")}
    </span>
  );

  if (!canEdit) return face;

  return (
    <div ref={box} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Change gym logo"
        aria-label="Change gym logo"
        className="group relative block rounded-xl"
      >
        {face}
        <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-slate-950/60 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
          <Camera size={16} className="text-slate-100" />
        </span>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-30 mt-2 w-60 rounded-2xl border border-slate-700 bg-slate-900 p-2 shadow-xl">
          <button
            type="button"
            onClick={() => file.current.click()}
            disabled={busy}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-200 transition-colors duration-150 hover:bg-slate-800"
          >
            <Camera size={16} />
            {busy ? "Please wait..." : logo ? "Change logo" : "Add logo"}
          </button>
          {logo && (
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-400 transition-colors duration-150 hover:bg-slate-800"
            >
              <Trash2 size={16} />
              Remove logo
            </button>
          )}
          <p className="px-3 pb-1 pt-2 text-xs text-slate-500">
            PNG, JPG or WebP, up to 1 MB. Square images look best.
          </p>
          {error && <p className="px-3 pb-2 text-xs text-red-400">{error}</p>}
        </div>
      )}

      <input
        ref={file}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={upload}
        className="hidden"
      />
    </div>
  );
}

export default function Layout() {
  const { session, logout, can } = useAuth();
  const { gym, role } = session;
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("gym-sidebar-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const items = NAV.filter((item) =>
    item.perms ? can(...item.perms) : item.roles.includes(role)
  ).map((item) =>
    role === "trainer" && item.to === "/members"
      ? { ...item, label: "My members" }
      : item
  );
  const gymName = gym ? gym.name : "No active gym";

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem("gym-sidebar-collapsed", next ? "1" : "0");
    } catch {
      // Storage can be blocked; the menu still works, it just forgets.
    }
  }

  return (
    <div className="min-h-screen text-slate-100 md:flex">
      <div
        className={`group/side relative hidden shrink-0 transition-[width] duration-200 md:sticky md:top-0 md:z-30 md:block md:h-screen md:self-start ${
          collapsed ? "md:w-[72px]" : "md:w-64"
        }`}
      >
        <aside
          className={`flex h-full flex-col justify-between overflow-y-auto border-r border-white/[0.06] bg-slate-950/60 ${
            collapsed ? "p-3" : "p-4"
          }`}
        >
          <div>
            <div className={`flex items-center gap-3 py-1 ${collapsed ? "justify-center" : "px-2"}`}>
              <GymLogo
                gym={gym}
                canEdit={!collapsed && (role === "owner" || role === "receptionist")}
              />
              {!collapsed && (
                <div className="min-w-0">
                  <h1 className="truncate text-base font-bold text-slate-100">{gymName}</h1>
                  <p className="text-xs text-slate-500">Gym management</p>
                </div>
              )}
            </div>

            <nav className="mt-6 space-y-0.5">
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={collapsed ? item.label : undefined}
                  aria-label={item.label}
                  className={(state) =>
                    `${sideLink(state)}${collapsed ? " justify-center" : ""}`
                  }
                >
                  <item.icon size={18} className="shrink-0" />
                  {!collapsed && item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="border-t border-slate-800 pt-3">
            <button
              onClick={logout}
              title="Log out"
              aria-label="Log out"
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-400 transition-colors duration-150 hover:bg-slate-800 hover:text-red-400 ${
                collapsed ? "justify-center" : ""
              }`}
            >
              <LogOut size={18} className="shrink-0" />
              {!collapsed && "Log out"}
            </button>
          </div>
        </aside>

        <button
          type="button"
          onClick={toggleSidebar}
          title={collapsed ? "Expand menu" : "Collapse menu"}
          aria-label={collapsed ? "Expand menu" : "Collapse menu"}
          className="absolute right-0 top-8 z-10 flex h-7 w-7 translate-x-1/2 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-slate-300 opacity-0 shadow-lg transition-all duration-150 hover:border-emerald-500 hover:bg-emerald-500 hover:text-slate-900 focus:opacity-100 group-hover/side:opacity-100"
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      <div className="min-w-0 flex-1 pb-20 md:pb-0">
        <TopBar />

        <main className="mx-auto max-w-6xl p-4 md:p-6">
          <BackButton />
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 flex overflow-x-auto border-t border-slate-800 bg-slate-900 md:hidden">
        {items.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={bottomLink}>
            <item.icon size={20} />
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
