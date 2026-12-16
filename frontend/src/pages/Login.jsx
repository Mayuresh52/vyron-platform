import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { errorText } from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";
import SelectField from "../components/SelectField";


export default function Login() {
  const { session, loading, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("");  
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (loading) return null;
  if (session) return <Navigate to="/" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(email, password, role); // success: session is set, we redirect above
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-2xl bg-slate-800/50 p-6"
      >
        <h1 className="text-2xl font-bold text-emerald-400">Log in</h1>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <SelectField
          label="Role"
          required
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="">Choose your role</option>
          <option value="owner">Owner</option>
          <option value="receptionist">Receptionist</option>
          <option value="trainer">Trainer</option>
        </SelectField>
<p className="text-right text-sm">
          <Link to="/forgot-password" className="text-emerald-400 hover:underline">
            Forgot password?
          </Link>
        </p>
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-emerald-500 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy ? "Logging in..." : "Log in"}
        </button>
        <p className="text-sm text-slate-400">
          New gym?{" "}
          <Link to="/register" className="text-emerald-400 hover:underline">
            Register your gym
          </Link>
        </p>
      </form>
    </main>
  );
}