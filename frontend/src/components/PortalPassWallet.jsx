import { useEffect, useState, useCallback } from "react";
import { api } from "../api";
import QRCode from "qrcode";
import {
  CheckCircle,
  Calendar,
  Clock,
  ExternalLink,
  QrCode,
  Trophy,
  Dumbbell,
  Plus,
} from "lucide-react";
import PortalPayModal from "./PortalPayModal";

const todayIso = () => new Date().toLocaleDateString("en-CA");

export default function PortalPassWallet() {
  const [passes, setPasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [qrCodes, setQrCodes] = useState({});
  const [payModalOpen, setPayModalOpen] = useState(false);

  const fetchPasses = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api("/members/portal/passes/");
      const list = data?.passes || [];
      setPasses(list);

      // Pre-generate QR codes for each pass
      const qrMap = {};
      for (const pass of list) {
        if (pass.qr_token) {
          try {
            const qrDataUrl = await QRCode.toDataURL(pass.qr_token, {
              width: 200,
              margin: 2,
              color: { dark: "#0f172a", light: "#f8fafc" },
            });
            qrMap[pass.member_id] = qrDataUrl;
          } catch (e) {
            console.warn("Failed to generate QR for", pass.member_id);
          }
        }
      }
      setQrCodes(qrMap);
    } catch (err) {
      console.error("Failed to load passes:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPasses();
  }, [fetchPasses]);

  const handlePaymentSuccess = async (data) => {
    setPayModalOpen(false);
    // Refresh passes, receipts, and CP balance automatically
    await fetchPasses();
  };

  const getDaysRemaining = (endDate) => {
    if (!endDate) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(0, 0, 0, 0);
    const diff = end - today;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const formatExpiryLabel = (endDate) => {
    const days = getDaysRemaining(endDate);
    if (days === null) return { text: "No active plan", className: "text-slate-400" };
    if (days < 0) return { text: `Expired ${Math.abs(days)} day${Math.abs(days) !== 1 ? "s" : ""} ago`, className: "text-rose-400" };
    if (days === 0) return { text: "Expires today", className: "text-amber-400" };
    if (days <= 7) return { text: `${days} day${days !== 1 ? "s" : ""} left`, className: "text-amber-400" };
    return { text: `${days} days left`, className: "text-emerald-400" };
  };

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex items-center gap-2.5 mb-6">
          <QrCode className="h-5 w-5 text-emerald-400" />
          <h2 className="text-xl font-bold text-white">QR Pass Wallet</h2>
        </div>
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="animate-pulse rounded-xl border border-slate-800 bg-slate-900/50 p-5" />
          ))}
        </div>
      </section>
    );
  }

  if (passes.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30 mb-4">
          <QrCode size={24} />
        </div>
        <h3 className="text-lg font-semibold text-white">No digital passes yet</h3>
        <p className="mt-1.5 max-w-md mx-auto text-sm text-slate-400">
          Link your gym memberships to get your scannable digital passes for check-in.
        </p>
      </section>
    );
  }

  return (
    <>
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
      <div className="flex items-center gap-2.5 mb-6">
        <QrCode className="h-5 w-5 text-emerald-400" />
        <h2 className="text-xl font-bold text-white">QR Pass Wallet</h2>
        <span className="ml-auto px-2 py-0.5 rounded-full bg-emerald-500/10 text-[11px] font-medium text-emerald-400 ring-1 ring-emerald-500/20">
          {passes.length} pass{passes.length !== 1 ? "es" : ""}
        </span>
      </div>

      <div className="space-y-4">
        {passes.map((pass) => {
          const expiry = pass.plan ? formatExpiryLabel(pass.plan.end_date) : null;
          const qrCode = qrCodes[pass.member_id];

          return (
            <article
              key={pass.member_id}
              className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-500/40"
            >
              {/* QR Code & Member Info */}
              <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-center">
                {/* QR Code */}
                <div className="flex-shrink-0 flex flex-col items-center gap-2">
                  {qrCode ? (
                    <img
                      src={qrCode}
                      alt={`QR pass for ${pass.full_name} at ${pass.gym_name}`}
                      className="rounded-lg bg-white p-2 ring-1 ring-slate-700"
                    />
                  ) : (
                    <div className="flex h-40 w-40 items-center justify-center rounded-lg bg-slate-800 ring-1 ring-slate-700">
                      <QrCode className="h-12 w-12 text-slate-500" />
                    </div>
                  )}
                  <p className="text-xs text-slate-400 text-center max-w-[160px]">
                    Scan at front desk for check-in
                  </p>
                </div>

                {/* Member Details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                      <Dumbbell size={18} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-white truncate">{pass.full_name}</h3>
                      <p className="mt-0.5 text-xs text-slate-400 truncate">
                        {pass.gym_name} • {pass.organization_name || "Organization"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-4 text-sm">
                    {pass.plan && (
                      <>
                        <span className="inline-flex items-center gap-1.5 font-medium text-white">
                          <Calendar size={13} />
                          {pass.plan.name}
                        </span>
                        <span className={`inline-flex items-center gap-1 ${expiry.className}`}>
                          <Clock size={12} />
                          {expiry.text}
                        </span>
                      </>
                    )}
                    {!pass.plan && (
                      <span className="inline-flex items-center gap-1.5 text-slate-400">
                        <Calendar size={13} />
                        No active plan
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 text-slate-300">
                      <Trophy size={13} className="text-emerald-400" />
                      <span>{pass.cp_balance.toLocaleString()} CP</span>
                    </span>
                  </div>

                  {/* Pass URL */}
                  {pass.pass_url && (
                    <div className="mt-3">
                      <a
                        href={pass.pass_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition"
                      >
                        <ExternalLink size={14} />
                        <span>Open Full-Screen Pass</span>
                        <CheckCircle size={14} />
                      </a>
                    </div>
                  )}

                  {/* Pay Dues / Renew */}
                  {pass.plan && pass.plan.status === "active" && (
                    <button
                      type="button"
                      onClick={() => setPayModalOpen(true)}
                      className="mt-3 inline-flex items-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition"
                    >
                      <Plus size={12} />
                      <span>Clear Dues / Renew</span>
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>

    <PortalPayModal
      isOpen={payModalOpen}
      onClose={() => setPayModalOpen(false)}
      onSuccess={handlePaymentSuccess}
    />
    </>
  );
}

