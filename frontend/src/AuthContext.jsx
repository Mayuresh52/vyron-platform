import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null); // { user, gym, role } or null
  const [loading, setLoading] = useState(true);

  // On every page load, ask the server who we are (the cookie does the proof).
  useEffect(() => {
    api("/auth/me/")
      .then(setSession)
      .catch(() => setSession(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password, role) {
    const data = await api("/auth/login/", {
      method: "POST",
      body: { email, password, role },
    });
    setSession(data);
  }

  // After a logo upload, update the gym in the session without reloading.
  function setGymLogo(logo_url) {
    setSession((s) => (s && s.gym ? { ...s, gym: { ...s.gym, logo_url } } : s));
  }

  // After saving Settings, update the gym name in the session without reloading.
  function setGymName(name) {
    setSession((s) => (s && s.gym ? { ...s, gym: { ...s.gym, name } } : s));
  }

  // True if the logged-in user has ANY of these switches (the owner has all of them).
  function can(...keys) {
    const mine = (session && session.permissions) || [];
    return keys.some((key) => mine.includes(key));
  }

  async function logout() {
    await api("/auth/logout/", { method: "POST" });
    setSession(null);
  }

  return (
    <AuthContext.Provider value={{ session, loading, login, logout, setGymLogo, setGymName, can }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
