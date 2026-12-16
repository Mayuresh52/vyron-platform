import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  MessageCircle,
  MoreHorizontal,
  UserCheck,
  UserX,
  Zap,
} from "lucide-react";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";
import { formatDate, formatMoney } from "../format";
import { whatsappLink } from "../whatsapp";

const FILTERS = [
  { key: "all", label: "All", params: { is_active: "true" } },
  { key: "active", label: "Active plan", params: { is_active: "true", status: "active" } },
  { key: "upcoming", label: "Upcoming", params: { is_active: "true", status: "upcoming" } },
  { key: "expiring", label: "Expiring soon", params: { is_active: "true", status: "expiring" } },
  { key: "expired", label: "Expired", params: { is_active: "true", status: "expired" } },
  { key: "dues", label: "Has dues", params: { is_active: "true", has_dues: "true" }, deskOnly: true },
  { key: "no_plan", label: "No plan", params: { is_active: "true", status: "no_plan" } },
  { key: "birthday", label: "Birthday", params: { is_active: "true", birthday: "today" }, deskOnly: true },
  { key: "deactivated", label: "Deactivated", params: { is_active: "false" } },
];

function initials(name) {
  return (name || "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
}

function Expiry({ sub }) {
  if (!sub) return <span className="text-slate-500">No plan</span>;
  if (sub.status === "upcoming") {
    return (
      <div>
        <p className="text-sky-400">Upcoming</p>
        <p className="text-xs text-slate-500">Starts {formatDate(sub.start_date)}</p>
      </div>
    );
  }
  const d = sub.days_left;
  if (d < 0) {
    return (
      <div>
        <p className="text-rose-400">Expired</p>
        <p className="text-xs text-slate-500">{formatDate(sub.end_date)}</p>
      </div>
    );
  }
  if (d <= 7) {
    return (
      <div>
        <p className="text-amber-400">{d === 0 ? "Expires today" : `Expires in ${d}d`}</p>
        <p className="text-xs text-slate-500">{formatDate(sub.end_date)}</p>
      </div>
    );
  }
  return (
    <div>
      <p className="text-emerald-400">Active</p>
      <p className="text-xs text-slate-500">{formatDate(sub.end_date)}</p>
    </div>
  );
}

function Dues({ member }) {
  if (!member.current_subscription) return <span className="text-slate-500">{"\u2014"}</span>;
  const due = Number(member.pending_due || 0);
  return due > 0 ? (
    <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-xs font-semibold text-red-400">
      {formatMoney(due)}
    </span>
  ) : (
    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-400">
      Paid
    </span>
  );
}

function CpPill({ member }) {
  if (typeof member.cp_balance !== "number") return null;
  return (
    <span className="mt-1 block">
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
          member.cp_balance > 0 ? "bg-amber-500/15 text-amber-400" : "bg-slate-700/60 text-slate-400"
        }`}
      >
        <Zap size={12} />
        {member.cp_balance} CP
      </span>
    </span>
  );
}

function reminderMessage(member, gymName) {
  const sub = member.current_subscription;
  const due = Number(member.pending_due || 0);
  if (due > 0) {
    return `Hi ${member.full_name}, a balance of ${formatMoney(due)} is pending at ${gymName}. Please clear it at the front desk. Thank you!`;
  }
  if (sub && sub.days_left < 0) {
    return `Hi ${member.full_name}, your ${sub.plan_name} membership at ${gymName} ended on ${formatDate(sub.end_date)}. Renew now and get back on track!`;
  }
  if (sub && sub.days_left <= 7) {
    return `Hi ${member.full_name}, your ${sub.plan_name} membership at ${gymName} ends on ${formatDate(sub.end_date)}. Renew soon so you do not miss a day!`;
  }
  return `Hi ${member.full_name}, this is ${gymName}. Hope your training is going well!`;
}

function birthdayMessage(member, gymName) {
  const first = (member.full_name || "").split(" ")[0] || "there";
  return `Happy Birthday ${first}! Wishing you a great year ahead full of health, strength and strong workouts. Thank you for being part of ${gymName}. Have a fantastic day!`;
}

function RowMenu({ member, canWrite, onToggle }) {
  const { can } = useAuth();
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    const click = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    const key = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", click);
      document.removeEventListener("keydown", key);
    };
  }, []);

  const item = "block w-full px-4 py-2.5 text-left text-sm text-slate-200 hover:bg-slate-800";
  return (
    <div ref={box} className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Actions for ${member.full_name}`}
        className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"
      >
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-xl">
          <Link to={`/members/${member.id}`} className={item}>View profile</Link>
          {canWrite && can("add_members") && member.is_active && (
            <Link to={`/members/${member.id}?renew=1`} className={item}>Renew plan</Link>
          )}
          {canWrite && can("collect_payments") && (
            <Link to={`/members/${member.id}?pay=1`} className={item}>Record payment</Link>
          )}
          {canWrite && can("add_members") && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onToggle(member, !member.is_active);
              }}
              className={`${item} border-t border-slate-800 ${member.is_active ? "text-red-400" : "text-emerald-400"}`}
            >
              {member.is_active ? "Deactivate" : "Reactivate"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function SortHeader({ label, field, sort, onSort, first }) {
  const Icon = sort === field ? ArrowUp : sort === `-${field}` ? ArrowDown : ArrowUpDown;
  const on = sort === field || sort === `-${field}`;
  return (
    <button
      type="button"
      onClick={() => onSort(field, first)}
      className={`flex items-center gap-1 font-medium hover:text-slate-100 ${on ? "text-emerald-400" : ""}`}
    >
      {label}
      <Icon size={14} />
    </button>
  );
}

function ReminderQueue({ members, gymName, birthday, onClose }) {
  const [i, setI] = useState(0);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const member = members[i];
  const message = member
    ? birthday
      ? birthdayMessage(member, gymName)
      : reminderMessage(member, gymName)
    : "";
  const href = member ? whatsappLink(member.phone, message) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-xl">
        {member ? (
          <>
            <p className="text-xs text-slate-400">
              {birthday ? "Birthday wish" : "Reminder"} {i + 1} of {members.length}
            </p>
            <div>
              <h2 className="text-lg font-semibold text-slate-100">{member.full_name}</h2>
              <p className="text-sm text-slate-400">{member.phone}</p>
            </div>
            <p className="rounded-lg bg-slate-800 p-3 text-sm text-slate-300">{message}</p>
            <div className="flex flex-wrap gap-3">
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setI(i + 1)}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-emerald-400"
                >
                  Open WhatsApp
                </a>
              ) : (
                <span className="text-sm text-red-400">No valid phone number</span>
              )}
              <button
                type="button"
                onClick={() => setI(i + 1)}
                className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-800"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-2 text-sm text-slate-400 hover:text-slate-200"
              >
                Stop
              </button>
            </div>
            <p className="text-xs text-slate-500">
              WhatsApp opens with the message typed. Check the number, press Send there, then
              come back here for the next member.
            </p>
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold text-slate-100">All done</h2>
            <p className="text-sm text-slate-400">You went through all {members.length} members.</p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-emerald-400"
            >
              Close
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function Actions({ member, canWrite, gymName, birthday, onToggle }) {
  const message = birthday ? birthdayMessage(member, gymName) : reminderMessage(member, gymName);
  const href = canWrite ? whatsappLink(member.phone, message) : null;
  return (
    <div className="flex items-center justify-end gap-1">
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={`WhatsApp ${member.full_name}`}
          aria-label={`WhatsApp ${member.full_name}`}
          className="rounded-lg p-2 text-emerald-400 hover:bg-emerald-500/15"
        >
          <MessageCircle size={18} />
        </a>
      )}
      <RowMenu member={member} canWrite={canWrite} onToggle={onToggle} />
    </div>
  );
}

const PAGE_SIZE = 25;

export default function Members() {
  const location = useLocation();
  const navigate = useNavigate();
  const { session, can } = useAuth();
  const role = session.role;
  const canDesk = role !== "trainer";
  const gymName = session.gym ? session.gym.name : "our gym";

  const [notice, setNotice] = useState(location.state?.notice ?? "");
  useEffect(() => {
    if (location.state?.notice) {
      navigate(location.pathname, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("");
  const [counts, setCounts] = useState(null);
  const [selected, setSelected] = useState({});
  const [queue, setQueue] = useState(null);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({ page });
    if (query) params.set("search", query);
    const chosen = FILTERS.find((f) => f.key === filter) || FILTERS[0];
    Object.entries(chosen.params).forEach(([k, v]) => params.set(k, v));
    if (sort) params.set("sort", sort);

    api(`/members/?${params}`)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError("");
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 404 && page > 1) setPage(1);
        else setError(errorText(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query, filter, sort, page, reload]);

  useEffect(() => {
    let cancelled = false;
    api("/members/counts/")
      .then((result) => {
        if (!cancelled) setCounts(result);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [reload]);

  function cycleSort(field, first) {
    const order = first === "desc" ? [`-${field}`, field, ""] : [field, `-${field}`, ""];
    const index = order.indexOf(sort);
    setSort(index === -1 ? order[0] : order[(index + 1) % 3]);
    setPage(1);
  }

  function toggleOne(member) {
    setSelected((current) => {
      const next = { ...current };
      if (next[member.id]) delete next[member.id];
      else next[member.id] = member;
      return next;
    });
  }

  function togglePage(checked) {
    setSelected((current) => {
      const next = { ...current };
      members.forEach((m) => {
        if (checked) next[m.id] = m;
        else delete next[m.id];
      });
      return next;
    });
  }

  async function setActive(member, active) {
    if (!active && !window.confirm(`Deactivate ${member.full_name}? Their history is kept.`)) {
      return;
    }
    setError("");
    try {
      await api(`/members/${member.id}/`, { method: "PATCH", body: { is_active: active } });
      setNotice(active ? `${member.full_name} reactivated.` : `${member.full_name} deactivated.`);
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function bulkReactivate() {
    const targets = selectedList.filter((m) => !m.is_active);
    if (targets.length === 0) return;
    setError("");
    setBulkBusy(true);
    try {
      const outcomes = await Promise.allSettled(
        targets.map((m) => api(`/members/${m.id}/`, { method: "PATCH", body: { is_active: true } }))
      );
      const okCount = outcomes.filter((o) => o.status === "fulfilled").length;
      const failCount = outcomes.length - okCount;
      setSelected({});
      if (okCount > 0) {
        setNotice(
          okCount === 1
            ? `${targets[0].full_name} reactivated.`
            : `${okCount} members reactivated.`
        );
      }
      if (failCount > 0) {
        setError(`${failCount} member(s) could not be reactivated.`);
      }
    } finally {
      setBulkBusy(false);
      setReload((n) => n + 1);
    }
  }

  async function bulkDeactivate() {
    const targets = selectedList.filter((m) => m.is_active);
    if (targets.length === 0) return;
    const promptText =
      targets.length === 1
        ? `Deactivate ${targets[0].full_name}? Their history is kept.`
        : `Deactivate ${targets.length} selected members? Their history is kept.`;
    if (!window.confirm(promptText)) return;
    setError("");
    setBulkBusy(true);
    try {
      const outcomes = await Promise.allSettled(
        targets.map((m) => api(`/members/${m.id}/`, { method: "PATCH", body: { is_active: false } }))
      );
      const okCount = outcomes.filter((o) => o.status === "fulfilled").length;
      const failCount = outcomes.length - okCount;
      setSelected({});
      if (okCount > 0) {
        setNotice(
          okCount === 1
            ? `${targets[0].full_name} deactivated.`
            : `${okCount} members deactivated.`
        );
      }
      if (failCount > 0) {
        setError(`${failCount} member(s) could not be deactivated.`);
      }
    } finally {
      setBulkBusy(false);
      setReload((n) => n + 1);
    }
  }

  const members = data?.results ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.count / PAGE_SIZE)) : 1;
  const visibleFilters = FILTERS.filter((f) => canDesk || !f.deskOnly);
  const birthdayMode = filter === "birthday";
  const selectedList = Object.values(selected);
  const activeSelectedCount = selectedList.filter((m) => m.is_active).length;
  const inactiveSelectedCount = selectedList.filter((m) => !m.is_active).length;
  const selectedOnPage = members.filter((m) => selected[m.id]).length;
  const allOnPageSelected = members.length > 0 && selectedOnPage === members.length;
  const someOnPageSelected = selectedOnPage > 0 && !allOnPageSelected;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold text-emerald-400">
          {role === "trainer" ? "My members" : "Members"}
        </h1>
        {data && (
          <span className="rounded-full bg-slate-700 px-2.5 py-0.5 text-xs font-medium text-slate-300">
            {data.count}
          </span>
        )}
      </div>

      {notice && <p className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-400">{error}</p>}

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by name, phone or email"
        className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
      />

      <div className="flex flex-wrap gap-2 text-sm">
        {visibleFilters.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => {
              setFilter(f.key);
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1.5 ${
              filter === f.key
                ? "border-emerald-500 bg-emerald-500/15 text-emerald-400"
                : "border-slate-700 text-slate-300 hover:bg-slate-800"
            }`}
          >
            {f.label}
            {counts && counts[f.key] !== undefined ? ` (${counts[f.key]})` : ""}
          </button>
        ))}
      </div>

      {canDesk && selectedList.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm">
          <span className="font-medium text-emerald-400">{selectedList.length} selected</span>
          <button
            type="button"
            onClick={() => setQueue(selectedList)}
            className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-900 hover:bg-emerald-400"
          >
            {birthdayMode ? "Send birthday wishes" : "WhatsApp reminders"}
          </button>
          {can("add_members") && inactiveSelectedCount > 0 && (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={bulkReactivate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-slate-900/80 px-3 py-1.5 font-semibold text-emerald-300 hover:bg-slate-800 disabled:opacity-50"
            >
              <UserCheck size={15} />
              {bulkBusy ? "Working..." : `Reactivate (${inactiveSelectedCount})`}
            </button>
          )}
          {can("add_members") && activeSelectedCount > 0 && (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={bulkDeactivate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
            >
              <UserX size={15} />
              {bulkBusy ? "Working..." : `Deactivate (${activeSelectedCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelected({})}
            className="text-slate-400 hover:text-slate-200"
          >
            Clear
          </button>
        </div>
      )}
      {queue && (
        <ReminderQueue
          members={queue}
          gymName={gymName}
          birthday={birthdayMode}
          onClose={() => setQueue(null)}
        />
      )}

      {data === null && loading ? (
        <p className="text-slate-400">Loading...</p>
      ) : members.length === 0 ? (
        <p className="text-slate-400">
          {query
            ? "No members match your search."
            : birthdayMode
              ? "No birthdays today."
              : "No members here."}
        </p>
      ) : (
        <>
          <table className="hidden w-full text-left text-sm md:table">
            <thead className="text-slate-400">
              <tr>
                {canDesk && (
                  <th className="w-8 pb-2">
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = someOnPageSelected;
                      }}
                      onChange={(e) => togglePage(e.target.checked)}
                      aria-label="Select all on this page"
                    />
                  </th>
                )}
                <th className="pb-2 font-medium">Member</th>
                <th className="pb-2 font-medium">Phone</th>
                <th className="pb-2 font-medium">Plan</th>
                <th className="pb-2">
                  <SortHeader label="Expires" field="expires" first="asc" sort={sort} onSort={cycleSort} />
                </th>
                {canDesk && (
                  <th className="pb-2">
                    <SortHeader label="Dues" field="dues" first="desc" sort={sort} onSort={cycleSort} />
                  </th>
                )}
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {members.map((member) => (
                <tr key={member.id} className={selected[member.id] ? "bg-emerald-500/5" : ""}>
                  {canDesk && (
                    <td className="py-3 pr-2">
                      <input
                        type="checkbox"
                        checked={Boolean(selected[member.id])}
                        onChange={() => toggleOne(member)}
                        aria-label={`Select ${member.full_name}`}
                      />
                    </td>
                  )}
                  <td className="py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-700 text-xs font-semibold text-slate-200">
                        {initials(member.full_name)}
                      </span>
                      <div className="min-w-0">
                        <Link
                          to={`/members/${member.id}`}
                          className="font-medium hover:text-emerald-400 hover:underline"
                        >
                          {member.full_name}
                        </Link>
                        {!member.is_active && (
                          <span className="ml-2 rounded-full bg-slate-700 px-2 py-0.5 text-xs text-slate-400">
                            Deactivated
                          </span>
                        )}
                        {member.email && (
                          <p className="truncate text-xs text-slate-500">{member.email}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 text-slate-300">{member.phone}</td>
                  <td className="py-3 text-slate-300">
                    {member.current_subscription ? member.current_subscription.plan_name : "\u2014"}
                    <CpPill member={member} />
                  </td>
                  <td className="py-3">
                    <Expiry sub={member.current_subscription} />
                  </td>
                  {canDesk && (
                    <td className="py-3">
                      <Dues member={member} />
                    </td>
                  )}
                  <td className="py-3">
                    <Actions
                      member={member}
                      canWrite={canDesk}
                      gymName={gymName}
                      birthday={birthdayMode}
                      onToggle={setActive}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="space-y-3 md:hidden">
            {members.map((member) => (
              <li key={member.id} className="rounded-2xl bg-slate-800/50 p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-700 text-xs font-semibold text-slate-200">
                    {initials(member.full_name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link to={`/members/${member.id}`} className="font-semibold hover:text-emerald-400">
                      {member.full_name}
                    </Link>
                    {!member.is_active && (
                      <span className="ml-2 rounded-full bg-slate-700 px-2 py-0.5 text-xs text-slate-400">
                        Deactivated
                      </span>
                    )}
                    <p className="text-sm text-slate-400">{member.phone}</p>
                    {member.email && <p className="truncate text-xs text-slate-500">{member.email}</p>}
                  </div>
                  <Actions
                    member={member}
                    canWrite={canDesk}
                    gymName={gymName}
                    birthday={birthdayMode}
                    onToggle={setActive}
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="text-slate-300">
                    {member.current_subscription ? member.current_subscription.plan_name : "No plan"}
                  </span>
                  {member.current_subscription && <Expiry sub={member.current_subscription} />}
                  {canDesk && <Dues member={member} />}
                  <CpPill member={member} />
                </div>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between text-sm text-slate-400">
            <span>
              Showing {(page - 1) * PAGE_SIZE + 1}{"\u2013"}{Math.min(page * PAGE_SIZE, data.count)} of{" "}
              {data.count} {"\u00b7"} page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                disabled={!data.previous}
                onClick={() => setPage(page - 1)}
                className="rounded-lg border border-slate-700 px-3 py-1 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={!data.next}
                onClick={() => setPage(page + 1)}
                className="rounded-lg border border-slate-700 px-3 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}