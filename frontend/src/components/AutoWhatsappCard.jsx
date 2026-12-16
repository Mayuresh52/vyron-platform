import { useState } from "react";

const UTILITY_RATE = 0.115;
const MARKETING_RATE = 0.8631;
const GST = 0.18;

const rupees = (n) => `\u20b9${n.toFixed(2)}`;

function Switch({ on, onClick, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        on ? "bg-emerald-500" : "bg-slate-700"
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
          on ? "left-[22px]" : "left-0.5"
        }`}
      />
    </button>
  );
}

export default function AutoWhatsappCard({ form, setForm }) {
  const [count, setCount] = useState("");
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const utility = n * UTILITY_RATE * (1 + GST);
  const marketing = n * MARKETING_RATE * (1 + GST);

  const flip = (name) => setForm((f) => ({ ...f, [name]: !f[name] }));

  return (
    <div className="space-y-4 rounded-xl border border-slate-700 bg-slate-900/40 p-4">
      <div>
        <p className="font-semibold text-slate-100">Automatic WhatsApp (paid, optional)</p>
        <p className="mt-1 text-sm text-slate-400">
          Instead of pressing a WhatsApp button yourself, the app can send reminders on its own through
          the official WhatsApp Business API. Meta charges for every delivered message. It is off until
          you turn it on.
        </p>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-200">Turn on automatic WhatsApp</p>
          <p className="text-xs text-slate-500">Master switch for this gym.</p>
        </div>
        <Switch on={form.auto_wa_enabled} onClick={() => flip("auto_wa_enabled")} label="Automatic WhatsApp" />
      </div>

      {form.auto_wa_enabled && (
        <>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-slate-200">Send the &ldquo;Plan expired&rdquo; message</p>
              <p className="text-xs text-slate-500">Sent once, after a member&apos;s plan ends.</p>
            </div>
            <Switch on={form.auto_wa_expired} onClick={() => flip("auto_wa_expired")} label="Plan expired message" />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-slate-200">Test mode</p>
              <p className="text-xs text-slate-500">
                While this is on, nothing is sent to your members. Keep it on until you have tested.
              </p>
            </div>
            <Switch on={form.auto_wa_test_mode} onClick={() => flip("auto_wa_test_mode")} label="Test mode" />
          </div>
        </>
      )}

      <div className="rounded-lg bg-slate-900/60 p-3">
        <p className="text-sm font-medium text-slate-200">What will it cost?</p>
        <label className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-400">
          About how many plans expire in a month?
          <input
            type="number"
            min="0"
            value={count}
            onChange={(e) => setCount(e.target.value)}
            className="w-24 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
          />
        </label>
        {n > 0 && (
          <p className="mt-2 text-sm text-slate-300">
            About <b>{rupees(utility)}</b> a month if Meta treats the message as <i>utility</i>, or{" "}
            <b>{rupees(marketing)}</b> if it treats it as <i>marketing</i> (GST included).
          </p>
        )}
        <p className="mt-2 text-xs text-slate-500">
          Rates: {"\u20b9"}{UTILITY_RATE} (utility) and {"\u20b9"}{MARKETING_RATE} (marketing) per delivered
          message, plus 18% GST. Meta decides the category, and a &ldquo;Renew now&rdquo; style message may be counted
          as marketing. Rates can change, and a WhatsApp provider may add its own fee.
        </p>
      </div>

      <p className="text-xs text-amber-400">
        Your choices are saved, but nothing is sent yet. Sending is built in the next steps.
      </p>
    </div>
  );
}