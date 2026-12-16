import { useState } from "react";
import { Link } from "react-router-dom";
import { api, errorText } from "../api";
import Field from "../components/Field";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const data = await api("/auth/password-reset/", {
        method: "POST",
        body: { email: email.trim() },
      });
      setMessage(data.detail);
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
        <h1 className="text-2xl font-bold text-emerald-400">Forgot password</h1>
        <p className="text-sm text-slate-400">
          Enter your email and we will send you a link to choose a new password.
        </p>
        {error && <p className="text-sm text-red-400">{error}</p>}
        {message && (
          <p className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-400">{message}</p>
        )}
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-emerald-500 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy ? "Sending..." : "Send reset link"}
        </button>
        <p className="text-xs text-slate-500">
          Receptionists and trainers whose login was created by the owner should ask the
          owner to reset their password.
        </p>
        <p className="text-sm">
          <Link to="/login" className="text-emerald-400 hover:underline">
            Back to log in
          </Link>
        </p>
      </form>
    </main>
  );
}