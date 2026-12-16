import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CreditCard, Search, User } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../AuthContext";
import { formatMoney } from "../format";

const PAGES = [
  { title: "Payments", sub: "Pending dues and recent payments", to: "/payments", perms: ["view_payments"] },
  { title: "Check-in", sub: "Record gym attendance", to: "/checkin", perms: ["check_in"] },
  { title: "Add member", sub: "Register a new member", to: "/members/new", perms: ["add_members"] },
  { title: "Members", sub: "All gym members", to: "/members" },
  { title: "Plans", sub: "Membership plans and prices", to: "/plans", perms: ["manage_plans", "add_members", "collect_payments"] },
  { title: "Workouts", sub: "Workout plans", to: "/workouts" },
  { title: "Import", sub: "Bulk import members", to: "/import", ownerOnly: true },
  { title: "Staff", sub: "Receptionists and trainers", to: "/staff", ownerOnly: true },
  { title: "Rewards", sub: "CP rewards and coupons", to: "/rewards", ownerOnly: true },
  { title: "Statistics", sub: "Growth, retention and revenue", to: "/statistics", perms: ["view_revenue"] },
  { title: "Settings", sub: "Gym details, roles, card check-in", to: "/settings", ownerOnly: true },
];

const TONE = {
  Members: "bg-emerald-500/15 text-emerald-400",
  Plans: "bg-violet-500/15 text-violet-400",
  Pages: "bg-sky-500/15 text-sky-400",
};

const EMPTY = { members: [], plans: [] };

export default function SearchBox({ role }) {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [q, setQ] = useState("");
  const [found, setFound] = useState(EMPTY);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef(null);
  const box = useRef(null);

  const term = q.trim();
  const shown = term.length >= 2 ? found : EMPTY;

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (input.current) input.current.focus();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const onClick = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    if (term.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      api(`/reports/search/?q=${encodeURIComponent(term)}`)
        .then((data) => {
          if (!cancelled) setFound(data);
        })
        .catch(() => {});
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [term]);

  const items = useMemo(() => {
    const list = [];
    shown.members.forEach((m) =>
      list.push({
        key: `m${m.id}`,
        group: "Members",
        icon: User,
        title: m.full_name,
        sub: `${m.phone}${m.is_active ? "" : " \u00b7 Inactive"}`,
        to: `/members/${m.id}`,
      })
    );
    shown.plans.forEach((p) =>
      list.push({
        key: `p${p.id}`,
        group: "Plans",
        icon: CreditCard,
        title: p.name,
        sub: `${p.duration_days} days \u00b7 ${formatMoney(p.price)}`,
        to: `/plans/${p.id}`,
      })
    );
    const low = term.toLowerCase();
    if (low) {
      PAGES.filter(
        (pg) =>
          (!pg.ownerOnly || role === "owner") &&
          (!pg.perms || can(...pg.perms)) &&
          (pg.title + " " + pg.sub).toLowerCase().includes(low)
      ).forEach((pg) =>
        list.push({
          key: `g${pg.to}`,
          group: "Pages",
          icon: ArrowRight,
          title: pg.title,
          sub: pg.sub,
          to: pg.to,
        })
      );
    }
    return list;
  }, [shown, term, role, can]);

  function go(item) {
    navigate(item.to);
    setOpen(false);
    setQ("");
    if (input.current) input.current.blur();
  }

  function onKeyDown(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      if (items[active]) go(items[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
      e.currentTarget.blur();
    }
  }

  return (
    <div ref={box} className="relative hidden w-full max-w-xl md:block lg:max-w-2xl">
      <Search
        size={18}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
      />
      <input
        ref={input}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search members, plans, pages"
        aria-label="Search"
        autoComplete="off"
        className="h-10 w-full rounded-xl border border-slate-700 bg-slate-800 pl-10 pr-16 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
      />
      {!q && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-slate-700 px-1.5 py-0.5 text-[11px] text-slate-400">
          Ctrl K
        </span>
      )}

      {open && term.length >= 1 && (
        <div className="absolute left-0 right-0 top-full z-30 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 shadow-xl">
          {items.length === 0 ? (
            <p className="px-4 py-5 text-sm text-slate-400">
              {term.length < 2
                ? "Type at least 2 letters to search members and plans."
                : `No matches for "${term}".`}
            </p>
          ) : (
            <ul className="py-2">
              {items.map((it, i) => (
                <Fragment key={it.key}>
                  {(i === 0 || items[i - 1].group !== it.group) && (
                    <li className="px-4 pb-1 pt-3 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                      {it.group}
                    </li>
                  )}
                  <li>
                    <button
                      type="button"
                      onClick={() => go(it)}
                      onMouseEnter={() => setActive(i)}
                      className={`flex w-full items-center gap-3 px-4 py-2 text-left ${
                        i === active ? "bg-slate-800" : ""
                      }`}
                    >
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TONE[it.group]}`}>
                        <it.icon size={16} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-slate-100">{it.title}</span>
                        <span className="block truncate text-xs text-slate-400">{it.sub}</span>
                      </span>
                    </button>
                  </li>
                </Fragment>
              ))}
            </ul>
          )}
          <p className="border-t border-slate-800 px-4 py-2 text-[11px] text-slate-500">
            Use the arrow keys and Enter. Esc closes.
          </p>
        </div>
      )}
    </div>
  );
}