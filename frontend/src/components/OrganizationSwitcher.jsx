import { useEffect, useRef, useState } from "react";
import { ChevronDown, Building2, UserCheck, Shield, Dumbbell, Users, Loader2 } from "lucide-react";
import { api, getActiveOrganizationId, setActiveOrganizationId, fetchMyOrganizations } from "../api";
import { useAuth } from "../AuthContext";

const ROLE_ICON = {
  owner: Shield,
  admin: Building2,
  trainer: Dumbbell,
  receptionist: UserCheck,
  member: Users,
  coach: Dumbbell,
};

const ROLE_LABEL = {
  owner: "Owner",
  admin: "Admin",
  trainer: "Trainer",
  receptionist: "Receptionist",
  member: "Member",
  coach: "Coach",
};

function initials(name) {
  return (name || "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
}

export default function OrganizationSwitcher() {
  const { session, logout } = useAuth();
  const { user } = session;
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [activeOrgId, setActiveOrgIdState] = useState(() => getActiveOrganizationId());
  const box = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await fetchMyOrganizations();
        if (!cancelled) {
          setOrganizations(data);
          setLoading(false);
          // Auto-select first org if none selected
          if (!activeOrgId && data.length > 0) {
            const firstId = String(data[0].id);
            setActiveOrganizationId(firstId);
            setActiveOrgIdState(firstId);
          }
        }
      } catch {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [activeOrgId]);

  const activeOrg = organizations.find((o) => String(o.id) === String(activeOrgId));

  async function handleSwitch(orgId) {
    setActiveOrganizationId(String(orgId));
    setActiveOrgIdState(String(orgId));
    setOpen(false);
    // Force page reload to refresh org-scoped data
    window.location.reload();
  }

  // Hide completely if user has 0 or 1 organizations
  if (loading || organizations.length <= 1) {
    return null;
  }

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 transition-colors duration-150 hover:bg-slate-800"
        aria-label="Switch organization"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15">
          {activeOrg ? (
            <span className="text-sm font-semibold text-emerald-400">{initials(activeOrg.name)}</span>
          ) : (
            <Building2 size={16} className="text-slate-400" />
          )}
        </span>
        <span className="hidden truncate max-w-[160px] md:block text-slate-100">{activeOrg?.name}</span>
        {activeOrg && (
          <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-400">
            {(() => { const Icon = ROLE_ICON[activeOrg.role] || Building2; return <Icon size={12} />; })()}
            {ROLE_LABEL[activeOrg.role] || activeOrg.role}
          </span>
        )}
        <ChevronDown size={16} className="text-slate-500" />
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-xl">
          <div className="px-3 py-2 border-b border-slate-800">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Your Organizations</p>
          </div>
          <ul className="divide-y divide-slate-800 max-h-64 overflow-y-auto">
            {organizations.map((org) => {
              const isActive = String(org.id) === String(activeOrgId);
              const Icon = ROLE_ICON[org.role] || Building2;
              return (
                <li key={org.id}>
                  <button
                    onClick={() => handleSwitch(org.id)}
                    disabled={isActive}
                    className={`flex w-full items-center gap-3 px-3 py-3 text-left transition-colors duration-150 ${
                      isActive
                        ? "bg-emerald-500/10 text-emerald-400 cursor-default"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800">
                      <span className="text-sm font-semibold text-slate-100">{initials(org.name)}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-100">{org.name}</p>
                      <p className="truncate text-xs text-slate-500 capitalize">{org.role}</p>
                    </div>
                    {isActive && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500">
                        <UserCheck size={10} className="text-slate-900" />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
