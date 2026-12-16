import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Printer } from "lucide-react";
import { api } from "../api";
import { formatDate, formatMoney } from "../format";

function initials(name) {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function Line({ label, value }) {
  return (
    <div className="flex justify-between gap-4 border-b border-[#e2e8f0] py-2 text-sm">
      <span className="text-[#64748b]">{label}</span>
      <span className="text-right font-medium text-[#0f172a]">{value}</span>
    </div>
  );
}

export default function Receipt() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api(`/receipts/${encodeURIComponent(token)}/`)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err.status === 404
              ? "This receipt link is not valid."
              : "Could not load the receipt. Please try again."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (error) {
    return <p className="p-8 text-center text-slate-300">{error}</p>;
  }
  if (!data) {
    return <p className="p-8 text-center text-slate-400">Loading receipt...</p>;
  }

  const { gym, plan } = data;
  const contact = [gym.address, gym.contact_phone].filter(Boolean).join(" · ");
  const hasCoupon = plan && Number(plan.loyalty_discount) > 0;

  return (
    <div className="min-h-screen bg-[#0b1120] px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto max-w-md">
        <article className="rounded-2xl bg-white p-6 text-[#0f172a] [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:rounded-none print:p-0">
          <header className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {gym.logo_url ? (
                <img
                  src={gym.logo_url}
                  alt="Gym logo"
                  className="h-12 w-12 shrink-0 rounded-xl object-cover"
                />
              ) : (
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#d1fae5] font-bold text-[#047857]">
                  {initials(gym.name)}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate font-bold">{gym.name}</p>
                {contact && <p className="text-xs text-[#64748b]">{contact}</p>}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[11px] tracking-widest text-[#64748b]">RECEIPT</p>
              <p className="font-bold">{data.number}</p>
              <p className="text-xs text-[#64748b]">{formatDate(data.date)}</p>
            </div>
          </header>

          {data.is_void && (
            <p className="mt-4 rounded-lg bg-[#fee2e2] px-3 py-2 text-center text-sm font-semibold text-[#b91c1c]">
              VOID: this payment was cancelled
            </p>
          )}

          <p className="mt-5 text-xs text-[#64748b]">Received from</p>
          <p className="mb-3 text-lg font-semibold">{data.member_name}</p>

          {plan && <Line label="Plan" value={plan.name} />}
          {plan && (
            <Line
              label="Valid"
              value={`${formatDate(plan.start_date)} to ${formatDate(plan.end_date)}`}
            />
          )}
          <Line label="Payment method" value={data.method_label} />
          {data.reference && <Line label="Reference" value={data.reference} />}
          {hasCoupon && <Line label="List price" value={formatMoney(plan.list_price)} />}
          {hasCoupon && (
            <Line
              label={`CP coupon (${plan.loyalty_cp_spent} CP used)`}
              value={`-${formatMoney(plan.loyalty_discount)}`}
            />
          )}
          {plan && (
            <Line
              label={hasCoupon ? "Price after coupon" : "Plan price"}
              value={formatMoney(plan.price)}
            />
          )}
          {plan && <Line label="Balance due on this plan" value={formatMoney(plan.balance_due)} />}
          {data.tax && (
            <>
              <Line label="Taxable value" value={formatMoney(data.tax.taxable_value)} />
              <Line
                label={`GST @ ${Number(data.tax.rate)}% (included)`}
                value={formatMoney(data.tax.gst_amount)}
              />
              {data.tax.gst_number && <Line label="GST number" value={data.tax.gst_number} />}
            </>
          )}

          <div className="mt-5 flex items-center justify-between rounded-xl bg-[#ecfdf5] px-4 py-3">
            <span className="text-sm text-[#047857]">Amount paid</span>
            <span
              className={`text-2xl font-bold text-[#065f46] ${data.is_void ? "line-through opacity-60" : ""}`}
            >
              {formatMoney(data.amount)}
            </span>
          </div>

          <p className="mt-5 text-sm leading-relaxed">{data.message}</p>
          <p className="mt-4 text-[11px] text-[#94a3b8]">
            This is a computer-generated receipt and needs no signature.
          </p>
        </article>

        <div className="mt-4 flex justify-center print:hidden">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors duration-150 hover:bg-emerald-400"
          >
            <Printer size={16} />
            Print or save as PDF
          </button>
        </div>
      </div>
    </div>
  );
}