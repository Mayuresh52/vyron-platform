import { useState } from "react";
import { api, errorText } from "../api";
import Field from "../components/Field";

export default function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (password !== again) {
      setError("The two new passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const data = await api("/auth/change-password/", {
        method: "POST",
        body: { current_password: current, new_password: password },
      });
      setNotice(data.detail);
      setCurrent("");
      setPassword("");
      setAgain("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-emerald-400">Change password</h1>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {notice && (
        <p className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400">{notice}</p>
      )}

      <form onSubmit={submit} className="bg-slate-800/50 max-w-md space-y-4 p-4">
        <Field
          label="Current password"
          type="password"
          autoComplete="current-password"
          required
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Field
          label="Type the new password again"
          type="password"
          autoComplete="new-password"
          required
          value={again}
          onChange={(e) => setAgain(e.target.value)}
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy ? "Saving..." : "Change password"}
        </button>
      </form>
    </div>
  );
}