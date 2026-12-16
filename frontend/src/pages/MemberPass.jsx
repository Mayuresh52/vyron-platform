import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import QRCode from "qrcode";
import { api } from "../api";
import { formatDate } from "../format";

const todayIso = () => new Date().toLocaleDateString("en-CA");

export default function MemberPass() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    let cancelled = false;
    api(`/pass/${encodeURIComponent(token)}/`)
      .then(async (d) => {
        const img = await QRCode.toDataURL(d.code, {
          width: 280,
          margin: 1,
          errorCorrectionLevel: "M",
        });
        if (!cancelled) {
          setData(d);
          setQr(img);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err.status === 404
            ? "This pass link is not valid. Please ask the front desk for a new one."
            : err.status === 429
              ? "Too many requests. Please try again in a minute."
              : "Could not load your pass. Please try again."
        );
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (error) return <p className="p-8 text-center text-slate-300">{error}</p>;
  if (!data) return <p className="p-8 text-center text-slate-400">Loading your pass...</p>;

  const { gym, plan, loyalty } = data;
  const expired = plan && plan.end_date < todayIso();
  const nextRank = loyalty.next_rank;
  const floor = loyalty.rank ? loyalty.rank.cp_required : 0;
  const pct = nextRank
    ? Math.max(
        0,
        Math.min(100, Math.round(((loyalty.earned - floor) / (nextRank.cp_required - floor)) * 100))
      )
    : 100;

  return (
    <div className="min-h-screen bg-[#0b1120] px-4 py-8">
      <div className="mx-auto max-w-sm space-y-4">
        <header className="text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">{gym.name}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-100">{data.member_name}</h1>
        </header>

        <section className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Membership</p>
          {plan ? (
            <>
              <p className="mt-1 font-semibold text-slate-100">{plan.name}</p>
              <p className={`text-sm ${expired ? "text-rose-400" : "text-emerald-400"}`}>
                {expired ? "Expired on " : "Valid until "}
                {formatDate(plan.end_date)}
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm text-slate-400">No active plan. Please visit the front desk.</p>
          )}
        </section>

        {loyalty.enabled && (
          <section className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">
              Your CP points
            </p>
            <p className="mt-1 text-4xl font-bold tabular-nums text-emerald-400">
              {loyalty.cp_balance}
            </p>

            <p className="mt-3 text-sm text-slate-200">
              Rank: <strong>{loyalty.rank ? loyalty.rank.name : "Not ranked yet"}</strong>
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
              <div className="h-full rounded-full bg-emerald-400" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {nextRank
                ? `${nextRank.cp_needed} more CP earned to reach ${nextRank.name}`
                : "Top rank reached. Well done!"}
            </p>

            {loyalty.ready_reward && (
              <p className="mt-3 rounded-lg bg-emerald-500/15 px-3 py-2 text-sm text-emerald-200">
                Reward ready: {loyalty.ready_reward.name} ({loyalty.ready_reward.discount_percent}% off
                your next renewal). Ask at the front desk.
              </p>
            )}
            {loyalty.next_reward && (
              <p className="mt-2 text-xs text-slate-400">
                Next reward: {loyalty.next_reward.name}, {loyalty.next_reward.cp_needed} CP to go.
              </p>
            )}
          </section>
        )}

        <section className="rounded-2xl bg-white p-5 text-center text-slate-900">
          <p className="text-sm font-semibold text-slate-500">Show this at the front desk</p>
          <img src={qr} alt="Your QR pass" className="mx-auto my-3 h-56 w-56" />
          <p className="break-all font-mono text-xs text-slate-500">{data.code}</p>
        </section>

        <p className="text-center text-xs text-slate-500">
          Tip: add this page to your phone&apos;s home screen for quick access. This is your
          personal link, please do not share it.
        </p>
      </div>
    </div>
  );
}