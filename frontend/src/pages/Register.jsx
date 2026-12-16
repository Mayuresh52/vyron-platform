import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";

const EMPTY = {
  full_name: "",
  email: "",
  phone: "",
  password: "",
  gym_name: "",
  city: "",
  state: "",
};

export default function Register() {
  const { session, loading, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Browser Back from this page always returns to the login page.
  // We add one history entry so that Back is detectable even when the
  // user opened /register directly, then redirect when Back is pressed.
  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    const goToLogin = () => navigate("/login", { replace: true });
    window.addEventListener("popstate", goToLogin);
    return () => window.removeEventListener("popstate", goToLogin);
  }, [navigate]);

  if (loading) return null;
  if (session) return <Navigate to="/" replace />;

  const set = (name) => (e) => setForm({ ...form, [name]: e.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/auth/register-gym/", { method: "POST", body: form });
      await login(form.email, form.password); // then sign in normally
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-900 px-4 py-8">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 rounded-2xl bg-slate-800/50 p-6"
      >
        <h1 className="text-2xl font-bold text-emerald-400">Register your gym</h1>
        {error && <p className="text-sm text-red-400">{error}</p>}

        <h2 className="pt-2 text-sm font-semibold uppercase text-slate-400">
          Owner details
        </h2>
        <Field label="Full name" required value={form.full_name} onChange={set("full_name")} />
        <Field label="Email" type="email" autoComplete="email" required value={form.email} onChange={set("email")} />
        <Field label="Phone" type="tel" required value={form.phone} onChange={set("phone")} />
        <Field label="Password" type="password" autoComplete="new-password" required value={form.password} onChange={set("password")} />

        <h2 className="pt-2 text-sm font-semibold uppercase text-slate-400">
          Gym details
        </h2>
        <Field label="Gym name" required value={form.gym_name} onChange={set("gym_name")} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="City" value={form.city} onChange={set("city")} />
          <Field label="State" value={form.state} onChange={set("state")} />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-emerald-500 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy ? "Creating your gym..." : "Create gym"}
        </button>
        <p className="text-sm text-slate-400">
          Already registered?{" "}
          <Link to="/login" className="text-emerald-400 hover:underline">
            Log in
          </Link>
        </p>
      </form>
    </main>
  );
}