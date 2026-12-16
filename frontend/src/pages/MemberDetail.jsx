import { useEffect, useState } from "react";
import WorkoutPanel from "../components/WorkoutPanel";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";
import PaymentFields from "../components/PaymentFields";
import SelectField from "../components/SelectField";
import { formatDate, formatMoney } from "../format";
import { FileText, MessageCircle, Pencil, UserCheck } from "lucide-react";
import { receiptWhatsappLink } from "../receipt";
import EmailReceiptButton from "../components/EmailReceiptButton";
import MemberPassButton from "../components/MemberPassButton";
import MemberCardBox from "../components/MemberCardBox";
import MemberRank from "../components/MemberRank";
import MemberActivity from "../components/MemberActivity";

const METHOD_LABEL = { cash: "Cash", upi: "UPI", bank_transfer: "Bank transfer" };

const STATUS_STYLE = {
  active: "bg-emerald-500/20 text-emerald-400",
  upcoming: "bg-sky-500/20 text-sky-400",
  expired: "bg-slate-700 text-slate-400",
  cancelled: "bg-red-500/20 text-red-400",
};

function initials(name) {
  const letters = (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
  return letters || "?";
}

function toIsoLocal(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function recommendedStartInfo(subscriptions) {
  const todayIso = toIsoLocal(new Date());
  const validSubs = (subscriptions || []).filter(
    (sub) => sub.status !== "cancelled" && sub.end_date
  );
  if (validSubs.length === 0) {
    return { date: todayIso, afterCurrent: false };
  }
  const latestEnd = validSubs.reduce(
    (max, sub) => (sub.end_date > max ? sub.end_date : max),
    ""
  );
  if (!latestEnd) {
    return { date: todayIso, afterCurrent: false };
  }
  const [y, m, d] = latestEnd.split("-").map(Number);
  const nextDayIso = toIsoLocal(new Date(y, m - 1, d + 1));
  if (nextDayIso > todayIso) {
    return { date: nextDayIso, afterCurrent: true };
  }
  return { date: todayIso, afterCurrent: false };
}

function renewMessage(result) {
  let text = "New subscription added.";
  const l = result.loyalty;
  if (l && l.cp_spent > 0) text += ` ${l.cp_spent} CP used for a ${formatMoney(l.discount)} discount.`;
  if (l && l.bonus_credited > 0) text += ` +${l.bonus_credited} CP credited.`;
  return text;
}

function EditMemberPanel({ member, onDone, onCancel }) {
  const [form, setForm] = useState({
    full_name: member.full_name || "",
    phone: member.phone || "",
    email: member.email || "",
    gender: member.gender || "",
    date_of_birth: member.date_of_birth || "",
    address: member.address || "",
    emergency_contact: member.emergency_contact || "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (name) => (e) => setForm((cur) => ({ ...cur, [name]: e.target.value }));

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api(`/members/${member.id}/`, {
        method: "PATCH",
        body: {
          full_name: form.full_name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          gender: form.gender,
          date_of_birth: form.date_of_birth || null,
          address: form.address.trim(),
          emergency_contact: form.emergency_contact.trim(),
        },
      });
      onDone("Member details updated.");
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl bg-slate-800/50 p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Edit member details</h2>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="text-sm text-slate-400 hover:text-slate-200 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <Field label="Full name" required value={form.full_name} onChange={set("full_name")} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone" type="tel" required value={form.phone} onChange={set("phone")} />
        <Field label="Email (optional)" type="email" value={form.email} onChange={set("email")} />
        <SelectField label="Gender (optional)" value={form.gender} onChange={set("gender")}>
          <option value="">{"\u2014"}</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
          <option value="other">Other</option>
        </SelectField>
        <Field
          label="Date of birth (optional)"
          type="date"
          max={new Date().toISOString().slice(0, 10)}
          value={form.date_of_birth}
          onChange={set("date_of_birth")}
        />
      </div>

      <Field label="Address (optional)" value={form.address} onChange={set("address")} />
      <Field
        label="Emergency contact (optional)"
        value={form.emergency_contact}
        onChange={set("emergency_contact")}
      />

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy ? "Saving..." : "Save changes"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function CouponPicker({ member, plan, couponId, setCouponId, pay, setPay, payEnabled, setPayEnabled }) {
  const [data, setData] = useState(null);
  const planId = plan ? plan.id : null;

  useEffect(() => {
    setCouponId("");
    setData(null);
    if (!planId) return undefined;
    let cancelled = false;
    api(`/members/${member.id}/coupons/?plan=${planId}`)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [planId, member.id, setCouponId]);

  if (!plan) return null;

  const coupons = data ? data.coupons : [];
  const chosen = coupons.find((c) => String(c.id) === String(couponId));
  const discount = chosen ? Number(chosen.discount) : 0;
  const total = Math.max(0, Number(plan.price) - discount);
  const bonus = plan.bonus_cp || 0;
  const paying = payEnabled ? Number(pay.amount || 0) : 0;
  const fullyPaid = total === 0 || (paying > 0 && paying >= total - 0.004);

  function pick(coupon) {
    const on = String(couponId) === String(coupon.id);
    setCouponId(on ? "" : String(coupon.id));
    const off = on ? 0 : Number(coupon.discount);
    const nextAmt = Math.max(0, Number(plan.price) - off);
    setPayEnabled(nextAmt > 0);
    setPay((cur) => ({ ...cur, amount: nextAmt > 0 ? nextAmt.toFixed(2) : "" }));
  }

  return (
    <div className="space-y-3">
      {coupons.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-slate-400">CP coupons (member has {data.cp_balance} CP)</p>
          {coupons.map((c) => {
            const on = String(couponId) === String(c.id);
            return c.usable ? (
              <button
                key={c.id}
                type="button"
                onClick={() => pick(c)}
                className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${
                  on
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                    : "border-slate-600 text-slate-200 hover:bg-slate-800"
                }`}
              >
                {on ? "Applied: " : "Apply "}
                {c.cp_required} CP coupon: {Number(c.discount_percent)}% OFF (-{formatMoney(c.discount)})
              </button>
            ) : (
              <p key={c.id} className="text-xs text-slate-500">
                {c.name}: needs {c.cp_needed} more CP
              </p>
            );
          })}
        </div>
      )}
      {chosen && (
        <p className="text-sm text-emerald-400">
          Total after coupon: {formatMoney(total)} ({chosen.cp_required} CP will be used)
        </p>
      )}
      {bonus > 0 && (
        <p className="text-sm text-amber-400">
          {fullyPaid
            ? `+${bonus} CP will be credited immediately`
            : paying > 0
              ? `Partial payment: +${bonus} CP will unlock once full dues are cleared`
              : `Pay the full amount to earn +${bonus} CP`}
        </p>
      )}
    </div>
  );
}

function RenewPanel({ member, plans, subscriptions, onDone }) {
  const recommended = recommendedStartInfo(subscriptions);
  const [planId, setPlanId] = useState("");
  const [startDate, setStartDate] = useState(recommended.date);
  const [couponId, setCouponId] = useState("");
  const [payEnabled, setPayEnabled] = useState(true);
  const [pay, setPay] = useState({ amount: "", method: "cash", reference: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function choosePlan(event) {
    const value = event.target.value;
    setPlanId(value);
    const plan = plans.find((p) => String(p.id) === value);
    if (plan) {
      const isFree = Number(plan.price) === 0;
      setPayEnabled(!isFree);
      setPay((current) => ({ ...current, amount: isFree ? "" : plan.price }));
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const body = { plan: Number(planId) };
    if (startDate) body.start_date = startDate;
    if (couponId) body.reward_tier = Number(couponId);
    if (payEnabled && Number(pay.amount) > 0) {
      body.payment = { amount: pay.amount, method: pay.method, reference: pay.reference.trim() };
    }
    try {
      const result = await api(`/members/${member.id}/renew/`, { method: "POST", body });
      onDone(renewMessage(result), {
        payment: result.payment,
        planName: result.subscription ? result.subscription.plan_name : "",
      });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl bg-slate-800/50 p-4">
      <h2 className="font-semibold">New plan / renewal</h2>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {plans.length === 0 ? (
        <p className="text-slate-400">There are no plans on sale. Add one on the Plans page.</p>
      ) : (
        <>
          <SelectField label="Plan" required value={planId} onChange={choosePlan}>
            <option value="">Choose a plan</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name} {"\u00b7"} {plan.duration_days} days {"\u00b7"}{" "}
                {Number(plan.price) === 0 ? "Free" : formatMoney(plan.price)}
              </option>
            ))}
          </SelectField>
          <div className="space-y-1">
            <Field
              label="Start date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>
                {recommended.afterCurrent
                  ? `Recommended: ${formatDate(recommended.date)} (day after current plan ends)`
                  : `Recommended: ${formatDate(recommended.date)} (today)`}
              </span>
              {startDate !== recommended.date && (
                <button
                  type="button"
                  onClick={() => setStartDate(recommended.date)}
                  className="text-emerald-400 hover:underline"
                >
                  Use recommended
                </button>
              )}
            </div>
          </div>
          <CouponPicker
            member={member}
            plan={plans.find((p) => String(p.id) === planId)}
            couponId={couponId}
            setCouponId={setCouponId}
            pay={pay}
            setPay={setPay}
            payEnabled={payEnabled}
            setPayEnabled={setPayEnabled}
          />
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={payEnabled}
              onChange={(e) => setPayEnabled(e.target.checked)}
            />
            Record a payment now
          </label>
          {payEnabled && <PaymentFields value={pay} onChange={setPay} />}
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy ? "Saving..." : "Add subscription"}
          </button>
        </>
      )}
    </form>
  );
}

function PayPanel({ member, subscriptions, onDone, defaultSub = "", defaultAmount = "" }) {
  const [pay, setPay] = useState({ amount: defaultAmount, method: "cash", reference: "" });
  const [subscriptionId, setSubscriptionId] = useState(defaultSub);
  const [paidOn, setPaidOn] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const body = {
      member: member.id,
      amount: pay.amount,
      method: pay.method,
      reference: pay.reference.trim(),
    };
    if (subscriptionId) body.subscription = Number(subscriptionId);
    if (paidOn) body.paid_on = paidOn;
    try {
      const created = await api("/payments/", { method: "POST", body });
      const sub = subscriptions.find((s) => s.id === created.subscription);
      onDone(
        created.loyalty && created.loyalty.bonus_credited > 0
          ? `Full payment cleared! +${created.loyalty.bonus_credited} CP credited to ${member.full_name}.`
          : "Payment recorded.",
        { payment: created, planName: sub ? sub.plan_name : "" }
      );
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl bg-slate-800/50 p-4">
      <h2 className="font-semibold">Record a payment</h2>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <SelectField
        label="For which plan? (choose one so pending dues go down)"
        value={subscriptionId}
        onChange={(e) => setSubscriptionId(e.target.value)}
      >
        <option value="">Not linked to a plan (does not reduce dues)</option>
        {subscriptions
          .filter((sub) => sub.status !== "cancelled")
          .map((sub) => (
            <option key={sub.id} value={sub.id}>
              {sub.plan_name} ({formatDate(sub.start_date)} to {formatDate(sub.end_date)})
            </option>
          ))}
      </SelectField>
      <PaymentFields value={pay} onChange={setPay} amountRequired />
      <Field
        label="Payment date (empty: today)"
        type="date"
        value={paidOn}
        onChange={(e) => setPaidOn(e.target.value)}
      />
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
      >
        {busy ? "Saving..." : "Save payment"}
      </button>
    </form>
  );
}

function TrainerPanel({ member }) {
  const [assignment, setAssignment] = useState(undefined);
  const [trainers, setTrainers] = useState([]);
  const [trainerId, setTrainerId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const list = (data) => (Array.isArray(data) ? data : data.results);
    Promise.all([
      api(`/trainer-assignments/?member=${member.id}&is_active=true`),
      api("/trainer-assignments/trainers/"),
    ])
      .then(([assigned, trainerList]) => {
        if (cancelled) return;
        setAssignment(list(assigned)[0] || null);
        setTrainers(trainerList);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, [member.id, reload]);

  async function assign(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/trainer-assignments/", {
        method: "POST",
        body: { member: member.id, trainer: Number(trainerId) },
      });
      setTrainerId("");
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  }

  async function unassign() {
    if (!window.confirm(`Remove ${assignment.trainer_email} as this member's trainer?`)) return;
    setError("");
    try {
      await api(`/trainer-assignments/${assignment.id}/unassign/`, { method: "POST" });
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <section className="space-y-3 rounded-2xl bg-slate-800/50 p-4">
      <h2 className="font-semibold">Trainer</h2>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {assignment === undefined ? (
        <p className="text-slate-400">Loading...</p>
      ) : assignment ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>{assignment.trainer_email}</p>
          <button onClick={unassign} className="text-sm text-slate-400 hover:text-red-400">
            Unassign
          </button>
        </div>
      ) : !member.is_active ? (
        <p className="text-slate-400">No trainer assigned.</p>
      ) : trainers.length === 0 ? (
        <p className="text-slate-400">No trainers yet. Invite one on the Staff page.</p>
      ) : (
        <form onSubmit={assign} className="space-y-3">
          <SelectField
            label="Assign a trainer"
            required
            value={trainerId}
            onChange={(e) => setTrainerId(e.target.value)}
          >
            <option value="">Choose a trainer</option>
            {trainers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.email}
              </option>
            ))}
          </SelectField>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy ? "Saving..." : "Assign"}
          </button>
        </form>
      )}
    </section>
  );
}

function ReceiptBar({ member, gymName, info, onClose }) {
  const { payment, planName } = info;
  const wa = receiptWhatsappLink({
    phone: member.phone,
    gymName,
    memberName: member.full_name,
    number: payment.receipt_number,
    amount: payment.amount,
    paidOn: payment.paid_on,
    planName,
    token: payment.receipt_token,
  });
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
      <div>
        <p className="font-semibold text-emerald-400">Receipt {payment.receipt_number} is ready</p>
        <p className="text-sm text-slate-300">
          {formatMoney(payment.amount)} received from {member.full_name}.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={`/receipt/${payment.receipt_token}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
        >
          <FileText size={16} />
          View receipt
        </a>
        {wa && (
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-emerald-400"
          >
            <MessageCircle size={16} />
            Send on WhatsApp
          </a>
        )}
        {member.email && (
          <EmailReceiptButton
            paymentId={payment.id}
            name={member.full_name}
            label="Email receipt"
            className="flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
          />
        )}
        <button onClick={onClose} className="text-sm text-slate-400 hover:text-slate-200">
          Dismiss
        </button>
      </div>
    </div>
  );
}

function PaymentReceipt({ payment, member, gymName, planName, onMake }) {
  if (!payment.receipt_token) {
    return (
      <button
        onClick={onMake}
        className="mt-1 flex items-center gap-1.5 text-sm text-slate-400 hover:text-emerald-400"
      >
        <FileText size={14} />
        Create receipt
      </button>
    );
  }
  const wa = payment.is_void
    ? null
    : receiptWhatsappLink({
        phone: member.phone,
        gymName,
        memberName: member.full_name,
        number: payment.receipt_number,
        amount: payment.amount,
        paidOn: payment.paid_on,
        planName,
        token: payment.receipt_token,
      });
  return (
    <div className="mt-1 flex flex-wrap items-center gap-3 text-sm">
      {member.email && !payment.is_void && (
        <EmailReceiptButton
          paymentId={payment.id}
          name={member.full_name}
          label="Email"
          iconSize={14}
          className="flex items-center gap-1.5 text-sky-400 hover:text-sky-300"
        />
      )}

      <a
        href={`/receipt/${payment.receipt_token}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-1.5 text-slate-300 hover:text-emerald-400"
      >
        <FileText size={14} />
        {payment.receipt_number}
      </a>
      {wa && (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300"
        >
          <MessageCircle size={14} />
          WhatsApp
        </a>
      )}
    </div>
  );
}

export default function MemberDetail() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const routerLocation = useLocation();

  const { session, can } = useAuth();
  const canDesk = session.role !== "trainer";

  const [member, setMember] = useState(null);
  const [subs, setSubs] = useState(null);
  const [payments, setPayments] = useState(null);
  const [plans, setPlans] = useState([]);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState((routerLocation.state && routerLocation.state.notice) || "");
  const [receiptInfo, setReceiptInfo] = useState(
    (routerLocation.state && routerLocation.state.receipt) || null
  );
  const [panel, setPanel] = useState(
    searchParams.get("pay") ? "pay" : searchParams.get("renew") ? "renew" : null
  );
  const [reactivating, setReactivating] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api(`/members/${id}/`),
      canDesk ? api(`/subscriptions/?member=${id}`) : { results: [] },
      canDesk ? api(`/payments/?member=${id}`) : { results: [], count: 0 },
      canDesk ? api("/plans/") : [],
    ])
      .then(([memberData, subData, payData, planData]) => {
        if (cancelled) return;
        setMember(memberData);
        setSubs(subData);
        setPayments(payData);
        const list = Array.isArray(planData) ? planData : planData?.results || [];
        setPlans(list.filter((plan) => plan.is_active));
        setError("");
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 404) setNotFound(true);
        else setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, [id, reload, canDesk]);

  function refresh(message, info) {
    setReceiptInfo(info && info.payment && info.payment.receipt_token ? info : null);
    setNotice(message || "");
    setPanel(null);
    setReload((n) => n + 1);
  }

  async function reactivateMember() {
    setError("");
    setReactivating(true);
    try {
      await api(`/members/${member.id}/`, {
        method: "PATCH",
        body: { is_active: true },
      });
      refresh(`${member.full_name} has been reactivated.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setReactivating(false);
    }
  }

  async function cancelSubscription(sub) {
    const label = `${sub.plan_name} (${formatDate(sub.start_date)} to ${formatDate(sub.end_date)})`;
    if (!window.confirm(`Cancel ${label}?`)) return;
    setError("");
    try {
      await api(`/subscriptions/${sub.id}/cancel/`, { method: "POST" });
      refresh("Subscription cancelled.");
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function makeReceipt(payment) {
    setError("");
    try {
      await api(`/payments/${payment.id}/receipt/`);
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function voidPayment(payment) {
    const reason = window.prompt("Why is this payment being voided?");
    if (!reason || !reason.trim()) return;
    setError("");
    try {
      await api(`/payments/${payment.id}/void/`, {
        method: "POST",
        body: { reason: reason.trim() },
      });
      refresh("Payment voided.");
    } catch (err) {
      setError(errorText(err));
    }
  }

  if (notFound) {
    return (
      <div className="space-y-3">
        <p className="text-slate-300">Member not found.</p>
        <Link to="/members" className="text-emerald-400 hover:underline">
          Back to members
        </Link>
      </div>
    );
  }
  if (!member || !subs || !payments) {
    return <p className="text-slate-400">{error || "Loading..."}</p>;
  }

  const profileMeta = [
    member.gender ? member.gender[0].toUpperCase() + member.gender.slice(1) : null,
    member.date_of_birth ? `DOB: ${formatDate(member.date_of_birth)}` : null,
    member.emergency_contact ? `Emergency: ${member.emergency_contact}` : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/members" className="text-sm text-slate-400 hover:underline">
        {"\u2190"} Members
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-base font-bold text-emerald-300"
          >
            {initials(member.full_name)}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-emerald-400">{member.full_name}</h1>
            <p className="text-slate-400">
              {member.phone}
              {member.email ? ` \u00b7 ${member.email}` : ""}
            </p>
            {profileMeta.length > 0 && (
              <p className="mt-0.5 text-xs text-slate-500">{profileMeta.join(" \u00b7 ")}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {can("add_members") && (
            <button
              type="button"
              onClick={() => setPanel(panel === "edit" ? null : "edit")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                panel === "edit"
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-700 text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Pencil size={13} />
              Edit details
            </button>
          )}
          <span
            className={`rounded-full px-2.5 py-1 text-xs ${
              member.is_active ? "bg-emerald-500/20 text-emerald-400" : "bg-slate-700 text-slate-400"
            }`}
          >
            {member.is_active ? "Active" : "Deactivated"}
          </span>
        </div>
      </header>

      {panel === "edit" && can("add_members") && (
        <EditMemberPanel
          member={member}
          onDone={(msg) => refresh(msg)}
          onCancel={() => setPanel(null)}
        />
      )}

      {canDesk && <MemberRank key={reload} memberId={member.id} />}
      <MemberActivity memberId={member.id} />
      {canDesk && <MemberPassButton member={member} />}
      {can("add_members") && (
        <MemberCardBox member={member} onChange={() => setReload((n) => n + 1)} />
      )}
      {notice && (
        <p className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400">{notice}</p>
      )}
      {receiptInfo && (
        <ReceiptBar
          member={member}
          gymName={session.gym ? session.gym.name : ""}
          info={receiptInfo}
          onClose={() => setReceiptInfo(null)}
        />
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}

      {canDesk && (
        <>
          <div className="flex flex-wrap gap-3">
            {member.is_active ? (
              <button
                onClick={() => setPanel(panel === "renew" ? null : "renew")}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-emerald-400"
              >
                New plan / renewal
              </button>
            ) : (
              can("add_members") && (
                <button
                  type="button"
                  onClick={reactivateMember}
                  disabled={reactivating}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
                >
                  <UserCheck size={16} />
                  {reactivating ? "Reactivating..." : "Reactivate member"}
                </button>
              )
            )}
            <button
              onClick={() => setPanel(panel === "pay" ? null : "pay")}
              className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-800"
            >
              Record payment
            </button>
          </div>
          {!member.is_active && (
            <p className="text-sm text-amber-400">
              This member is deactivated. Reactivate them before selling a new plan.
            </p>
          )}

          {panel === "renew" && (
            <RenewPanel
              member={member}
              plans={plans}
              subscriptions={subs.results}
              onDone={refresh}
            />
          )}
          {panel === "pay" && (
            <PayPanel
              member={member}
              subscriptions={subs.results}
              onDone={refresh}
              defaultSub={searchParams.get("sub") || ""}
              defaultAmount={searchParams.get("amount") || ""}
            />
          )}
        </>
      )}

      {canDesk && <TrainerPanel member={member} />}

      <WorkoutPanel member={member} role={session.role} />

      {canDesk && (
        <>
          <section className="space-y-3">
            <h2 className="text-sm font-semibold uppercase text-slate-400">Subscriptions</h2>
            {subs.results.length === 0 ? (
              <p className="text-slate-400">No subscriptions yet.</p>
            ) : (
              <ul className="space-y-3">
                {subs.results.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-800/50 p-4"
                  >
                    <div>
                      <p className="font-semibold">
                        {sub.plan_name} {"\u00b7"}{" "}
                        {Number(sub.price) === 0 ? "Free" : formatMoney(sub.price)}
                      </p>
                      <p className="text-sm text-slate-400">
                        {formatDate(sub.start_date)} to {formatDate(sub.end_date)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs capitalize ${STATUS_STYLE[sub.status]}`}
                      >
                        {sub.status}
                      </span>
                      {can("void_payments") &&
                        (sub.status === "active" || sub.status === "upcoming") && (
                          <button
                            onClick={() => cancelSubscription(sub)}
                            className="text-sm text-slate-400 hover:text-red-400"
                          >
                            Cancel
                          </button>
                        )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold uppercase text-slate-400">Payments</h2>
            {payments.results.length === 0 ? (
              <p className="text-slate-400">No payments yet.</p>
            ) : (
              <ul className="space-y-3">
                {payments.results.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-800/50 p-4"
                  >
                    <div>
                      <p
                        className={`font-semibold ${
                          payment.is_void ? "text-slate-500 line-through" : ""
                        }`}
                      >
                        {formatMoney(payment.amount)}
                      </p>
                      <p className="text-sm text-slate-400">
                        {METHOD_LABEL[payment.method]} {"\u00b7"} {formatDate(payment.paid_on)}
                        {payment.reference ? ` \u00b7 ${payment.reference}` : ""}
                      </p>
                      <PaymentReceipt
                        payment={payment}
                        member={member}
                        gymName={session.gym ? session.gym.name : ""}
                        planName={
                          (subs.results.find((s) => s.id === payment.subscription) || {}).plan_name
                        }
                        onMake={() => makeReceipt(payment)}
                      />
                      {payment.is_void && (
                        <p className="text-sm text-red-400">Void: {payment.void_reason}</p>
                      )}
                    </div>
                    {can("void_payments") && !payment.is_void && (
                      <button
                        onClick={() => voidPayment(payment)}
                        className="text-sm text-slate-400 hover:text-red-400"
                      >
                        Void
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {payments.count > payments.results.length && (
              <p className="text-sm text-slate-500">
                Showing the latest {payments.results.length} of {payments.count}.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}