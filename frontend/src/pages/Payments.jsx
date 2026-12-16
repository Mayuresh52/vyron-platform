import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Download,
  FileText,
  Filter,
  MessageCircle,
  Plus,
  Search,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { api, buildUrl, errorText } from "../api";
import { useAuth } from "../AuthContext";
import { formatDate, formatMoney } from "../format";
import { whatsappLink } from "../whatsapp";
import { receiptWhatsappLink } from "../receipt";
import EmailReceiptButton from "../components/EmailReceiptButton";
import PaymentFields from "../components/PaymentFields";

const METHOD_LABEL = { cash: "Cash", upi: "UPI", bank_transfer: "Bank Transfer" };
const METHOD_BADGE = {
  upi: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/25",
  cash: "bg-sky-500/15 text-sky-300 border border-sky-500/25",
  bank_transfer: "bg-violet-500/15 text-violet-300 border border-violet-500/25",
};
const PAGE_SIZE = 25;

const TABS = [
  { key: "dues", label: "Pending Dues" },
  { key: "history", label: "Payment History" },
  { key: "voided", label: "Voided" },
];

const RANGES = [
  { key: "month", label: "This month" },
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "all", label: "All time" },
  { key: "custom", label: "Custom range" },
];

function initials(name) {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function short(n) {
  const v = Number(n || 0);
  if (v >= 100000) return `₹${(v / 100000).toFixed(1).replace(/\.0$/, "")}L`;
  if (v >= 1000) return `₹${Math.round(v / 1000)}k`;
  return `₹${Math.round(v)}`;
}

const iso = (d) => d.toLocaleDateString("en-CA");

function rangeFor(key, custom) {
  const t = new Date();
  if (key === "today") return { from: iso(t), to: iso(t) };
  if (key === "7d") {
    const s = new Date(t);
    s.setDate(s.getDate() - 6);
    return { from: iso(s), to: iso(t) };
  }
  if (key === "month") {
    return { from: iso(new Date(t.getFullYear(), t.getMonth(), 1)), to: iso(t) };
  }
  if (key === "custom") return custom;
  return { from: "", to: "" };
}

function useDebounced(value, ms) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function receiptWa(p, gymName) {
  return receiptWhatsappLink({
    phone: p.phone,
    gymName,
    memberName: p.full_name,
    number: p.receipt_number,
    amount: p.amount,
    paidOn: p.paid_on,
    planName: p.plan_name,
    token: p.receipt_token,
  });
}

function RecordPaymentModal({ preset, onClose, onSaved }) {
  const todayStr = iso(new Date());
  const [member, setMember] = useState(preset?.member || null);
  const [due, setDue] = useState(
    preset
      ? {
          subscription: preset.subscription,
          amount: Number(preset.amount),
          plan_name: preset.plan_name,
        }
      : null
  );
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 280);
  const [matches, setMatches] = useState([]);
  const [pay, setPay] = useState({
    amount: preset?.amount ? String(preset.amount) : "",
    method: "upi",
    reference: "",
  });
  const [paidOn, setPaidOn] = useState(todayStr);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (member || q.length < 2) {
      setMatches([]);
      return;
    }
    let cancelled = false;
    api(`/members/?${new URLSearchParams({ search: q, is_active: "true" })}`)
      .then((r) => {
        if (!cancelled) setMatches((r.results || []).slice(0, 6));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [q, member]);

  function pick(m) {
    setMember(m);
    setMatches([]);
    setSearch("");
    setDue(null);
    api(`/reports/dues/?${new URLSearchParams({ search: m.phone, limit: "5" })}`)
      .then((r) => {
        const row = (r.results || []).find((x) => x.member === m.id);
        if (row) {
          setDue({
            subscription: row.subscription,
            amount: Number(row.subscription_due),
            plan_name: row.plan_name,
          });
          setPay((p) => ({ ...p, amount: String(row.subscription_due) }));
        }
      })
      .catch(() => {});
  }

  async function submit(e) {
    e.preventDefault();
    if (!member) return setError("Choose a member first.");
    setBusy(true);
    setError("");
    try {
      const body = {
        member: member.id,
        subscription: due ? due.subscription : null,
        amount: pay.amount,
        method: pay.method,
        reference: pay.reference.trim(),
        notes: notes.trim(),
      };
      if (paidOn && paidOn !== todayStr) {
        body.paid_on = paidOn;
      }
      const created = await api("/payments/", {
        method: "POST",
        body,
      });
      const bonus = created.loyalty ? created.loyalty.bonus_credited : 0;
      onSaved(
        bonus > 0
          ? `Full payment cleared! +${bonus} CP credited to ${member.full_name}.`
          : `Payment of ${formatMoney(pay.amount)} recorded for ${member.full_name}.`
      );
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  const enteredAmount = Number(pay.amount || 0);
  const remainingAfter =
    due && enteredAmount > 0 ? Math.max(0, due.amount - enteredAmount) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={submit}
        className="w-full max-w-xl space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] pb-3.5">
          <div>
            <h2 className="text-lg font-bold text-slate-100">
              {preset ? "Collect Pending Balance" : "Record Payment"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Generates an automatic GST receipt and updates member balance immediately
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Member Selector / Card */}
        {member ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/70 p-3">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/25">
                {initials(member.full_name)}
              </span>
              <div>
                <p className="text-sm font-bold text-slate-100">{member.full_name}</p>
                <p className="text-xs text-slate-400">{member.phone}</p>
              </div>
            </div>
            {!preset && (
              <button
                type="button"
                onClick={() => {
                  setMember(null);
                  setDue(null);
                  setPay((p) => ({ ...p, amount: "" }));
                }}
                className="rounded-lg border border-white/10 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-white/5"
              >
                Change
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                autoFocus
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search active member by name or phone..."
                className="w-full rounded-xl border border-white/10 bg-slate-950/80 py-2.5 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>
            {matches.length > 0 && (
              <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/10 bg-slate-950">
                {matches.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => pick(m)}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs transition hover:bg-emerald-500/10"
                    >
                      <span className="font-semibold text-slate-100">{m.full_name}</span>
                      <span className="text-slate-400">{m.phone}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Linked Plan & Quick Fill Banner */}
        {member && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-slate-950/60 px-3.5 py-2.5 text-xs">
            {due ? (
              <>
                <span className="text-slate-300">
                  Plan: <strong className="text-white">{due.plan_name}</strong> · Due:{" "}
                  <strong className="text-rose-400">{formatMoney(due.amount)}</strong>
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPay((p) => ({ ...p, amount: String(due.amount) }))}
                    className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                  >
                    Full ({formatMoney(due.amount)})
                  </button>
                  {due.amount >= 200 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPay((p) => ({ ...p, amount: String(Math.round(due.amount / 2)) }))
                      }
                      className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-white/10"
                    >
                      50%
                    </button>
                  )}
                </div>
              </>
            ) : (
              <span className="text-slate-400">
                No pending plan balance. Recorded as an unlinked payment.
              </span>
            )}
          </div>
        )}

        <PaymentFields value={pay} onChange={setPay} amountRequired />

        {/* Optional Payment Date & Internal Note */}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-300">Payment Date</span>
            <input
              type="date"
              max={todayStr}
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-300">Note (Optional)</span>
            <input
              type="text"
              maxLength={255}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Paid at evening desk"
              className="w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          </label>
        </div>

        {/* Live Balance After Payment Indicator */}
        {due && remainingAfter !== null && enteredAmount <= due.amount && (
          <div
            className={`rounded-xl border px-3.5 py-2 text-xs ${
              remainingAfter === 0
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                : "border-amber-500/30 bg-amber-500/10 text-amber-200"
            }`}
          >
            {remainingAfter === 0
              ? "Balance after payment: ₹0 · Clears dues in full (awards plan bonus CP if configured)."
              : `Remaining balance after this payment: ${formatMoney(remainingAfter)}`}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2.5 border-t border-white/[0.07] pt-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !member}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy ? "Saving..." : "Confirm & Issue Receipt"}
          </button>
        </div>
      </form>
    </div>
  );
}

function VoidPaymentModal({ payment, onClose, onVoided }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e) {
    e.preventDefault();
    const clean = reason.trim();
    if (!clean) {
      setError("Please enter a reason for voiding this receipt.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(`/payments/${payment.id}/void/`, {
        method: "POST",
        body: { reason: clean },
      });
      onVoided(`Receipt ${payment.receipt_number || `#${payment.id}`} has been voided.`);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={submit}
        className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
          <h2 className="text-base font-bold text-slate-100">
            Void Payment ({formatMoney(payment.amount)})
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
          <span>
            Voiding preserves this record in the audit log, restores the pending due on{" "}
            <strong>{payment.full_name}</strong>&apos;s plan, and reverses any full-payment CP bonus granted.
          </span>
        </div>

        <label className="block space-y-1.5 text-xs">
          <span className="font-semibold text-slate-200">Reason for voiding *</span>
          <input
            autoFocus
            type="text"
            required
            maxLength={255}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Duplicate entry or wrong payment mode"
            className="w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:border-rose-400 focus:outline-none"
          />
        </label>

        {error && <p className="text-xs text-rose-400">{error}</p>}

        <div className="flex justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-400 disabled:opacity-50"
          >
            {busy ? "Voiding..." : "Confirm Void"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Pager({ page, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
      <span>
        Showing {total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of{" "}
        <strong className="text-slate-200">{total}</strong>
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5 font-medium text-slate-200 transition hover:bg-white/5 disabled:opacity-40"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5 font-medium text-slate-200 transition hover:bg-white/5 disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}

export default function Payments() {
  const { session, can } = useAuth();
  const isOwner = session.role === "owner";
  const gymName = session.gym ? session.gym.name : "our gym";
  const listSectionRef = useRef(null);

  const [tab, setTab] = useState("dues");
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 280);
  const [rangeKey, setRangeKey] = useState("month");
  const [methodFilter, setMethodFilter] = useState("all");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [page, setPage] = useState(1);

  const [summary, setSummary] = useState(null);
  const [data, setData] = useState(null);
  const [modal, setModal] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setPage(1);
  }, [tab, q, rangeKey, methodFilter, custom.from, custom.to]);

  useEffect(() => {
    let cancelled = false;
    api("/reports/dues/?limit=1")
      .then((r) => {
        if (!cancelled) setSummary(r);
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const range = rangeFor(rangeKey, custom);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), page: String(page) });
    if (q) params.set("search", q);
    let url;
    if (tab === "dues") {
      url = `/reports/dues/?${params}`;
    } else {
      if (range.from) params.set("date_from", range.from);
      if (range.to) params.set("date_to", range.to);
      if (methodFilter !== "all") params.set("method", methodFilter);
      params.set("voided", tab === "voided" ? "true" : "false");
      url = `/reports/recent-payments/?${params}`;
    }
    api(url)
      .then((r) => {
        if (cancelled) return;
        setData({ tab, results: r.results || [], total: tab === "dues" ? r.matched : r.count });
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q, page, rangeKey, methodFilter, custom.from, custom.to, reload]);

  function openFilteredView(nextTab, nextRange = null) {
    setTab(nextTab);
    setSearch("");
    setMethodFilter("all");
    if (nextRange) {
      setRangeKey(nextRange);
    }
    setPage(1);
    requestAnimationFrame(() => {
      listSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  function exportUrl() {
    const params = new URLSearchParams({
      export: "csv",
      voided: tab === "voided" ? "true" : "false",
    });
    if (q) params.set("search", q);
    if (range.from) params.set("date_from", range.from);
    if (range.to) params.set("date_to", range.to);
    if (methodFilter !== "all") params.set("method", methodFilter);
    return buildUrl(`/reports/recent-payments/?${params}`);
  }

  function saved(message) {
    setModal(null);
    setVoidTarget(null);
    setNotice(message || "");
    setReload((n) => n + 1);
  }

  if (!summary) {
    return (
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-28 rounded-xl" />
          ))}
        </div>
        <div className="skeleton h-72 rounded-2xl" />
        {error && <p className="text-sm text-rose-400">{error}</p>}
      </div>
    );
  }

  const mm = summary.month_by_method || { upi: 0, cash: 0, bank_transfer: 0 };
  const monthTotal = Number(summary.collected_month || 0);
  const upiPct = monthTotal > 0 ? Math.round((Number(mm.upi || 0) / monthTotal) * 100) : 0;
  const cashPct = monthTotal > 0 ? Math.round((Number(mm.cash || 0) / monthTotal) * 100) : 0;
  const bankPct = monthTotal > 0 ? Math.max(0, 100 - upiPct - cashPct) : 0;

  const ready = data && data.tab === tab;
  const rows = ready ? data.results : [];

  const isDuesView = tab === "dues";
  const isTodayView = tab === "history" && rangeKey === "today";
  const isMonthView = tab === "history" && rangeKey === "month";

  return (
    <div className="space-y-5">
      {/* 1. COMPACT COMMAND HEADER */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Payments & Dues
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Collect pending plan balances, issue GST receipts, and audit payment history
          </p>
        </div>

        {can("collect_payments") && (
          <button
            type="button"
            onClick={() => setModal({})}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-400"
          >
            <Plus size={15} /> Record Payment
          </button>
        )}
      </header>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice("")} className="p-1 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {/* 2. INTERACTIVE 4-METRIC FINANCIAL STRIP (Click any card to filter list below) */}
      <section aria-label="Financial summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Pending Dues */}
        <button
          type="button"
          onClick={() => openFilteredView("dues")}
          aria-pressed={isDuesView}
          className={`group text-left rounded-xl border p-4 transition-all duration-150 ${
            isDuesView
              ? "border-rose-500/45 bg-slate-900 ring-1 ring-rose-500/20"
              : "border-white/[0.07] bg-slate-900/80 hover:border-rose-500/35 hover:bg-slate-900"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Pending Dues
            </span>
            <div className="flex items-center gap-1.5">
              <ArrowUpRight
                size={14}
                className="text-slate-500 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-rose-400"
              />
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
                <Banknote size={15} />
              </span>
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-rose-400">
            {formatMoney(summary.total_due)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Click to view unpaid plan balances
          </p>
        </button>

        {/* Card 2: Members With Dues */}
        <button
          type="button"
          onClick={() => openFilteredView("dues")}
          aria-pressed={isDuesView}
          className={`group text-left rounded-xl border p-4 transition-all duration-150 ${
            isDuesView
              ? "border-sky-500/45 bg-slate-900 ring-1 ring-sky-500/20"
              : "border-white/[0.07] bg-slate-900/80 hover:border-sky-500/35 hover:bg-slate-900"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Members With Dues
            </span>
            <div className="flex items-center gap-1.5">
              <ArrowUpRight
                size={14}
                className="text-slate-500 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-sky-400"
              />
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
                <Users size={15} />
              </span>
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-white">
            {summary.count}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {summary.count === 1 ? "Click to view member with dues" : "Click to view members with dues"}
          </p>
        </button>

        {/* Card 3: Collected Today */}
        <button
          type="button"
          onClick={() => openFilteredView("history", "today")}
          aria-pressed={isTodayView}
          className={`group text-left rounded-xl border p-4 transition-all duration-150 ${
            isTodayView
              ? "border-emerald-500/50 bg-slate-900 ring-1 ring-emerald-500/25"
              : "border-white/[0.07] bg-slate-900/80 hover:border-emerald-500/35 hover:bg-slate-900"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Collected Today
            </span>
            <div className="flex items-center gap-1.5">
              <ArrowUpRight
                size={14}
                className="text-slate-500 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-emerald-400"
              />
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                <Wallet size={15} />
              </span>
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-emerald-400">
            {formatMoney(summary.collected_today)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Click to view today&apos;s receipts
          </p>
        </button>

        {/* Card 4: Collected This Month */}
        <button
          type="button"
          onClick={() => openFilteredView("history", "month")}
          aria-pressed={isMonthView}
          className={`group text-left rounded-xl border p-4 transition-all duration-150 ${
            isMonthView
              ? "border-emerald-500/50 bg-slate-900 ring-1 ring-emerald-500/25"
              : "border-white/[0.07] bg-slate-900/80 hover:border-emerald-500/35 hover:bg-slate-900"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Collected This Month
            </span>
            <div className="flex items-center gap-1.5">
              <ArrowUpRight
                size={14}
                className="text-slate-500 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-emerald-400"
              />
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                <CalendarDays size={15} />
              </span>
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-white">
            {formatMoney(summary.collected_month)}
          </p>

          {/* Channel Mini Bar */}
          {monthTotal > 0 ? (
            <div className="mt-2 space-y-1">
              <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-slate-800">
                {upiPct > 0 && <div className="bg-emerald-400" style={{ width: `${upiPct}%` }} />}
                {cashPct > 0 && <div className="bg-sky-400" style={{ width: `${cashPct}%` }} />}
                {bankPct > 0 && <div className="bg-violet-400" style={{ width: `${bankPct}%` }} />}
              </div>
              <p className="truncate text-[10px] text-slate-400">
                UPI {short(mm.upi)} · Cash {short(mm.cash)} · Bank {short(mm.bank_transfer)}
              </p>
            </div>
          ) : (
            <p className="mt-1 text-[11px] text-slate-500">Click to view monthly payments</p>
          )}
        </button>
      </section>

      {/* 3. UNIFIED TABS & FILTER BAR */}
      <div ref={listSectionRef} className="space-y-4 scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-white/[0.08] bg-slate-900/85 p-1 text-xs">
            {TABS.map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                    active
                      ? "bg-emerald-500 text-slate-950"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span>{t.label}</span>
                  {t.key === "dues" && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        active ? "bg-slate-950/20 text-slate-950" : "bg-white/[0.07] text-slate-300"
                      }`}
                    >
                      {summary.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {isOwner && tab !== "dues" && (
            <a
              href={exportUrl()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/85 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
            >
              <Download size={14} /> Export CSV
            </a>
          )}
        </div>

        {/* Search & Filter Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search
              size={14}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === "dues"
                  ? "Search member name or phone..."
                  : "Search member name, phone, or transaction reference..."
              }
              className="w-full rounded-xl border border-white/[0.08] bg-slate-900/85 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500/50 focus:outline-none"
            />
          </div>

          {tab !== "dues" && (
            <>
              <div className="relative flex items-center">
                <Filter
                  size={13}
                  className="pointer-events-none absolute left-3 text-slate-500"
                />
                <select
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value)}
                  aria-label="Filter by payment method"
                  className="rounded-xl border border-white/[0.08] bg-slate-900/85 py-2 pl-8 pr-3 text-xs font-medium text-slate-200 focus:border-emerald-500/50 focus:outline-none"
                >
                  <option value="all">All Methods</option>
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                </select>
              </div>

              <select
                value={rangeKey}
                onChange={(e) => setRangeKey(e.target.value)}
                aria-label="Filter by date range"
                className="rounded-xl border border-white/[0.08] bg-slate-900/85 px-3 py-2 text-xs font-medium text-slate-200 focus:border-emerald-500/50 focus:outline-none"
              >
                {RANGES.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
            </>
          )}

          {tab !== "dues" && rangeKey === "custom" && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={custom.from}
                onChange={(e) => setCustom({ ...custom, from: e.target.value })}
                className="rounded-xl border border-white/[0.08] bg-slate-900/85 px-3 py-1.5 text-xs text-slate-100"
              />
              <span className="text-xs text-slate-500">to</span>
              <input
                type="date"
                value={custom.to}
                onChange={(e) => setCustom({ ...custom, to: e.target.value })}
                className="rounded-xl border border-white/[0.08] bg-slate-900/85 px-3 py-1.5 text-xs text-slate-100"
              />
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {/* 4. DATA TABLES */}
        {!ready ? (
          <div className="skeleton h-64 rounded-2xl" />
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.07] bg-slate-900/60 px-6 py-10 text-center text-xs text-slate-400">
            {tab === "dues"
              ? q
                ? `No pending dues match "${q}".`
                : "Zero pending dues — every member has paid in full."
              : "No payment records found for the selected filters."}
          </div>
        ) : tab === "dues" ? (
          <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-slate-900/80">
            <table className="w-full min-w-[840px] text-left text-xs">
              <thead className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">Member</th>
                  <th className="px-4 py-3.5 font-semibold">Plan</th>
                  <th className="px-4 py-3.5 font-semibold">Payment Progress</th>
                  <th className="px-4 py-3.5 font-semibold">Balance Due</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {rows.map((r) => {
                  const totalPrice = Number(r.price || 0);
                  const paidAmt = Number(r.paid || 0);
                  const pctPaid =
                    totalPrice > 0 ? Math.min(100, Math.round((paidAmt / totalPrice) * 100)) : 0;
                  const href = whatsappLink(
                    r.phone,
                    `Hi ${r.full_name}, a balance of ${formatMoney(r.due)} is pending for your ${r.plan_name} membership at ${gymName}. Please clear it at the front desk. Thank you!`
                  );

                  return (
                    <tr
                      key={r.member}
                      className="transition-colors duration-150 hover:bg-white/[0.02]"
                    >
                      <td className="px-4 py-3.5">
                        <Link
                          to={`/members/${r.member}`}
                          className="flex items-center gap-3 hover:text-emerald-400"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-slate-200 ring-1 ring-white/10">
                            {initials(r.full_name)}
                          </span>
                          <div>
                            <p className="font-semibold text-slate-100">{r.full_name}</p>
                            <p className="text-[11px] text-slate-400">{r.phone}</p>
                          </div>
                        </Link>
                      </td>

                      <td className="px-4 py-3.5 text-slate-200">
                        <span className="font-medium">{r.plan_name}</span>
                        {r.plans > 1 && (
                          <span className="ml-1.5 rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-400">
                            +{r.plans - 1} more
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="w-44 space-y-1">
                          <div className="flex justify-between text-[11px] tabular-nums">
                            <span className="text-slate-300">
                              Paid {formatMoney(r.paid)}
                            </span>
                            <span className="text-slate-500">of {formatMoney(r.price)}</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full rounded-full bg-emerald-400"
                              style={{ width: `${pctPaid}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="rounded-full border border-rose-500/25 bg-rose-500/15 px-2.5 py-0.5 text-xs font-bold tabular-nums text-rose-300">
                          {formatMoney(r.due)}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          {can("collect_payments") && (
                            <button
                              type="button"
                              onClick={() =>
                                setModal({
                                  preset: {
                                    member: {
                                      id: r.member,
                                      full_name: r.full_name,
                                      phone: r.phone,
                                    },
                                    subscription: r.subscription,
                                    amount: r.subscription_due,
                                    plan_name: r.plan_name,
                                  },
                                })
                              }
                              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                            >
                              Collect
                            </button>
                          )}
                          {href && (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Send WhatsApp payment reminder to ${r.full_name}`}
                              aria-label={`Send WhatsApp reminder to ${r.full_name}`}
                              className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-1.5 text-emerald-400 transition hover:bg-emerald-500/20"
                            >
                              <MessageCircle size={15} />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-slate-900/80">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">Date</th>
                  <th className="px-4 py-3.5 font-semibold">Member</th>
                  <th className="px-4 py-3.5 font-semibold">Amount</th>
                  <th className="px-4 py-3.5 font-semibold">Method</th>
                  <th className="px-4 py-3.5 font-semibold">Plan</th>
                  <th className="px-4 py-3.5 font-semibold">Reference</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Receipt & Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {rows.map((p) => (
                  <tr
                    key={p.id}
                    className="transition-colors duration-150 hover:bg-white/[0.02]"
                  >
                    <td className="px-4 py-3.5 text-slate-300">{formatDate(p.paid_on)}</td>

                    <td className="px-4 py-3.5">
                      <Link
                        to={`/members/${p.member}`}
                        className="font-semibold text-slate-100 hover:text-emerald-400"
                      >
                        {p.full_name}
                      </Link>
                      <p className="text-[11px] text-slate-500">{p.phone}</p>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={
                          p.is_void
                            ? "text-slate-500 line-through"
                            : "font-bold tabular-nums text-white"
                        }
                      >
                        {formatMoney(p.amount)}
                      </span>
                      {p.is_void && p.void_reason && (
                        <p className="mt-0.5 text-[11px] text-rose-400">
                          Voided: {p.void_reason}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          METHOD_BADGE[p.method] || "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {METHOD_LABEL[p.method] || p.method}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-slate-300">
                      {p.plan_name || <span className="text-slate-500">Unlinked</span>}
                    </td>

                    <td className="px-4 py-3.5 font-mono text-[11px] text-slate-400">
                      {p.reference || "—"}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {p.receipt_token ? (
                          <>
                            <a
                              href={`/receipt/${p.receipt_token}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`View or print receipt ${p.receipt_number}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
                            >
                              <FileText size={13} />
                              {p.receipt_number}
                            </a>

                            {!p.is_void && (
                              <EmailReceiptButton
                                paymentId={p.id}
                                name={p.full_name}
                                label=""
                                iconSize={14}
                                className="rounded-lg border border-white/10 bg-white/[0.03] p-1.5 text-sky-400 transition hover:bg-sky-500/15"
                              />
                            )}

                            {!p.is_void && receiptWa(p, gymName) && (
                              <a
                                href={receiptWa(p, gymName)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`Send receipt to ${p.full_name} on WhatsApp`}
                                className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-1.5 text-emerald-400 transition hover:bg-emerald-500/20"
                              >
                                <MessageCircle size={14} />
                              </a>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}

                        {can("void_payments") && !p.is_void && (
                          <button
                            type="button"
                            onClick={() => setVoidTarget(p)}
                            title="Void this payment"
                            aria-label={`Void payment ${p.receipt_number || p.id}`}
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                          >
                            <Ban size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {ready && rows.length > 0 && <Pager page={page} total={data.total} onPage={setPage} />}
      </div>

      {modal && (
        <RecordPaymentModal
          preset={modal.preset}
          onClose={() => setModal(null)}
          onSaved={saved}
        />
      )}

      {voidTarget && (
        <VoidPaymentModal
          payment={voidTarget}
          onClose={() => setVoidTarget(null)}
          onVoided={saved}
        />
      )}
    </div>
  );
}