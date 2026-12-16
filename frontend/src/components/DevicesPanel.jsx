import { CreditCard, Fingerprint } from "lucide-react";

function Switch({ on, disabled, onClick, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        on ? "bg-emerald-500" : "bg-slate-700"
      } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
          on ? "left-[22px]" : "left-0.5"
        }`}
      />
    </button>
  );
}

export default function DevicesPanel({ form, setForm }) {
  const grace = Number(form.grace_days) || 0;

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-400">
        Switch card and device check-in on or off for the whole gym. Press Save settings to apply.
      </p>

      <section className="space-y-3 rounded-xl border border-slate-700 bg-slate-900/40 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <CreditCard size={20} className="mt-0.5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-medium text-slate-100">Card check-in (RFID reader)</p>
              <p className="text-xs text-slate-400">
                Members tap a card on a USB reader at the front desk.
              </p>
            </div>
          </div>
          <Switch
            on={form.card_checkin_enabled}
            label="Card check-in"
            onClick={() => setForm((f) => ({ ...f, card_checkin_enabled: !f.card_checkin_enabled }))}
          />
        </div>

        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-300">
          <li>Plug a USB RFID card reader into the front-desk computer. It types the card number like a keyboard.</li>
          <li>Open a member and save their card number: click the Card number box and tap the card.</li>
          <li>On the Check-in page, turn on Card scanner, then tap cards.</li>
        </ol>

        <p className="rounded-lg bg-slate-900/60 p-3 text-xs text-slate-400">
          Expired plans: staff can admit a member whose plan ended up to <b>{grace}</b> day{grace === 1 ? "" : "s"} ago.
          After that the plan must be renewed and nobody can override it. Change the days in the Check-in Rules tab.
        </p>
      </section>

      <section className="space-y-2 rounded-xl border border-slate-700 bg-slate-900/40 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Fingerprint size={20} className="mt-0.5 shrink-0 text-slate-500" />
            <div>
              <p className="font-medium text-slate-100">Biometric devices</p>
              <p className="text-xs text-slate-500">Fingerprint and face machines.</p>
            </div>
          </div>
          <Switch on={false} disabled label="Biometric devices" onClick={() => {}} />
        </div>
        <p className="text-xs text-slate-500">Coming later. It needs a device to be connected first.</p>
      </section>
    </div>
  );
}