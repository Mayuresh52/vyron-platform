import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";
import SelectField from "../components/SelectField";
import { formatMoney } from "../format";

const EMPTY_FORM = {
  full_name: "",
  phone: "",
  email: "",
  gender: "",
  date_of_birth: "",
  address: "",
  emergency_contact: "",
  plan: "",
  start_date: "",
};
const EMPTY_PAYMENT = { enabled: true, amount: "", method: "cash", reference: "" };

export default function NewMember() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [form, setForm] = useState(EMPTY_FORM);
  const [payment, setPayment] = useState(EMPTY_PAYMENT);
  const [plans, setPlans] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api("/plans/")
      .then((all) => {
        if (!cancelled) {
          const list = Array.isArray(all) ? all : all?.results || [];
          setPlans(list.filter((plan) => plan.is_active));
        }
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const set = (name) => (e) => setForm({ ...form, [name]: e.target.value });
  const setPay = (name) => (e) => setPayment({ ...payment, [name]: e.target.value });

  function choosePlan(event) {
    const planId = event.target.value;
    setForm({ ...form, plan: planId });
    const plan = plans.find((p) => String(p.id) === planId);
    if (plan) {
      const isFree = Number(plan.price) === 0;
      setPayment((current) => ({
        ...current,
        enabled: !isFree,
        amount: isFree ? "" : plan.price,
      }));
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);

    const body = {
      member: {
        full_name: form.full_name.trim(),
        phone: form.phone,
        email: form.email.trim(),
        gender: form.gender,
        date_of_birth: form.date_of_birth || null,
        address: form.address.trim(),
        emergency_contact: form.emergency_contact.trim(),
      },
      plan: Number(form.plan),
    };
    if (form.start_date) body.start_date = form.start_date;
    if (payment.enabled && Number(payment.amount) > 0) {
      body.payment = {
        amount: payment.amount,
        method: payment.method,
        reference: payment.reference.trim(),
      };
    }

    try {
      const result = await api("/members/register/", { method: "POST", body });
      const notice = `${result.member.full_name} was registered.`;
      if (result.payment && result.payment.receipt_token) {
        navigate(`/members/${result.member.id}`, {
          state: {
            notice,
            receipt: { payment: result.payment, planName: result.subscription.plan_name },
          },
        });
      } else {
        navigate("/members", { state: { notice } });
      }
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  const isOwner = session.role === "owner";

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-emerald-400">New member</h1>
        <Link to="/members" className="text-sm text-slate-400 hover:underline">
          Back to members
        </Link>
      </div>

      {plans !== null && plans.length === 0 ? (
        <p className="rounded-2xl bg-slate-800/50 p-4 text-slate-300">
          There are no plans on sale yet.{" "}
          {isOwner ? (
            <Link to="/plans" className="text-emerald-400 hover:underline">
              Add a plan first.
            </Link>
          ) : (
            "Ask the owner to add one."
          )}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl bg-slate-800/50 p-6">
          {error && <p className="text-sm text-red-400">{error}</p>}

          <section className="space-y-4">
            <h2 className="text-sm font-semibold uppercase text-slate-400">Member</h2>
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
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-semibold uppercase text-slate-400">Membership</h2>
            <SelectField label="Plan" required value={form.plan} onChange={choosePlan}>
              <option value="">Choose a plan</option>
              {(plans ?? []).map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} {"\u00b7"} {plan.duration_days} days {"\u00b7"}{" "}
                  {Number(plan.price) === 0 ? "Free" : formatMoney(plan.price)}
                </option>
              ))}
            </SelectField>
            <Field
              label="Start date (leave empty for today)"
              type="date"
              value={form.start_date}
              onChange={set("start_date")}
            />
          </section>

          <section className="space-y-4">
            <label className="flex items-center gap-2 text-sm font-semibold uppercase text-slate-400">
              <input
                type="checkbox"
                checked={payment.enabled}
                onChange={(e) => setPayment({ ...payment, enabled: e.target.checked })}
              />
              Record a payment now
            </label>
            {payment.enabled && (
              <div className="grid gap-4 sm:grid-cols-3">
                <Field
                  label="Amount (\u20b9)"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={payment.amount}
                  onChange={setPay("amount")}
                />
                <SelectField label="Method" value={payment.method} onChange={setPay("method")}>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank transfer</option>
                </SelectField>
                <Field
                  label="Reference (optional)"
                  value={payment.reference}
                  onChange={setPay("reference")}
                />
              </div>
            )}
          </section>

          <button
            type="submit"
            disabled={busy || plans === null}
            className="w-full rounded-lg bg-emerald-500 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy ? "Saving..." : "Register member"}
          </button>
        </form>
      )}
    </div>
  );
}