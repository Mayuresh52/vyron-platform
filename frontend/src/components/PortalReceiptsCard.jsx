import { useEffect, useState, useCallback } from "react";
import { api } from "../api";
import { formatDate } from "../format";
import {
  FileText,
  Calendar,
  DollarSign,
  Download,
  ExternalLink,
  Printer,
  Receipt,
  ChevronDown,
  ChevronUp,
  Loader2,
} from "lucide-react";

const formatINR = (amount) => {
  const n = Number(amount);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n);
};

export default function PortalReceiptsCard() {
  const [receipts, setReceipts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedReceipt, setExpandedReceipt] = useState(null);

  const fetchReceipts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api("/members/portal/receipts/");
      const list = data?.receipts || [];
      setReceipts(list);
    } catch (err) {
      console.error("Failed to load receipts:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReceipts();
  }, [fetchReceipts]);

  const getTaxBreakdown = (tax) => {
    if (!tax) return null;
    const rate = Number(tax.rate || 0);
    const taxable = Number(tax.taxable_value || 0);
    const gstAmount = Number(tax.gst_amount || 0);
    const isIGST = rate === Number(rate) && rate % 2 !== 0; // Simplified; in real app check state

    // CGST/SGST = half each for intra-state, IGST for inter-state
    // For display, we'll show CGST+SGST breakdown
    return {
      cgst: isIGST ? 0 : gstAmount / 2,
      sgst: isIGST ? 0 : gstAmount / 2,
      igst: isIGST ? gstAmount : 0,
      rate,
      taxable,
      gstAmount,
      gstNumber: tax.gst_number || "—",
    };
  };

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex items-center gap-2.5 mb-6">
          <Receipt className="h-5 w-5 text-emerald-400" />
          <h2 className="text-xl font-bold text-white">GST Receipts & Payment History</h2>
        </div>
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="animate-pulse rounded-xl border border-slate-800 bg-slate-900/50 p-5" />
          ))}
        </div>
      </section>
    );
  }

  if (receipts.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30 mb-4">
          <Receipt size={24} />
        </div>
        <h3 className="text-lg font-semibold text-white">No payment history yet</h3>
        <p className="mt-1.5 max-w-md mx-auto text-sm text-slate-400">
          Your GST receipts will appear here once you make a payment at a linked gym.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
      <div className="flex items-center gap-2.5 mb-6">
        <Receipt className="h-5 w-5 text-emerald-400" />
        <h2 className="text-xl font-bold text-white">GST Receipts & Payment History</h2>
        <span className="ml-auto px-2 py-0.5 rounded-full bg-emerald-500/10 text-[11px] font-medium text-emerald-400 ring-1 ring-emerald-500/20">
          {receipts.length} receipt{receipts.length !== 1 ? "s" : ""}
        </span>
      </div>

      <div className="space-y-4">
        {receipts.map((receipt) => {
          const isExpanded = expandedReceipt === receipt.number;
          const tax = getTaxBreakdown(receipt.tax);

          return (
            <article
              key={receipt.number}
              className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 transition hover:border-emerald-500/40"
            >
              {/* Header */}
              <button
                type="button"
                onClick={() => setExpandedReceipt(isExpanded ? null : receipt.number)}
                className="w-full flex items-center justify-between gap-4 p-5 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                    <Receipt size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-white truncate">
                      Receipt {receipt.number}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400 truncate">
                      {receipt.gym?.name || "Gym"} • {receipt.member_name}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                    <Calendar size={12} />
                    <span>{formatDate(receipt.date)}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-400">
                    <DollarSign size={12} />
                    {formatINR(receipt.amount)}
                  </span>
                  {receipt.is_void && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-400">
                      VOID
                    </span>
                  )}
                  {isExpanded ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
                </div>
              </button>

              {/* Expanded Content */}
              {isExpanded && (
                <div className="border-t border-slate-800/60 bg-slate-950/40 p-5 animate-in slide-in-from-top-2 duration-200">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-4">
                    {/* Plan */}
                    {receipt.plan && (
                      <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 sm:col-span-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Plan</p>
                        <p className="mt-1 font-medium text-white">{receipt.plan.name}</p>
                        <p className="mt-1 text-xs text-slate-400">
                          {formatDate(receipt.plan.start_date)} – {formatDate(receipt.plan.end_date)}
                        </p>
                        {receipt.plan.loyalty_discount && receipt.plan.loyalty_discount > 0 && (
                          <p className="mt-1 text-xs text-emerald-400">
                            Loyalty discount: {formatINR(receipt.plan.loyalty_discount)} ({receipt.plan.loyalty_cp_spent} CP)
                          </p>
                        )}
                      </div>
                    )}

                    {/* Payment Details */}
                    <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Payment</p>
                      <div className="mt-2 space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Method</span>
                          <span className="text-white capitalize">{receipt.method_label || receipt.method}</span>
                        </div>
                        {receipt.reference && (
                          <div className="flex justify-between">
                            <span className="text-slate-400">Reference</span>
                            <span className="text-white font-mono text-xs">{receipt.reference}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-slate-400">Status</span>
                          <span className={receipt.is_void ? "text-rose-400" : "text-emerald-400"}>
                            {receipt.is_void ? "Voided" : "Completed"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Gym Details */}
                    {receipt.gym && (
                      <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Facility</p>
                        <p className="mt-1 font-medium text-white">{receipt.gym.name}</p>
                        {receipt.gym.address && (
                          <p className="mt-1 text-xs text-slate-400">{receipt.gym.address}</p>
                        )}
                        {receipt.gym.contact_phone && (
                          <p className="mt-1 text-xs text-slate-400">{receipt.gym.contact_phone}</p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* GST Breakdown */}
                  {tax && (
                    <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] p-4 mb-4">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300/80 mb-3">
                        <FileText size={13} />
                        <span>GST Breakdown (Inclusive)</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        <div>
                          <p className="text-slate-400">Taxable Value</p>
                          <p className="font-medium text-white">{formatINR(tax.taxable_value)}</p>
                        </div>
                        <div>
                          <p className="text-slate-400">GST Rate</p>
                          <p className="font-medium text-white">{tax.rate}%</p>
                        </div>
                        {tax.igst > 0 ? (
                          <div className="col-span-2">
                            <p className="text-slate-400">IGST ({tax.rate}%)</p>
                            <p className="font-medium text-white">{formatINR(tax.igst)}</p>
                          </div>
                        ) : (
                          <>
                            <div>
                              <p className="text-slate-400">CGST ({tax.rate / 2}%)</p>
                              <p className="font-medium text-white">{formatINR(tax.cgst)}</p>
                            </div>
                            <div>
                              <p className="text-slate-400">SGST ({tax.rate / 2}%)</p>
                              <p className="font-medium text-white">{formatINR(tax.sgst)}</p>
                            </div>
                          </>
                        )}
                        <div className="col-span-2 border-t border-emerald-500/20 pt-2">
                          <p className="text-slate-400">Total GST</p>
                          <p className="font-medium text-emerald-400">{formatINR(tax.gstAmount)}</p>
                        </div>
                        {tax.gstNumber && tax.gstNumber !== "—" && (
                          <div className="col-span-2">
                            <p className="text-slate-400">GSTIN</p>
                            <p className="font-mono text-xs text-white">{tax.gstNumber}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-wrap gap-3">
                    <button
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 transition"
                    >
                      <Printer size={14} />
                      <span>Print Receipt</span>
                    </button>
                    <a
                      href={receipt.url || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition"
                    >
                      <ExternalLink size={14} />
                      <span>View Full Receipt</span>
                    </a>
                    <a
                      href={receipt.url || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      download
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 transition"
                    >
                      <Download size={14} />
                      <span>Download PDF</span>
                    </a>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}