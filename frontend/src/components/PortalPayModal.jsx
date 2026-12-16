import { useState, useCallback, useEffect } from "react";
import { api } from "../api";
import { loadRazorpay, isRazorpayConfigured } from "../utils/razorpay";
import {
  X,
  DollarSign,
  CreditCard,
  Phone,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";

export default function PortalPayModal({ isOpen, onClose, onSuccess }) {
  const [gyms, setGyms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState(null);
  const [onlinePaymentsEnabled, setOnlinePaymentsEnabled] = useState(false);

  const [selectedGymId, setSelectedGymId] = useState(null);
  const [purpose, setPurpose] = useState("dues"); // "dues" | "renewal"
  const [selectedSubscriptionId, setSelectedSubscriptionId] = useState(null);
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [amount, setAmount] = useState("");

  const fetchOptions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api("/payments/online/options/");
      setGyms(data.gyms || []);
      setOnlinePaymentsEnabled(Boolean(data.online_payments_enabled));
    } catch (err) {
      setError("Failed to load payment options.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) fetchOptions();
  }, [isOpen, fetchOptions]);

  // Auto-select the first gym with dues when opened
  useEffect(() => {
    if (!isOpen || selectedGymId) return;
    const firstWithDues = gyms.find((g) => g.dues.length > 0) || gyms[0];
    if (firstWithDues) {
      setSelectedGymId(firstWithDues.member_id);
      if (firstWithDues.dues.length > 0) {
        setPurpose("dues");
        setSelectedSubscriptionId(firstWithDues.dues[0].subscription_id);
        setAmount(firstWithDues.dues[0].balance_due);
      } else {
        setPurpose("renewal");
      }
    }
  }, [isOpen, gyms, selectedGymId]);

  const handlePurposeChange = (next) => {
    setPurpose(next);
    setSelectedSubscriptionId(null);
    setSelectedPlanId(null);
    setAmount("");
  };

  const handleSubscriptionSelect = (subId, balance) => {
    setSelectedSubscriptionId(subId);
    setSelectedPlanId(null);
    setPurpose("dues");
    setAmount(balance);
  };

  const handlePlanSelect = (plan) => {
    setSelectedPlanId(plan.id);
    setSelectedSubscriptionId(null);
    setPurpose("renewal");
    setAmount(plan.price);
  };

  const createOrder = async () => {
    setCreating(true);
    setError(null);
    try {
      const body = {
        member_id: selectedGymId,
        purpose,
      };
      if (purpose === "dues") {
        body.subscription_id = selectedSubscriptionId;
      } else {
        body.plan_id = selectedPlanId;
      }

      const data = await api("/payments/online/create-order/", {
        method: "POST",
        body,
      });

      // Open Razorpay Checkout
      const Razorpay = await loadRazorpay();
      const options = {
        key: data.key_id,
        amount: data.amount_paise, // paise
        currency: data.currency,
        name: data.gym_name,
        description: purpose === "dues" ? "Subscription Dues" : "Plan Renewal",
        prefill: {
          name: data.member_name,
          email: data.member_email || "",
          contact: data.member_phone || "",
        },
        notes: { order_id: data.order_id },
        theme: { color: "#10b981" },
        handler: async (response) => {
          await verifyPayment(
            response.razorpay_order_id,
            response.razorpay_payment_id,
            response.razorpay_signature
          );
        },
        modal: { ondismiss: () => setCreating(false) },
      };

      const rzp = new Razorpay(options);
      rzp.open();
    } catch (err) {
      setCreating(false);
      setError(err.message || "Failed to create payment order.");
    }
  };

  const verifyPayment = async (orderId, paymentId, signature) => {
    setVerifying(true);
    setError(null);
    try {
      const data = await api("/payments/online/verify/", {
        method: "POST",
        body: {
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
        },
      });

      onClose();
      onSuccess(data);
    } catch (err) {
      setVerifying(false);
      setError(err.message || "Payment verification failed.");
    }
  };

  const activeGym = gyms.find((g) => g.member_id === selectedGymId);
  const dues = activeGym?.dues || [];
  const plans = activeGym?.renewal_plans || [];
  const pendingDue = dues.find((d) => d.subscription_id === Number(selectedSubscriptionId)) || null;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-slate-900/80 backdrop-blur-sm" onClick={onClose} />
      <div className="relative mx-auto max-w-lg w-full p-4 bg-slate-950 border border-slate-800 rounded-2xl shadow-2xl animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-emerald-400" />
            Pay Online
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {!onlinePaymentsEnabled && (
          <div className="rounded-lg bg-slate-800/50 border border-slate-700 p-4 text-center">
            <AlertCircle className="mx-auto h-6 w-6 text-amber-400 mb-2" />
            <h3 className="font-semibold text-white mb-1">Online payments not configured</h3>
            <p className="text-sm text-slate-400">
              The gym has not enabled Razorpay online payments yet. Please pay at the front desk.
            </p>
          </div>
        )}

        {onlinePaymentsEnabled && (
          <>
            <div className="space-y-4 mb-6">
              {/* Gym / Member selector */}
              <div>
                <label className="block text-xs font-medium text-slate-400 uppercase tracking-wider mb-1">
                  Gym Membership
                </label>
                <select
                  value={selectedGymId || ""}
                  onChange={(e) => {
                    setSelectedGymId(Number(e.target.value));
                    const g = gyms.find((x) => x.member_id === Number(e.target.value));
                    if (g?.dues.length > 0) {
                      setPurpose("dues");
                      setSelectedSubscriptionId(g.dues[0].subscription_id);
                      setAmount(g.dues[0].balance_due);
                    } else {
                      setPurpose("renewal");
                      setSelectedSubscriptionId(null);
                      setAmount("");
                    }
                  }}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none"
                >
                  {gyms.map((g) => (
                    <option key={g.member_id} value={g.member_id}>
                      {g.gym_name}{g.organization_name ? ` · ${g.organization_name}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* Purpose: Dues vs Renewal */}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => handlePurposeChange("dues")}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${
                    purpose === "dues"
                      ? "bg-emerald-500 text-slate-950"
                      : "bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-800/50"
                  }`}
                >
                  Clear Dues
                </button>
                <button
                  type="button"
                  onClick={() => handlePurposeChange("renewal")}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${
                    purpose === "renewal"
                      ? "bg-emerald-500 text-slate-950"
                      : "bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-800/50"
                  }`}
                >
                  Renew Plan
                </button>
              </div>

              {purpose === "dues" && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 uppercase tracking-wider mb-1">
                      Subscription
                    </label>
                    <select
                      value={selectedSubscriptionId || ""}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        const d = dues.find((x) => x.subscription_id === id);
                        setSelectedSubscriptionId(id);
                        setAmount(d ? d.balance_due : "");
                      }}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 focus:outline-none"
                    >
                      {dues.map((d) => (
                        <option key={d.subscription_id} value={d.subscription_id}>
                          {d.plan_name} — ₹{d.balance_due} due
                        </option>
                      ))}
                    </select>
                  </div>
                  {pendingDue && (
                    <p className="text-sm text-slate-400">
                      Pending dues: <span className="font-medium text-emerald-400">₹{pendingDue.balance_due}</span>
                    </p>
                  )}
                </>
              )}

              {purpose === "renewal" && plans.length > 0 && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 uppercase tracking-wider mb-1">
                      Plan to Renew
                    </label>
                    <div className="space-y-2">
                      {plans.map((plan) => (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => handlePlanSelect(plan)}
                          className={`w-full py-2.5 rounded-lg border text-left transition ${
                            selectedPlanId === plan.id
                              ? "border-emerald-500 bg-emerald-500/10"
                              : "border-slate-700 bg-slate-900/50 hover:border-emerald-500/50"
                          }`}
                        >
                          <div className="flex justify-between">
                            <span className="text-sm font-medium text-white">
                              {plan.name} ({plan.duration_days} days)
                            </span>
                            <span className="text-sm font-bold text-emerald-400">₹{plan.price}</span>
                          </div>
                          {plan.bonus_cp > 0 && (
                            <span className="text-[10px] text-emerald-400 font-medium">
                              +{plan.bonus_cp} CP bonus
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div className="bg-slate-900/50 border border-slate-800 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-400">Amount to Pay</span>
                  <span className="text-lg font-bold text-emerald-400">₹{amount}</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <CreditCard className="h-4 w-4" />
                  <span>UPI · Card · Net Banking</span>
                </div>
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={createOrder}
                  disabled={creating || !amount || !selectedGymId}
                  className="w-full py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm uppercase tracking-wider hover:bg-emerald-400 transition shadow-lg shadow-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {creating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Creating order…
                    </>
                  ) : (
                    "Pay Now"
                  )}
                </button>
              </div>
            </div>
            </>
          )}
      </div>
    </div>
  );
}

