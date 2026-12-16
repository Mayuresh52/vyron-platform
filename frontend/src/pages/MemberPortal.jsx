import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { formatDate } from "../format";
import ClaimMembershipModal from "../components/ClaimMembershipModal";
import MyBookingsCard from "../components/MyBookingsCard";
import PortalPassWallet from "../components/PortalPassWallet";
import PortalWorkoutsCard from "../components/PortalWorkoutsCard";
import PortalReceiptsCard from "../components/PortalReceiptsCard";
import { useAuth } from "../AuthContext";
import {
  ArrowRight,
  Calendar,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  ExternalLink,
  Plus,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";

const todayIso = () => new Date().toLocaleDateString("en-CA");

export default function MemberPortal() {
  const { session } = useAuth();
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedProfile, setExpandedProfile] = useState(null);
  const [isClaimModalOpen, setIsClaimModalOpen] = useState(false);

  const fetchProfiles = useCallback(() => {
    api("/members/portal-summary/")
      .then((data) => {
        // portal-summary returns { profiles: [...] } or direct array
        const list = Array.isArray(data) ? data : data?.profiles || data?.results || [];
        setProfiles(list);
        setLoading(false);
      })
      .catch(() => {
        // Fallback to my-profiles if portal-summary is not available
        api("/members/my-profiles/")
          .then((data) => {
            setProfiles(Array.isArray(data) ? data : data?.results || []);
            setLoading(false);
          })
          .catch(() => {
            setProfiles([]);
            setLoading(false);
          });
      });
  }, []);

  // Load claimed memberships on mount
  useEffect(() => {
    let cancelled = false;
    api("/members/portal-summary/")
      .then((data) => {
        if (!cancelled) {
          const list = Array.isArray(data) ? data : data?.profiles || data?.results || [];
          setProfiles(list);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          api("/members/my-profiles/")
            .then((res) => {
              if (!cancelled) {
                setProfiles(Array.isArray(res) ? res : res?.results || []);
                setLoading(false);
              }
            })
            .catch(() => {
              if (!cancelled) {
                setProfiles([]);
                setLoading(false);
              }
            });
        }
      });
    return () => { cancelled = true; };
  }, []);

  const getDaysRemaining = (endDate) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(0, 0, 0, 0);
    const diff = end - today;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  const formatExpiryLabel = (endDate) => {
    const days = getDaysRemaining(endDate);
    if (days < 0) return { text: `Expired ${Math.abs(days)} day${Math.abs(days) !== 1 ? "s" : ""} ago`, className: "text-rose-400" };
    if (days === 0) return { text: "Expires today", className: "text-amber-400" };
    if (days <= 7) return { text: `${days} day${days !== 1 ? "s" : ""} left`, className: "text-amber-400" };
    return { text: `${days} days left`, className: "text-emerald-400" };
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <div className="mx-auto max-w-4xl px-4 py-12">
          <div className="space-y-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50 p-6" />
            ))}
            <div className="animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50 p-6 h-48" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <Dumbbell size={18} />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-white">VYRON</span>
              <span className="ml-2 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400 ring-1 ring-emerald-500/20">
                Member Portal
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsClaimModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition shadow-lg shadow-emerald-500/20"
            >
              <Plus size={16} />
              <span>Link a Gym Membership</span>
            </button>
            <Link
              to="/explore"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm font-medium text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300 transition"
            >
              <ExternalLink size={14} />
              <span>Explore Facilities</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        {/* My Memberships Section */}
        <section className="mb-10">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">My Memberships</h1>
              <p className="mt-1 text-sm text-slate-400">
                {profiles.length === 0
                  ? "You haven't linked any gym memberships yet."
                  : `${profiles.length} linked membership${profiles.length !== 1 ? "s" : ""}`}
              </p>
            </div>
            {profiles.length > 0 && (
              <button
                type="button"
                onClick={() => setIsClaimModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 transition"
              >
                <Plus size={14} />
                <span>Link Another</span>
              </button>
            )}
          </div>

          {profiles.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30 mb-4">
                <Dumbbell size={24} />
              </div>
              <h2 className="text-lg font-semibold text-white">No memberships linked yet</h2>
              <p className="mt-1.5 max-w-md mx-auto text-sm text-slate-400">
                Link your gym memberships to track your active plans, view Check-In Points (CP), and access your digital pass instantly.
              </p>
              <button
                type="button"
                onClick={() => setIsClaimModalOpen(true)}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition shadow-lg shadow-emerald-500/20"
              >
                <Plus size={16} />
                <span>Link a Gym Membership</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {profiles.map((profile) => {
                const { member, gym, plan, loyalty, pass_token } = profile;
                const isExpired = plan && plan.end_date < todayIso();
                const expiry = plan ? formatExpiryLabel(plan.end_date) : null;
                const cpBalance = loyalty?.cp_balance ?? 0;
                const rankName = loyalty?.rank?.name || "Not ranked";
                const nextRank = loyalty?.next_rank;

                return (
                  <article
                    key={profile.id || member?.id}
                    className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 transition hover:border-emerald-500/40"
                  >
                    {/* Header - Gym Info */}
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                            <Dumbbell size={18} />
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-semibold text-white truncate">{gym?.name || "Gym"}</h3>
                            <p className="mt-0.5 text-xs text-slate-400 truncate">
                              Member: {member?.full_name} • {member?.phone || member?.email}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setExpandedProfile(expandedProfile === profile.id ? null : profile.id)}
                          className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
                          aria-label={expandedProfile === profile.id ? "Collapse" : "Expand"}
                        >
                          {expandedProfile === profile.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>
                      </div>
                    </div>

                    {/* Expandable Content */}
                    {expandedProfile === profile.id && (
                      <div className="border-t border-slate-800/60 bg-slate-950/40 p-5 animate-in slide-in-from-top-2 duration-200">
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                          {/* Active Plan */}
                          {plan ? (
                            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                                <Calendar size={13} />
                                <span>Active Plan</span>
                              </div>
                              <p className="mt-2 font-semibold text-white">{plan.name}</p>
                              <p className={`mt-1 text-sm ${expiry.className}`}>
                                {expiry.text}
                                {plan.end_date && (
                                  <span className="ml-2 text-slate-500">({formatDate(plan.end_date)})</span>
                                )}
                              </p>
                              {plan.start_date && (
                                <p className="mt-1 text-xs text-slate-500">Started {formatDate(plan.start_date)}</p>
                              )}
                            </div>
                          ) : (
                            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                                <Calendar size={13} />
                                <span>Active Plan</span>
                              </div>
                              <p className="mt-2 text-sm text-slate-400">No active plan</p>
                              <p className="mt-1 text-xs text-slate-500">Visit the front desk to purchase a plan</p>
                            </div>
                          )}

                          {/* CP Balance */}
                          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
                            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300/80">
                              <Trophy size={13} />
                              <span>Check-In Points (CP)</span>
                            </div>
                            <p className="mt-2 text-3xl font-bold tabular-nums text-emerald-400">{cpBalance.toLocaleString()}</p>
                            <p className="mt-1 text-sm text-slate-300">
                              Rank: <strong className="text-white">{rankName}</strong>
                            </p>
                            {nextRank && (
                              <div className="mt-2">
                                <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                                  <div
                                    className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                                    style={{ width: `${Math.min(100, Math.max(0, (cpBalance / nextRank.cp_required) * 100))}%` }}
                                  />
                                </div>
                                <p className="mt-1 text-xs text-slate-400">
                                  {nextRank.cp_needed} CP to {nextRank.name}
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Digital Pass */}
                          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                              <Target size={13} />
                              <span>Digital Pass</span>
                            </div>
                            <p className="mt-2 text-sm text-slate-300">Show at front desk for check-in</p>
                            {pass_token && (
                              <Link
                                to={`/m/${pass_token}`}
                                className="mt-3 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition"
                              >
                                <CheckCircle size={16} />
                                <span>Open Digital Pass</span>
                                <ArrowRight size={14} />
                              </Link>
                            )}
                            {!pass_token && (
                              <p className="mt-3 text-xs text-rose-400">Pass token not available</p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Collapsed Summary Row */}
                    {expandedProfile !== profile.id && (
                      <div className="border-t border-slate-800/60 bg-slate-950/40 px-5 py-3">
                        <div className="flex flex-wrap items-center gap-4 text-sm">
                          {plan ? (
                            <>
                              <span className="font-medium text-white">{plan.name}</span>
                              <span className={`flex items-center gap-1 ${expiry.className}`}>
                                <Clock size={12} />
                                {expiry.text}
                              </span>
                            </>
                          ) : (
                            <span className="text-slate-400 flex items-center gap-1">
                              <XCircle size={12} />
                              No active plan
                            </span>
                          )}
                          <span className="flex items-center gap-1.5 text-slate-300">
                            <Trophy size={13} className="text-emerald-400" />
                            <span>{cpBalance.toLocaleString()} CP</span>
                            <span className="text-slate-500">•</span>
                            <span className="font-medium text-white">{rankName}</span>
                          </span>
                          {pass_token && (
                            <Link
                              to={`/m/${pass_token}`}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 transition"
                            >
                              <CheckCircle size={13} />
                              <span>Digital Pass</span>
                              <ExternalLink size={11} />
                            </Link>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* My Bookings Section */}
        <MyBookingsCard />

        {/* QR Pass Wallet Section */}
        <PortalPassWallet />

        {/* Assigned Workouts Section */}
        <PortalWorkoutsCard />

        {/* GST Receipts Section */}
        <PortalReceiptsCard />

        {/* Footer Hint */}
        <div className="mt-8 rounded-xl border border-slate-800/60 bg-slate-900/40 p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <Target size={18} />
            </div>
            <div>
              <h4 className="font-semibold text-white">New to VYRON?</h4>
              <p className="mt-1 text-sm text-slate-400">
                Discover gyms, MMA academies, turfs & studios near you. Connect directly on WhatsApp with zero middlemen.
              </p>
              <Link
                to="/explore"
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3 py-1.5 text-sm font-medium text-emerald-300 hover:bg-emerald-500/20 transition"
              >
                <ExternalLink size={14} />
                <span>Explore Facilities</span>
              </Link>
            </div>
          </div>
        </div>
      </main>

      {/* Claim Membership Modal */}
      <ClaimMembershipModal
        isOpen={isClaimModalOpen}
        onClose={() => setIsClaimModalOpen(false)}
        onClaimed={() => {
          fetchProfiles();
        }}
        userEmail={session?.user?.email || session?.email}
      />
    </div>
  );
}