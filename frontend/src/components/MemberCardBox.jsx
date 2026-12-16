import { useState } from "react";
import { CreditCard } from "lucide-react";
import { api, errorText } from "../api";

export default function MemberCardBox({ member, onChange }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(next) {
    setError("");
    setBusy(true);
    try {
      await api(`/members/${member.id}/`, { method: "PATCH", body: { card_number: next } });
      setEditing(false);
      setValue("");
      onChange();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(e) {
    // A card reader types the number and presses Enter, which saves it.
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (value.trim() && !busy) save(value.trim());
  }

  function remove() {
    if (window.confirm(`Remove the card from ${member.full_name}?`)) save("");
  }

  return (
    <section className="space-y-2 rounded-2xl bg-slate-800/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CreditCard size={16} className="text-emerald-400" />
          <h2 className="font-semibold">Check-in card</h2>
        </div>
        {!editing && (
          <div className="flex items-center gap-3 text-sm">
            {member.card_number && (
              <span className="rounded-full bg-slate-700 px-3 py-1 font-mono text-slate-100">
                {member.card_number}
              </span>
            )}
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="text-emerald-400 hover:underline"
            >
              {member.card_number ? "Change" : "Assign card"}
            </button>
            {member.card_number && (
              <button type="button" onClick={remove} className="text-slate-400 hover:text-red-400">
                Remove
              </button>
            )}
          </div>
        )}
      </div>

      {editing && (
        <div className="space-y-2">
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Click here, then tap the card on the reader"
            className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
          />
          <div className="flex gap-3 text-sm">
            <button
              type="button"
              disabled={busy || !value.trim()}
              onClick={() => save(value.trim())}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save card"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setValue("");
                setError("");
              }}
              className="text-slate-400 hover:text-slate-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-red-400">{error}</p>}
    </section>
  );
}