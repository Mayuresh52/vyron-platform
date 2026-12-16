import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, errorText } from "../api";
import Field from "../components/Field";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const uid = params.get("uid") || "";
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (password !== again) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const data = await api("/auth/password-reset/confirm/", {
        method: "POST",
        body: { uid, token, new_password: password },
      });
      setDone(data.detail);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm space-y-4 rounded-2xl bg-slate-800/50 p-6"
      >
        <h1 className="text-2xl font-bold text-emerald-400">Choose a new password</h1>

        {!uid || !token ? (
          <p className="text-sm text-red-400">
            This reset link is not complete. Please open the link from your email again.
          </p>
        ) : done ? (
          <p className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400">{done}</p>
        ) : (
          <>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <Field
              label="New password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Field
              label="Type it again"
              type="password"
              autoComplete="new-password"
              required
              value={again}
              onChange={(e) => setAgain(e.target.value)}
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-emerald-500 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? "Saving..." : "Change password"}
            </button>
          </>
        )}

        <p className="text-sm">
          <Link to="/login" className="text-emerald-400 hover:underline">
            Go to log in
          </Link>
          {error && !done && (
            <>
              {" \u00b7 "}
              <Link to="/forgot-password" className="text-emerald-400 hover:underline">
                Ask for a new link
              </Link>
            </>
          )}
        </p>
      </form>
    </main>
  );
}