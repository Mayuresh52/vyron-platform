
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, errorText } from "../api";
import Field from "../components/Field";

export default function AcceptInvitation() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const token = searchParams.get("token");

  const [form, setForm] = useState({
    full_name: "",
    password: "",
  });

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (name) => (event) =>
    setForm({ ...form, [name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      await api("/staff/accept-invitation/", {
        method: "POST",
        body: {
          token,
          full_name: form.full_name,
          password: form.password,
        },
      });

      navigate("/login", {
        replace: true,
        state: {
          message: "Invitation accepted! You can now log in.",
        },
      });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
        <div className="w-full max-w-md rounded-2xl bg-slate-800 p-6 text-center">
          <h1 className="text-xl font-bold text-red-400">
            Invalid invitation link
          </h1>
          <p className="mt-3 text-sm text-slate-400">
            This link does not contain an invitation token.
          </p>
          <Link
            to="/login"
            className="mt-5 inline-block text-emerald-400 hover:underline"
          >
            Go to login
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-900 px-4 py-8">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 rounded-2xl bg-slate-800/50 p-6"
      >
        <h1 className="text-2xl font-bold text-emerald-400">
          Accept your invitation
        </h1>

        <p className="text-sm text-slate-400">
          Create your staff account to join your gym.
        </p>

        {error && (
          <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
            {error}
          </p>
        )}

        <Field
          label="Full name"
          required
          value={form.full_name}
          onChange={set("full_name")}
        />

        <Field
          label="Create password"
          type="password"
          required
          autoComplete="new-password"
          value={form.password}
          onChange={set("password")}
        />

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-emerald-500 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy ? "Accepting invitation..." : "Accept invitation"}
        </button>

        <p className="text-center text-sm text-slate-400">
          Already have an account?{" "}
          <Link to="/login" className="text-emerald-400 hover:underline">
            Log in first
          </Link>
        </p>
      </form>
    </main>
  );
}
