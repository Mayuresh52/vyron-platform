import { useState, useEffect, useRef } from "react";
import { api } from "../api";
import { X, Loader2, CheckCircle, AlertCircle, Phone, Mail, Link2, Eye, EyeOff } from "lucide-react";

function extractTokenFromUrl(url) {
  if (!url) return null;
  const patterns = [
    /\/m\/([a-zA-Z0-9_-]+)/,
    /\/pass\/([a-zA-Z0-9_-]+)/,
    /token=([a-zA-Z0-9_-]+)/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  // If it looks like a raw token (alphanumeric, 8+ chars)
  const trimmed = url.trim();
  if (/^[a-zA-Z0-9_-]{8,}$/.test(trimmed)) return trimmed;
  return null;
}

export default function ClaimMembershipModal({ isOpen, onClose, onClaimed, userEmail }) {
  const [activeTab, setActiveTab] = useState("auto"); // "auto" | "token"
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [claimedProfiles, setClaimedProfiles] = useState([]);
  const [phone, setPhone] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [showToken, setShowToken] = useState(false);
  const modalRef = useRef(null);
  const focusRef = useRef(null);

  // Focus management when modal opens
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      setTimeout(() => focusRef.current?.focus(), 50);
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setActiveTab("auto");
      setError("");
      setSuccess("");
      setClaimedProfiles([]);
      setPhone("");
      setTokenInput("");
      setShowToken(false);
    }
  }, [isOpen]);

  const handleAutoClaim = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setClaimedProfiles([]);
    setLoading(true);

    const digitsOnly = phone.replace(/\D/g, "");
    const payload = { mode: "auto" };
    if (digitsOnly.length === 10) payload.phone = digitsOnly;
    // Email is taken from the logged-in user session on the backend

    try {
      const data = await api("/members/claim/", { method: "POST", body: payload });
      if (data?.profiles?.length) {
        setClaimedProfiles(data.profiles);
        setSuccess(`Successfully linked ${data.profiles.length} membership${data.profiles.length !== 1 ? "s" : ""}!`);
      } else {
        setSuccess("Membership claimed! Your portal will refresh shortly.");
      }
      onClaimed?.();
    } catch (err) {
      setError(err.data?.detail || err.data?.message || "Failed to claim membership. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleTokenClaim = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setClaimedProfiles([]);
    setLoading(true);

    const token = extractTokenFromUrl(tokenInput);
    if (!token) {
      setError("Please enter a valid VYRON pass link or token.");
      setLoading(false);
      return;
    }

    try {
      const data = await api("/members/claim/", { method: "POST", body: { token } });
      if (data?.profiles?.length) {
        setClaimedProfiles(data.profiles);
        setSuccess(`Successfully linked ${data.profiles.length} membership${data.profiles.length !== 1 ? "s" : ""}!`);
      } else {
        setSuccess("Membership claimed! Your portal will refresh shortly.");
      }
      onClaimed?.();
    } catch (err) {
      setError(err.data?.detail || err.data?.message || "Invalid or expired pass token. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={() => onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        ref={modalRef}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl animate-in slide-in-from-top-2 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 id="modal-title" className="text-lg font-semibold text-white">Link a Gym Membership</h2>
          <button
            type="button"
            onClick={() => onClose()}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab("auto")}
            className={`flex-1 py-3 text-sm font-medium transition ${
              activeTab === "auto"
                ? "text-emerald-400 border-b-2 border-emerald-500"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Phone className="inline-block mr-1.5" size={14} />
            Auto-Match by Email / Phone
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("token")}
            className={`flex-1 py-3 text-sm font-medium transition ${
              activeTab === "token"
                ? "text-emerald-400 border-b-2 border-emerald-500"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Link2 className="inline-block mr-1.5" size={14} />
            Paste Pass Link or Token
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-5">
          {error && (
            <div className="mb-4 rounded-lg bg-rose-500/15 border border-rose-500/30 p-3 text-sm text-rose-300 flex items-start gap-2">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="mb-4 rounded-lg bg-emerald-500/15 border border-emerald-500/30 p-3 text-sm text-emerald-300">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle size={16} />
                <span className="font-medium">{success}</span>
              </div>
              {claimedProfiles.length > 0 && (
                <div className="space-y-2">
                  {claimedProfiles.map((profile, idx) => (
                    <div key={idx} className="rounded-lg bg-slate-800/50 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-white">{profile.gym?.name || "Gym"}</span>
                        <span className="text-emerald-400 font-mono">{profile.loyalty?.cp_balance ?? 0} CP</span>
                      </div>
                      <div className="text-slate-400">
                        {profile.member?.full_name} • {profile.plan?.name || "No active plan"}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!success && (
            <>
              {/* Auto-Match Tab */}
              {activeTab === "auto" && (
                <form onSubmit={handleAutoClaim} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Your Email (from account)
                    </label>
                    <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5">
                      <Mail size={16} className="text-slate-500" />
                      <span className="text-sm text-slate-300">{userEmail || "Not available"}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">We'll search for memberships matching this email.</p>
                  </div>

                  <div>
                    <label htmlFor="phone" className="block text-xs font-medium text-slate-400 mb-1.5">
                      Mobile Number (optional)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">+91</span>
                      <input
                        ref={focusRef}
                        id="phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                        placeholder="98765 43210"
                        maxLength={10}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900/50 pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none transition"
                        inputMode="numeric"
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">10-digit Indian mobile number. Helps find memberships if email doesn't match.</p>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Searching &amp; Linking...</span>
                      </>
                    ) : (
                      <>
                        <Phone size={16} />
                        <span>Link Memberships</span>
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* Token Tab */}
              {activeTab === "token" && (
                <form onSubmit={handleTokenClaim} className="space-y-4">
                  <div>
                    <label htmlFor="token" className="block text-xs font-medium text-slate-400 mb-1.5">
                      Pass URL or Token
                    </label>
                    <div className="relative">
                      <input
                        ref={focusRef}
                        id="token"
                        type={showToken ? "text" : "password"}
                        value={tokenInput}
                        onChange={(e) => setTokenInput(e.target.value)}
                        placeholder="https://vyron.app/m/abc123xyz or abc123xyz"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900/50 pr-12 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowToken(!showToken)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        aria-label={showToken ? "Hide token" : "Show token"}
                      >
                        {showToken ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">
                      Paste your full digital pass link (e.g., <code className="text-slate-300 bg-slate-800 px-1 rounded">https://app.vyron.com/m/token123</code>) or just the token string.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !tokenInput.trim()}
                    className="w-full rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Verifying &amp; Linking...</span>
                      </>
                    ) : (
                      <>
                        <Link2 size={16} />
                        <span>Link Membership</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="border-t border-slate-800 px-5 py-4 flex items-center justify-end gap-3">
          {success ? (
            <button
              type="button"
              onClick={() => onClose()}
              className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition"
            >
              Continue to Portal
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onClose()}
              className="rounded-xl border border-slate-700 bg-slate-900 px-5 py-2.5 text-sm font-medium text-slate-300 hover:border-slate-600 hover:text-white transition"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}