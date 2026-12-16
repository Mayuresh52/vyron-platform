const STATUS = {
  dry_run: "Would send (dry run)",
  sent: "Sent",
  delivered: "Delivered",
  failed: "Failed",
};
const KIND = { expired: "Plan expired" };

const rupees = (v) => `\u20b9${Number(v).toFixed(2)}`;
const when = (iso) =>
  new Date(iso).toLocaleString("en-GB", { hour12: false }).replaceAll("/", "-");

export default function WhatsappLogCard({ log }) {
  if (!log) return null;

  return (
    <div className="space-y-4 rounded-xl border border-slate-700 bg-slate-900/40 p-4">
      <div>
        <p className="font-semibold text-slate-100">Message log</p>
        <p className="mt-1 text-sm text-slate-400">
          Every automatic message the app sent, or would have sent while it is still a dry run.
          Reload the page to see new entries.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg bg-slate-900/60 p-3">
          <p className="text-xs text-slate-500">This month</p>
          <p className="text-xl font-bold text-slate-100">{log.month_count}</p>
          <p className="text-xs text-slate-500">{log.total_count} in total</p>
        </div>
        <div className="rounded-lg bg-slate-900/60 p-3">
          <p className="text-xs text-slate-500">Would cost this month (utility)</p>
          <p className="text-xl font-bold text-slate-100">{rupees(log.month_cost_utility)}</p>
          <p className="text-xs text-slate-500">GST included</p>
        </div>
        <div className="rounded-lg bg-slate-900/60 p-3">
          <p className="text-xs text-slate-500">Would cost this month (marketing)</p>
          <p className="text-xl font-bold text-slate-100">{rupees(log.month_cost_marketing)}</p>
          <p className="text-xs text-slate-500">GST included</p>
        </div>
      </div>
      <p className="text-xs text-slate-500">
        These are estimates from Meta&apos;s published rates. Nothing has been charged, because no message has
        actually been sent yet.
      </p>

      {log.rows.length === 0 ? (
        <p className="rounded-lg bg-slate-900/60 p-3 text-sm text-slate-400">
          Nothing yet. Turn on the switches above, save, and the daily check will list expired plans here.
        </p>
      ) : (
        <div className="max-h-96 divide-y divide-slate-800 overflow-y-auto rounded-lg bg-slate-900/60">
          {log.rows.map((r) => (
            <div key={r.id} className="p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-200">
                  {r.member_name} <span className="font-mono text-xs text-slate-500">{r.phone}</span>
                </p>
                <p className="text-xs text-slate-500">{when(r.created_at)}</p>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                <span className="text-amber-400">{STATUS[r.status] || r.status}</span> {"\u00b7"}{" "}
                {KIND[r.kind] || r.kind}
              </p>
              <p className="mt-1 text-xs text-slate-300">{r.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}