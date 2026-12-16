import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, MessageCircle, Phone, Users } from "lucide-react";
import { api, errorText } from "../api";
import { formatDate } from "../format";
import { useAuth } from "../AuthContext";
import { whatsappLink } from "../whatsapp";

const TITLES = {
  checkins: ["Check-ins today", "Members who checked in today."],
  active: ["Active plans", "Members with a running subscription."],
  expired: ["Expired plans", "Members who need to renew."],
  new: ["New members", "Members who joined this month."],
  expiring: ["Expiring soon", "Members whose plan is ending soon."],
  inactive: ["Not seen recently", "Members with a running plan who have not visited lately."],
};

function initials(name) {
  return (name || "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
}

function DaysBadge({ days }) {
  if (days === null) return <span className="text-slate-500">No plan</span>;
  const [text, tone] =
    days < 0
      ? [`Expired ${-days}d ago`, "bg-red-500/15 text-red-400"]
      : days === 0
        ? ["Ends today", "bg-amber-500/15 text-amber-400"]
        : days <= 7
          ? [`${days}d left`, "bg-amber-500/15 text-amber-400"]
          : [`${days}d left`, "bg-emerald-500/15 text-emerald-400"];
  return <span className={`rounded-full px-2 py-0.5 text-xs ${tone}`}>{text}</span>;
}

export default function MemberList() {
  const { group } = useParams();
  const [searchParams] = useSearchParams();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [title, subtitle] = TITLES[group] || ["Members", ""];
  const { session } = useAuth();
  const gymName = session.gym?.name || "our gym";
  const remind = ["inactive", "expiring", "expired"].includes(group);
  const messageFor = (r) =>
    group === "inactive"
      ? `Hi ${r.full_name}, we haven't seen you at ${gymName} for a while. Hope all is well. Come back and train with us!`
      : `Hi ${r.full_name}, your ${r.plan_name || ""} membership at ${gymName} ends on ${r.end_date ? formatDate(r.end_date) : "soon"}. Renew now and keep your streak going!`;
  const query = new URLSearchParams(searchParams);
  query.set("group", group);
  const queryText = query.toString();

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    api(`/reports/member-list/?${queryText}`)
      .then((data) => {
        if (!cancelled) setRows(data.results);
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err));
      });
    return () => {
      cancelled = true;
    };
  }, [queryText]);

  return (
    <div className="space-y-6">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-slate-100">
        <ArrowLeft size={16} /> Dashboard
      </Link>
      <div>
        <h1 className="text-2xl font-bold text-slate-100">
          {title}
          {rows ? ` (${rows.length})` : ""}
        </h1>
        <p className="mt-1 text-slate-400">{subtitle}</p>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {!rows && !error && <div className="skeleton h-48" />}

      {rows && rows.length === 0 && (
        <div className="bg-slate-800/50 flex items-center gap-3 p-6 text-slate-400">
          <Users size={20} /> Nobody here right now.
        </div>
      )}

      {rows && rows.length > 0 && (
        <div className="bg-slate-800/50 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Member</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">Plan</th>
                <th className="px-4 py-3 font-medium">Ends on</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Last visit</th>
                {remind && <th className="px-4 py-3 font-medium">Remind</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700">
              {rows.map((r) => (
                <tr key={r.member} className="transition-colors duration-150 hover:bg-slate-800">
                  <td className="px-4 py-3">
                    <Link to={`/members/${r.member}`} className="flex items-center gap-3 hover:text-emerald-400">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-700 text-xs font-semibold">
                        {initials(r.full_name)}
                      </span>
                      <span className="font-medium">{r.full_name}</span>
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <a href={`tel:${r.phone}`} className="inline-flex items-center gap-2 text-slate-300 hover:text-emerald-400">
                      <Phone size={14} /> {r.phone}
                    </a>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{r.plan_name || "—"}</td>
                  <td className="px-4 py-3 text-slate-300">{r.end_date ? formatDate(r.end_date) : "—"}</td>
                  <td className="px-4 py-3"><DaysBadge days={r.days_left} /></td>
                  <td className="px-4 py-3 text-slate-400">{r.last_visit ? formatDate(r.last_visit) : "Never"}</td>
                  {remind && (
                    <td className="px-4 py-3">
                      {whatsappLink(r.phone, messageFor(r)) && (
                        <a
                          href={whatsappLink(r.phone, messageFor(r))}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Send WhatsApp reminder to ${r.full_name}`}
                          aria-label={`Send WhatsApp reminder to ${r.full_name}`}
                          className="inline-flex rounded-lg p-2 text-emerald-400 transition-colors duration-150 hover:bg-emerald-500/15"
                        >
                          <MessageCircle size={18} />
                        </a>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows && rows.length >= 200 && (
        <p className="text-xs text-slate-500">Showing the first 200 members.</p>
      )}
    </div>
  );
}