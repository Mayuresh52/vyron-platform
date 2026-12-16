import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Dumbbell,
  Eye,
  EyeOff,
  Headset,
  KeyRound,
  Mail,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  X,
  Zap,
} from "lucide-react";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";

/* ---------- small helpers ---------- */

const inputClass =
  "w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none";

const ROLE_LABEL = { receptionist: "Receptionist", trainer: "Trainer" };
const ROLE_BADGE = {
  receptionist: "border border-sky-500/25 bg-sky-500/15 text-sky-300",
  trainer: "border border-violet-500/25 bg-violet-500/15 text-violet-300",
};

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function lastLogin(value) {
  if (!value) return "Never logged in";
  const d = new Date(value);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const now = new Date();
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `Today, ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function initials(name) {
  const letters = (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
  return letters || "?";
}

function domainFor(code) {
  const clean = String(code || "gym")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-");
  return `${clean}.gym`;
}

function buildLoginId(typed, code) {
  const value = typed.trim().toLowerCase().replace(/\s+/g, "");
  if (!value) return "";
  if (value.includes("@")) return value;
  return `${value}@${domainFor(code)}`;
}

// Password generator: 10 characters, no look-alike letters (no 0/O, 1/l/I), always letters and digits.
const LOWER = "abcdefghjkmnpqrstuvwxyz";
const UPPER = "ACDEFGHJKLMNPQRTUVWXY";
const DIGITS = "346789";

function randomInt(max) {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return bytes[0] % max;
}

function pick(chars) {
  return chars[randomInt(chars.length)];
}

function generatePassword() {
  const chars = [pick(UPPER), pick(UPPER), pick(DIGITS), pick(DIGITS), pick(DIGITS)];
  while (chars.length < 10) chars.push(pick(LOWER + UPPER + DIGITS));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/* ---------- reusable pieces ---------- */

function Modal({ title, subtitle, onClose, busy = false, children }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 backdrop-blur-xs sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl sm:max-w-lg sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] pb-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-100 sm:text-lg">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

function ConfirmModal({ title, message, confirmLabel, danger, busy, onConfirm, onCancel }) {
  return (
    <Modal title={title} onClose={onCancel} busy={busy}>
      <p className="mt-3 text-xs leading-relaxed text-slate-300 sm:text-sm">{message}</p>
      <div className="mt-6 flex justify-end gap-2.5 border-t border-white/[0.07] pt-3.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50 ${
            danger
              ? "bg-rose-500 text-white hover:bg-rose-400"
              : "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
          }`}
        >
          {busy ? "Working..." : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

function PasswordField({ label, value, onChange }) {
  const id = useId();
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!value) return;
    if (await copyText(value)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }

  function generate() {
    onChange(generatePassword());
    setShow(true);
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-slate-300">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          required
          type={show ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          className={`${inputClass} pr-10`}
        />
        <button
          type="button"
          onClick={() => setShow((current) => !current)}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-400 hover:text-slate-100"
        >
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500">Not too common, not only digits.</p>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={generate}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/[0.08]"
          >
            <Sparkles size={12} className="text-emerald-400" /> Generate
          </button>
          <button
            type="button"
            onClick={copy}
            disabled={!value}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/[0.08] disabled:opacity-40"
          >
            {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
    </div>
  );
}

function RowMenu({ items, disabled, label }) {
  const buttonRef = useRef(null);
  const [pos, setPos] = useState(null);

  useEffect(() => {
    if (!pos) return undefined;
    const close = () => setPos(null);
    function onKey(event) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [pos]);

  function toggle() {
    if (pos) {
      setPos(null);
      return;
    }
    const rect = buttonRef.current.getBoundingClientRect();
    const menuHeight = items.length * 40 + 16;
    const top =
      rect.bottom + menuHeight > window.innerHeight ? rect.top - menuHeight - 4 : rect.bottom + 4;
    setPos({ top, right: window.innerWidth - rect.right });
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        disabled={disabled}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={Boolean(pos)}
        className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-slate-100 disabled:opacity-50"
      >
        <MoreHorizontal size={17} />
      </button>
      {pos &&
        createPortal(
          <>
            <div className="fixed inset-0 z-40" onMouseDown={() => setPos(null)} />
            <div
              role="menu"
              style={{ top: pos.top, right: pos.right }}
              className="fixed z-50 w-60 rounded-xl border border-white/10 bg-slate-900 p-1.5 shadow-2xl"
            >
              {items.map((item) =>
                item.divider ? (
                  <div key={item.key} className="my-1 h-px bg-white/[0.07]" />
                ) : (
                  <button
                    key={item.key}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPos(null);
                      item.onClick();
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition hover:bg-white/[0.07] ${
                      item.danger ? "text-rose-400" : "text-slate-200"
                    }`}
                  >
                    <item.Icon size={15} className="shrink-0" />
                    {item.label}
                  </button>
                )
              )}
            </div>
          </>,
          document.body
        )}
    </>
  );
}

/* ---------- Trainer member assignments modal ---------- */

function TrainerMembersModal({ trainer, assignments, onClose, onChanged }) {
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) {
      setMatches([]);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api(`/members/?${new URLSearchParams({ search: q, is_active: "true" })}`)
        .then((r) => {
          if (!cancelled) setMatches((r.results || []).slice(0, 6));
        })
        .catch(() => {});
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  async function assignMember(member) {
    setBusy(true);
    setError("");
    try {
      await api("/trainer-assignments/", {
        method: "POST",
        body: { member: member.id, trainer: trainer.id },
      });
      setSearch("");
      setMatches([]);
      onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function unassign(assignmentId) {
    setBusy(true);
    setError("");
    try {
      await api(`/trainer-assignments/${assignmentId}/unassign/`, { method: "POST" });
      onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Assigned Members · ${trainer.full_name}`}
      subtitle="Trainers can only view and build workouts for members assigned to them"
      onClose={onClose}
      busy={busy}
    >
      <div className="mt-4 space-y-4">
        {/* Search to assign a new member */}
        <div className="space-y-2">
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search active member by name or phone to assign..."
              className={`${inputClass} pl-9`}
            />
          </div>

          {matches.length > 0 && (
            <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/10 bg-slate-950">
              {matches.map((m) => {
                const alreadyAssigned = assignments.some((a) => a.member === m.id);
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      disabled={busy || alreadyAssigned}
                      onClick={() => assignMember(m)}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs transition hover:bg-emerald-500/10 disabled:opacity-50"
                    >
                      <div>
                        <p className="font-semibold text-slate-100">{m.full_name}</p>
                        <p className="text-[11px] text-slate-400">{m.phone}</p>
                      </div>
                      <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                        {alreadyAssigned ? "Assigned" : "+ Assign"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {error && (
          <p className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </p>
        )}

        {/* Currently assigned list */}
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Currently Assigned ({assignments.length})
          </p>

          {assignments.length === 0 ? (
            <div className="rounded-xl border border-white/[0.06] bg-slate-950/50 py-6 text-center text-xs text-slate-400">
              No members assigned to {trainer.full_name} yet.
            </div>
          ) : (
            <ul className="max-h-60 divide-y divide-white/[0.06] overflow-y-auto rounded-xl border border-white/[0.08] bg-slate-950/60">
              {assignments.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/members/${a.member}`}
                      className="truncate font-semibold text-slate-100 hover:text-emerald-400"
                    >
                      {a.member_name || `Member #${a.member}`}
                    </Link>
                    {a.member_phone && (
                      <p className="text-[11px] text-slate-400">{a.member_phone}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => unassign(a.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    <UserMinus size={12} /> Unassign
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end border-t border-white/[0.07] pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- Add staff modal ---------- */

function AddStaffModal({ gymCode, onClose, onChanged }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [loginPart, setLoginPart] = useState("");
  const [password, setPassword] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [role, setRole] = useState("receptionist");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null);
  const [copied, setCopied] = useState(false);

  const loginId = buildLoginId(loginPart, gymCode);
  const typedHasAt = loginPart.includes("@");

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "login") {
        await api("/staff/create/", {
          method: "POST",
          body: { full_name: name.trim(), email: loginId, password, role },
        });
        setCreated({ loginId, password, name: name.trim() });
      } else {
        await api("/staff/invitations/", {
          method: "POST",
          body: { email: inviteEmail.trim(), role },
        });
        setCreated({ invited: inviteEmail.trim() });
      }
      onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function copyCredentials() {
    const text = `Login ID: ${created.loginId}\nPassword: ${created.password}`;
    if (await copyText(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }

  if (created) {
    return (
      <Modal title={created.invited ? "Invitation Sent" : "Staff Account Created"} onClose={onClose}>
        {created.invited ? (
          <p className="mt-3 text-xs leading-relaxed text-slate-300 sm:text-sm">
            An email with an acceptance link was sent to{" "}
            <span className="font-semibold text-white">{created.invited}</span>. The link works for 72 hours.
            You can track its status under Invitations.
          </p>
        ) : (
          <>
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              Share these credentials with <span className="font-semibold text-white">{created.name}</span> now. The password cannot be viewed again later (you can set a new one anytime from the row menu).
            </p>
            <dl className="mt-4 space-y-3 rounded-xl border border-white/10 bg-slate-950/75 p-4 text-xs">
              <div>
                <dt className="text-[11px] uppercase tracking-wider text-slate-500">Login ID</dt>
                <dd className="mt-0.5 break-all text-sm font-bold text-slate-100">{created.loginId}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wider text-slate-500">Password</dt>
                <dd className="mt-0.5 break-all font-mono text-sm font-bold text-emerald-400">
                  {created.password}
                </dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={copyCredentials}
              className="mt-3 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.08]"
            >
              {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              {copied ? "Copied to clipboard" : "Copy Login ID & Password"}
            </button>
          </>
        )}
        <div className="mt-6 flex justify-end border-t border-white/[0.07] pt-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            Done
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Add Staff Member" onClose={onClose} busy={busy}>
      <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-slate-950/80 p-1">
        {[
          { key: "login", label: "Instant Login", Icon: Zap },
          { key: "invite", label: "Email Invite", Icon: Mail },
        ].map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            aria-pressed={mode === key}
            onClick={() => {
              setMode(key);
              setError("");
            }}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              mode === key
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-400">
        {mode === "login"
          ? "No personal email required. Create an instant desk or trainer login ID and password."
          : "Sends a 72-hour acceptance link to their email so they can set their own password."}
      </p>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={submit} className="mt-4 space-y-4">
        {mode === "login" ? (
          <>
            <Field
              label="Full Name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Priya Patil"
            />
            <div>
              <span className="mb-1 block text-xs font-semibold text-slate-300">Login ID</span>
              <div className="flex items-center rounded-xl border border-white/10 bg-slate-950/80 focus-within:border-emerald-400">
                <input
                  required
                  value={loginPart}
                  onChange={(event) => setLoginPart(event.target.value)}
                  placeholder="reception1"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label="Login ID"
                  className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none"
                />
                {!typedHasAt && (
                  <span className="shrink-0 pr-3 text-xs text-slate-500">
                    @{domainFor(gymCode)}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {loginId ? (
                  <>
                    Sign-in ID: <span className="break-all font-medium text-slate-300">{loginId}</span>
                  </>
                ) : (
                  "Type a short username—the gym domain is appended automatically."
                )}
              </p>
            </div>
            <PasswordField label="Password" value={password} onChange={setPassword} />
          </>
        ) : (
          <Field
            label="Email Address"
            type="email"
            required
            value={inviteEmail}
            onChange={(event) => setInviteEmail(event.target.value)}
            placeholder="staff@example.com"
          />
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">Role</label>
          <select value={role} onChange={(event) => setRole(event.target.value)} className={inputClass}>
            <option value="receptionist">Receptionist — Front desk, check-ins, members & payments</option>
            <option value="trainer">Trainer — Assigned members & workout plans</option>
          </select>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-white/[0.07] pt-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy
              ? mode === "login"
                ? "Creating..."
                : "Sending..."
              : mode === "login"
                ? "Create Account"
                : "Send Invitation"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Reset password modal ---------- */

function ResetPasswordModal({ person, onClose }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/staff/members/${person.id}/reset-password/`, {
        method: "POST",
        body: { password },
      });
      setDone(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function copyCredentials() {
    const text = `Login ID: ${person.email}\nPassword: ${password}`;
    if (await copyText(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }

  if (done) {
    return (
      <Modal title="Password Changed" onClose={onClose}>
        <p className="mt-3 text-xs text-slate-300">
          Share the new password with <span className="font-semibold text-white">{person.full_name}</span>.
        </p>
        <dl className="mt-4 space-y-3 rounded-xl border border-white/10 bg-slate-950/75 p-4 text-xs">
          <div>
            <dt className="text-[11px] uppercase tracking-wider text-slate-500">Login ID</dt>
            <dd className="mt-0.5 break-all text-sm font-bold text-slate-100">{person.email}</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wider text-slate-500">New Password</dt>
            <dd className="mt-0.5 break-all font-mono text-sm font-bold text-emerald-400">{password}</dd>
          </div>
        </dl>
        <button
          type="button"
          onClick={copyCredentials}
          className="mt-3 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.08]"
        >
          {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
          {copied ? "Copied" : "Copy Login ID & Password"}
        </button>
        <div className="mt-6 flex justify-end border-t border-white/[0.07] pt-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            Done
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={`Reset Password · ${person.full_name}`} onClose={onClose} busy={busy}>
      <p className="mt-3 text-xs text-slate-400">
        Set a new password. Their existing password stops working immediately.
      </p>
      {error && (
        <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      <form onSubmit={submit} className="mt-4 space-y-4">
        <PasswordField label="New Password" value={password} onChange={setPassword} />
        <div className="flex justify-end gap-2.5 border-t border-white/[0.07] pt-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy ? "Saving..." : "Change Password"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- the page ---------- */

export default function Staff() {
  const { session } = useAuth();
  const gymCode = session?.gym?.code;
  const invitationsRef = useRef(null);

  const [staff, setStaff] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all"); // all | receptionist | trainer | revoked
  const [invitationsOpen, setInvitationsOpen] = useState(() => {
    try {
      const saved = localStorage.getItem("gym-staff-invitations-open");
      return saved === null ? true : saved !== "0";
    } catch {
      return true;
    }
  });

  const [addOpen, setAddOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [trainerTarget, setTrainerTarget] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const [staffData, invitationData, assignmentData] = await Promise.all([
        api("/staff/members/"),
        api("/staff/invitations/"),
        api("/trainer-assignments/?is_active=true").catch(() => []),
      ]);
      setStaff(Array.isArray(staffData) ? staffData : staffData?.results || []);
      setInvitations(Array.isArray(invitationData) ? invitationData : invitationData?.results || []);
      const aList = Array.isArray(assignmentData) ? assignmentData : assignmentData?.results || [];
      setAssignments(aList);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function toggleInvitations(forceOpen = null) {
    const next = forceOpen !== null ? forceOpen : !invitationsOpen;
    setInvitationsOpen(next);
    try {
      localStorage.setItem("gym-staff-invitations-open", next ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  }

  async function runAction(id, request, okMessage) {
    setActionId(id);
    setError("");
    setSuccess("");
    try {
      await request();
      setSuccess(okMessage);
      await loadData(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setActionId(null);
      setConfirm(null);
    }
  }

  function runConfirmed() {
    if (!confirm) return;
    if (confirm.kind === "revoke") {
      runAction(
        `m-${confirm.member.id}`,
        () => api(`/staff/members/${confirm.member.id}/`, { method: "DELETE" }),
        `${confirm.member.full_name} can no longer log in.`
      );
    } else if (confirm.kind === "role") {
      runAction(
        `m-${confirm.member.id}`,
        () =>
          api(`/staff/members/${confirm.member.id}/`, {
            method: "PATCH",
            body: { role: confirm.role },
          }),
        `${confirm.member.full_name} is now a ${ROLE_LABEL[confirm.role].toLowerCase()}.`
      );
    } else if (confirm.kind === "invite") {
      runAction(
        `i-${confirm.invitation.id}`,
        () => api(`/staff/invitations/${confirm.invitation.id}/`, { method: "DELETE" }),
        "Invitation cancelled."
      );
    }
  }

  function confirmText() {
    if (!confirm) return null;
    if (confirm.kind === "revoke") {
      return {
        title: `Revoke Access · ${confirm.member.full_name}?`,
        message:
          "They will no longer be able to log in. Payments, check-ins, and workouts they recorded remain preserved in your gym history.",
        confirmLabel: "Revoke Access",
        danger: true,
        busy: actionId === `m-${confirm.member.id}`,
      };
    }
    if (confirm.kind === "role") {
      const toTrainer = confirm.role === "trainer";
      return {
        title: `Switch ${confirm.member.full_name} to ${ROLE_LABEL[confirm.role]}?`,
        message: toTrainer
          ? "They will lose front-desk screens (check-in, payments) and only see members assigned to them."
          : "They will gain front-desk access (check-in, members, and payments) and will no longer be restricted to assigned members.",
        confirmLabel: `Make ${ROLE_LABEL[confirm.role]}`,
        danger: false,
        busy: actionId === `m-${confirm.member.id}`,
      };
    }
    return {
      title: "Cancel Pending Invitation?",
      message: `The invitation link sent to ${confirm.invitation.email} will stop working immediately.`,
      confirmLabel: "Cancel Invitation",
      danger: true,
      busy: actionId === `i-${confirm.invitation.id}`,
    };
  }

  const activeStaff = staff.filter((m) => m.is_active);
  const activeReceptionists = activeStaff.filter((m) => m.role === "receptionist").length;
  const activeTrainers = activeStaff.filter((m) => m.role === "trainer").length;
  const pendingInvites = invitations.filter(
    (inv) => !inv.accepted_at && new Date(inv.expires_at) > new Date()
  ).length;
  const acceptedInvites = invitations.filter((inv) => inv.accepted_at).length;
  const expiredInvites = invitations.length - pendingInvites - acceptedInvites;

  const assignmentsByTrainer = useMemo(() => {
    const map = {};
    for (const a of assignments) {
      (map[a.trainer] = map[a.trainer] || []).push(a);
    }
    return map;
  }, [assignments]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...staff]
      .sort((a, b) => Number(b.is_active) - Number(a.is_active))
      .filter((m) => {
        if (roleFilter === "receptionist" && (!m.is_active || m.role !== "receptionist"))
          return false;
        if (roleFilter === "trainer" && (!m.is_active || m.role !== "trainer")) return false;
        if (roleFilter === "revoked" && m.is_active) return false;
        if (q) {
          return (
            (m.full_name || "").toLowerCase().includes(q) ||
            (m.email || "").toLowerCase().includes(q)
          );
        }
        return true;
      });
  }, [staff, roleFilter, search]);

  const confirmInfo = confirmText();

  return (
    <div className="space-y-5">
      {/* 1. COMPACT COMMAND HEADER */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
              Staff & Team
            </h1>
            <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              {activeStaff.length} Active
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Manage receptionists, trainers, login credentials, and trainer-member assignments
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/settings"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/85 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-white/20"
          >
            <ShieldCheck size={14} className="text-emerald-400" />
            <span className="hidden sm:inline">Roles & Access</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setSuccess("");
              setAddOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-400"
          >
            <Plus size={15} /> Add Staff
          </button>
        </div>
      </header>

      {/* 2. INTERACTIVE 4-CARD TEAM TELEMETRY STRIP */}
      <section aria-label="Team overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setRoleFilter("all")}
          className={`group rounded-xl border p-4 text-left transition ${
            roleFilter === "all"
              ? "border-emerald-500/45 bg-slate-900 ring-1 ring-emerald-500/20"
              : "border-white/[0.07] bg-slate-900/80 hover:border-emerald-500/35"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active Staff
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <Users size={15} />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-white">{activeStaff.length}</p>
          <p className="mt-1 text-[11px] text-slate-400">Total active team accounts</p>
        </button>

        <button
          type="button"
          onClick={() => setRoleFilter("receptionist")}
          className={`group rounded-xl border p-4 text-left transition ${
            roleFilter === "receptionist"
              ? "border-sky-500/45 bg-slate-900 ring-1 ring-sky-500/20"
              : "border-white/[0.07] bg-slate-900/80 hover:border-sky-500/35"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Receptionists
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <Headset size={15} />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-sky-400">
            {activeReceptionists}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Front-desk & billing access</p>
        </button>

        <button
          type="button"
          onClick={() => setRoleFilter("trainer")}
          className={`group rounded-xl border p-4 text-left transition ${
            roleFilter === "trainer"
              ? "border-violet-500/45 bg-slate-900 ring-1 ring-violet-500/20"
              : "border-white/[0.07] bg-slate-900/80 hover:border-violet-500/35"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Trainers
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
              <Dumbbell size={15} />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-violet-300">{activeTrainers}</p>
          <p className="mt-1 text-[11px] text-slate-400">
            {assignments.length} member{assignments.length === 1 ? "" : "s"} assigned
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            toggleInvitations(true);
            requestAnimationFrame(() => {
              invitationsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            });
          }}
          className="group rounded-xl border border-white/[0.07] bg-slate-900/80 p-4 text-left transition hover:border-amber-500/35"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Pending Invites
            </span>
            <div className="flex items-center gap-1">
              <ArrowUpRight
                size={13}
                className="text-slate-500 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-amber-400"
              />
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                <Mail size={15} />
              </span>
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-amber-300">{pendingInvites}</p>
          <p className="mt-1 text-[11px] text-slate-400">Click to view invitations</p>
        </button>
      </section>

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

      {success && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />
            {success}
          </span>
          <button type="button" onClick={() => setSuccess("")} className="p-1 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {/* 3. STAFF DIRECTORY */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-slate-900/80">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-2 text-sm font-bold uppercase tracking-wider text-slate-200">
              Staff Directory
            </h2>

            <div className="inline-flex flex-wrap rounded-xl border border-white/[0.07] bg-slate-950/75 p-1 text-xs">
              {[
                { id: "all", label: "All" },
                { id: "receptionist", label: "Receptionists" },
                { id: "trainer", label: "Trainers" },
                { id: "revoked", label: "Revoked" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRoleFilter(t.id)}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    roleFilter === t.id
                      ? "bg-emerald-500 text-slate-950"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search
                size={13}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or login ID..."
                className="w-44 rounded-xl border border-white/10 bg-slate-950/75 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500/50 focus:outline-none sm:w-56"
              />
            </div>

            <button
              type="button"
              onClick={() => loadData()}
              disabled={loading}
              aria-label="Refresh staff list"
              title="Refresh"
              className="rounded-xl border border-white/10 bg-slate-950/75 p-2 text-slate-400 transition hover:bg-white/5 hover:text-white disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((row) => (
              <div key={row} className="skeleton h-14 rounded-xl" />
            ))}
          </div>
        ) : staff.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-slate-400">
            <p className="text-sm font-semibold text-slate-200">No staff members yet</p>
            <p className="mt-1">
              Create instant logins for your front desk or invite trainers via email.
            </p>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Plus size={14} /> Add First Staff Member
            </button>
          </div>
        ) : filteredStaff.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-400">
            No staff accounts match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Staff Member</th>
                  <th className="px-3 py-3.5 font-semibold">Role</th>
                  <th className="px-3 py-3.5 font-semibold">Scope / Workload</th>
                  <th className="px-3 py-3.5 font-semibold">Status</th>
                  <th className="px-3 py-3.5 font-semibold">Last Login</th>
                  <th className="w-14 px-3 py-3.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filteredStaff.map((member) => {
                  const busy = actionId === `m-${member.id}`;
                  const otherRole = member.role === "trainer" ? "receptionist" : "trainer";
                  const trainerMembers = assignmentsByTrainer[member.id] || [];

                  return (
                    <tr
                      key={member.id}
                      className={`transition-colors hover:bg-white/[0.02] ${
                        member.is_active ? "" : "opacity-55"
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/25">
                            {initials(member.full_name)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-100">
                              {member.full_name}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">{member.email}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            ROLE_BADGE[member.role] || "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {ROLE_LABEL[member.role] || member.role}
                        </span>
                      </td>

                      <td className="px-3 py-3.5">
                        {member.role === "trainer" && member.is_active ? (
                          <button
                            type="button"
                            onClick={() => setTrainerTarget(member)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-violet-500/40 hover:text-violet-300"
                          >
                            <UserPlus size={12} className="text-violet-400" />
                            {trainerMembers.length} assigned
                          </button>
                        ) : (
                          <span className="text-slate-400">
                            {member.role === "receptionist" ? "Front-desk permissions" : "—"}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            member.is_active
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {member.is_active ? "Active" : "Revoked"}
                        </span>
                      </td>

                      <td className="px-3 py-3.5 text-slate-300">{lastLogin(member.last_login)}</td>

                      <td className="px-3 py-3.5 text-right">
                        {member.is_active && (
                          <RowMenu
                            label={`Actions for ${member.full_name}`}
                            disabled={busy}
                            items={[
                              ...(member.role === "trainer"
                                ? [
                                    {
                                      key: "assign",
                                      label: "Manage assigned members",
                                      Icon: UserCheck,
                                      onClick: () => setTrainerTarget(member),
                                    },
                                  ]
                                : []),
                              {
                                key: "reset",
                                label: "Reset password",
                                Icon: KeyRound,
                                onClick: () => setResetTarget(member),
                              },
                              {
                                key: "role",
                                label: `Change role to ${ROLE_LABEL[otherRole]}`,
                                Icon: UserCog,
                                onClick: () =>
                                  setConfirm({ kind: "role", member, role: otherRole }),
                              },
                              { key: "line", divider: true },
                              {
                                key: "revoke",
                                label: "Revoke access",
                                Icon: UserX,
                                danger: true,
                                onClick: () => setConfirm({ kind: "revoke", member }),
                              },
                            ]}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Permission Hint Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-slate-900/60 px-4 py-3 text-xs text-slate-400">
        <span>
          Role permissions (revenue visibility, plan editing, payment voiding) are configured by the owner.
        </span>
        <Link
          to="/settings"
          className="inline-flex items-center gap-1 font-semibold text-emerald-400 hover:text-emerald-300"
        >
          <Settings size={13} /> Configure Roles & Access →
        </Link>
      </div>

      {/* 4. INVITATIONS DRAWER */}
      <section
        ref={invitationsRef}
        className="overflow-hidden rounded-2xl border border-white/[0.08] bg-slate-900/80 scroll-mt-20"
      >
        <h2>
          <button
            type="button"
            onClick={() => toggleInvitations()}
            aria-expanded={invitationsOpen}
            className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-white/[0.02]"
          >
            <span className="flex items-center gap-2.5">
              <Mail size={15} className="text-slate-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Email Invitations
              </span>
              <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[11px] font-bold text-slate-300">
                {invitations.length}
              </span>
            </span>
            <ChevronDown
              size={18}
              className={`shrink-0 text-slate-400 transition-transform duration-200 ${
                invitationsOpen ? "rotate-180" : ""
              }`}
            />
          </button>
        </h2>

        {invitationsOpen && (
          <div className="border-t border-white/[0.06] p-4 sm:p-5">
            {loading ? (
              <p className="py-4 text-center text-xs text-slate-400">Loading invitations...</p>
            ) : invitations.length === 0 ? (
              <div className="rounded-xl border border-white/[0.05] bg-slate-950/50 p-6 text-center text-xs text-slate-400">
                No email invitations sent yet. Click <strong>Add Staff → Email Invite</strong> to send one.
              </div>
            ) : (
              <div className="space-y-2.5">
                {invitations.map((invitation) => {
                  const isAccepted = Boolean(invitation.accepted_at);
                  const isExpired = !isAccepted && new Date(invitation.expires_at) <= new Date();
                  return (
                    <div
                      key={invitation.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.06] bg-slate-950/60 p-3.5 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-100">{invitation.email}</p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                              ROLE_BADGE[invitation.role] || "bg-slate-800 text-slate-300"
                            }`}
                          >
                            {invitation.role}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {isAccepted
                            ? `Accepted on ${formatDate(invitation.accepted_at)}`
                            : `Expires: ${formatDate(invitation.expires_at)}`}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isAccepted
                              ? "bg-emerald-500/15 text-emerald-300"
                              : isExpired
                                ? "bg-amber-500/15 text-amber-300"
                                : "bg-sky-500/15 text-sky-300"
                          }`}
                        >
                          {isAccepted ? "Accepted" : isExpired ? "Expired" : "Pending"}
                        </span>
                        {!isAccepted && (
                          <button
                            type="button"
                            onClick={() => setConfirm({ kind: "invite", invitation })}
                            disabled={actionId === `i-${invitation.id}`}
                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            {actionId === `i-${invitation.id}` ? "Working..." : "Revoke"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                <p className="pt-1 text-[11px] text-slate-500">
                  {pendingInvites} pending · {acceptedInvites} accepted · {expiredInvites} expired
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {addOpen && (
        <AddStaffModal
          gymCode={gymCode}
          onClose={() => setAddOpen(false)}
          onChanged={() => loadData(true)}
        />
      )}
      {resetTarget && (
        <ResetPasswordModal person={resetTarget} onClose={() => setResetTarget(null)} />
      )}
      {trainerTarget && (
        <TrainerMembersModal
          trainer={trainerTarget}
          assignments={assignmentsByTrainer[trainerTarget.id] || []}
          onClose={() => setTrainerTarget(null)}
          onChanged={() => loadData(true)}
        />
      )}
      {confirmInfo && (
        <ConfirmModal
          {...confirmInfo}
          onConfirm={runConfirmed}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}