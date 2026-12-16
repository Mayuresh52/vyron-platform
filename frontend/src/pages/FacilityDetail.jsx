import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BadgeCheck,
  Building2,
  Clock,
  Copy,
  Dumbbell,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  Loader2,
  MapPin,
  MapPinCheck,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import FacilityScheduleSection from "../components/FacilityScheduleSection";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL ||
  (window.location.hostname.includes("workers.dev")
    ? "https://vyron-gym-saas.onrender.com"
    : "http://127.0.0.1:8000");

const DAY_ORDER = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

const formatDay = (day) => day.charAt(0).toUpperCase() + day.slice(1);

const formatTime = (time24) => {
  if (!time24) return "";
  const [h, m] = time24.split(":");
  const hour = Number(h);
  const ampm = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  const minute = m || "00";
  return `${displayHour}:${minute} ${ampm}`;
};

const formatDateDisplay = (isoDate) => {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  const options = { weekday: "short", month: "short", day: "numeric" };
  return date.toLocaleDateString("en-GB", options);
};

const getSportBadgeIcon = (sportName) => {
  const icons = {
    yoga: "🧘",
    mma: "🥊",
    boxing: "🥊",
    crossfit: "🔥",
    functional: "🏋️",
    strength: "💪",
    cardio: "🏃",
    pilates: "🧘",
    dance: "💃",
    swimming: "🏊",
    cycling: "🚴",
    running: "🏃",
    basketball: "🏀",
    football: "⚽",
    tennis: "🎾",
    badminton: "🏸",
    squash: "🏸",
    turf: "🌾",
    outdoor: "🌿",
    indoor: "🏠",
  };
  const key = sportName?.toLowerCase().replace(/\s+/g, "") || "";
  return icons[key] || "🏋️";
};

const buildWhatsAppLink = (facility) => {
  const raw = (facility.whatsapp_number || "").replace(/\D/g, "");
  if (!raw) return null;
  const phone = raw.length === 10 ? `91${raw}` : raw;
  const text = encodeURIComponent(
    `Hi ${facility.name}, I found your facility on VYRON and would like to know about memberships & timings.`
  );
  return `https://wa.me/${phone}?text=${text}`;
};

const buildGoogleMapsLink = (location) => {
  const address = [location.address, location.city, location.state, location.pincode]
    .filter(Boolean)
    .join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
};

const copyShareLink = (slug) => {
  const url = `${window.location.origin}/explore/${slug}`;
  navigator.clipboard.writeText(url);
};

export default function FacilityDetail({ slug }) {
  const [facility, setFacility] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setCopied(false);

    fetch(`${API_BASE}/api/discover/${slug}/`, {
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) {
          if (r.status === 404) throw new Error("NOT_FOUND");
          throw new Error("FETCH_FAILED");
        }
        return r.json();
      })
      .then((data) => {
        setFacility(data);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          if (err.message === "NOT_FOUND") {
            setError("NOT_FOUND");
          } else {
            setError("FETCH_FAILED");
          }
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                <Dumbbell size={18} />
              </div>
              <div>
                <span className="text-lg font-bold tracking-tight text-white">VYRON</span>
                <span className="ml-2 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400 ring-1 ring-emerald-500/20">
                  Explore
                </span>
              </div>
            </Link>
            <div className="flex items-center gap-3">
              <Link
                to="/login"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
              >
                Partner Login
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                List Your Facility
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <div className="animate-pulse space-y-8">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 h-72" />
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 h-48" />
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 h-48" />
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 h-48" />
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 h-64" />
          </div>
        </main>
      </div>
    );
  }

  if (error === "NOT_FOUND") {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center">
        <div className="text-center px-4">
          <Building2 size={64} className="mx-auto text-slate-600" />
          <h1 className="mt-4 text-2xl font-bold text-white">Facility Not Found</h1>
          <p className="mt-2 text-slate-400">
            The facility you&apos;re looking for doesn&apos;t exist or has been removed.
          </p>
          <Link
            to="/explore"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            <Dumbbell size={16} />
            <span>Browse All Facilities</span>
          </Link>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center">
        <div className="text-center px-4">
          <ShieldCheck size={64} className="mx-auto text-slate-600" />
          <h1 className="mt-4 text-2xl font-bold text-white">Unable to Load Facility</h1>
          <p className="mt-2 text-slate-400">Something went wrong. Please try again later.</p>
          <Link
            to="/explore"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            <Dumbbell size={16} />
            <span>Back to Explore</span>
          </Link>
        </div>
      </div>
    );
  }

  if (!facility) return null;

  const primaryLocation =
    facility.locations?.find((l) => l.is_primary) || facility.locations?.[0];
  const waLink = buildWhatsAppLink(facility);
  const sortedHours = DAY_ORDER.filter((d) => facility.operating_hours?.[d]).map((d) => [
    d,
    facility.operating_hours[d],
  ]);

  // SEO Meta Tags
  useEffect(() => {
    if (facility) {
      document.title = `${facility.name} | VYRON Explore`;
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) {
        metaDesc.setAttribute(
          "content",
          facility.bio || `Explore ${facility.name} on VYRON. ${facility.tagline || ""}`
        );
      }
      // Open Graph
      let ogTitle = document.querySelector('meta[property="og:title"]');
      if (!ogTitle) {
        ogTitle = document.createElement("meta");
        ogTitle.setAttribute("property", "og:title");
        document.head.appendChild(ogTitle);
      }
      ogTitle.setAttribute("content", facility.name);

      let ogDesc = document.querySelector('meta[property="og:description"]');
      if (!ogDesc) {
        ogDesc = document.createElement("meta");
        ogDesc.setAttribute("property", "og:description");
        document.head.appendChild(ogDesc);
      }
      ogDesc.setAttribute("content", facility.bio || facility.tagline || "");

      let ogImage = document.querySelector('meta[property="og:image"]');
      if (!ogImage) {
        ogImage = document.createElement("meta");
        ogImage.setAttribute("property", "og:image");
        document.head.appendChild(ogImage);
      }
      ogImage.setAttribute("content", facility.cover_image_url || "");
    }
  }, [facility]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <Dumbbell size={18} />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-white">VYRON</span>
              <span className="ml-2 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400 ring-1 ring-emerald-500/20">
                Explore
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
            >
              Partner Login
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              List Your Facility
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Cover Banner */}
      <section className="relative">
        <div className="relative h-[360px] sm:h-[420px] lg:h-[480px] bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950">
          {facility.cover_image_url && (
            <img
              src={facility.cover_image_url}
              alt={facility.name}
              className="h-full w-full object-cover opacity-85"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/40 to-transparent" />
          <div className="absolute inset-0 flex items-end">
            <div className="mx-auto w-full max-w-7xl px-4 pb-8 sm:px-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <div className="flex items-center gap-2.5 mb-2">
                    <span className="rounded-full bg-slate-950/85 px-3 py-1 text-xs font-medium uppercase tracking-wider text-slate-300 backdrop-blur">
                      {facility.org_type || "Facility"}
                    </span>
                    {facility.is_verified && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-medium text-emerald-300 backdrop-blur">
                        <BadgeCheck size={12} />
                        Verified
                      </span>
                    )}
                  </div>
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white">
                    {facility.name}
                  </h1>
                  {facility.tagline && (
                    <p className="mt-2 text-lg text-emerald-300">{facility.tagline}</p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-3 sm:flex-row">
                  {facility.starting_price_inr != null && (
                    <div className="rounded-xl bg-slate-950/90 px-5 py-3 text-center backdrop-blur border border-slate-800/50">
                      <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Starting From</div>
                      <div className="text-2xl sm:text-3xl font-bold text-emerald-400">
                        ₹{facility.starting_price_inr.toLocaleString("en-IN")}/mo
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      copyShareLink(facility.slug);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-emerald-500/50 hover:text-white transition backdrop-blur"
                  >
                    <Copy size={16} />
                    <span>{copied ? "Copied!" : "Copy Share Link"}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* Left Column - Bio, Sports, Amenities, Hours */}
          <div className="lg:col-span-2 space-y-8">
            {/* Bio / Description */}
            {facility.bio && (
              <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <h2 className="text-xl font-bold text-white">About</h2>
                <div className="mt-4 prose prose-invert max-w-none text-slate-300">
                  <p className="leading-relaxed">{facility.bio}</p>
                </div>
              </article>
            )}

            {/* Sports Badges */}
            {facility.sports?.length > 0 && (
              <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <h2 className="text-xl font-bold text-white">Sports &amp; Disciplines</h2>
                <div className="mt-4 flex flex-wrap gap-2">
                  {facility.sports.map((sp) => (
                    <span
                      key={sp.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-sm font-medium text-emerald-300"
                    >
                      <Dumbbell size={14} />
                      {sp.name}
                    </span>
                  ))}
                </div>
              </article>
            )}

            {/* Amenities Grid */}
            {facility.amenities?.length > 0 && (
              <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <h2 className="text-xl font-bold text-white">Amenities</h2>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {facility.amenities.map((am) => (
                    <div
                      key={am}
                      className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-sm text-slate-300"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                        <Dumbbell size={16} />
                      </div>
                      {am}
                    </div>
                  ))}
                </div>
              </article>
            )}

            {/* Operating Hours */}
            {facility.operating_hours &&
              Object.keys(facility.operating_hours).length > 0 && (
                <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                  <h2 className="text-xl font-bold text-white">Operating Hours</h2>
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                    {sortedHours.map(([day, hrs]) => (
                      <div
                        key={day}
                        className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-3 text-center"
                      >
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {formatDay(day).slice(0, 3)}
                        </div>
                        <div className="mt-1 text-sm font-medium text-slate-200">
                          {String(hrs) || <span className="text-slate-500">Closed</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                </article>
              )}

            {/* Schedule Section */}
            <FacilityScheduleSection slug={slug} />

            {/* Gallery */}
            {facility.photos?.length > 0 && (
              <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <h2 className="text-xl font-bold text-white">Gallery</h2>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {facility.photos.map((photo, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-800 bg-slate-900"
                    >
                      <img
                        src={photo}
                        alt={`${facility.name} - Photo ${idx + 1}`}
                        className="h-full w-full object-cover hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 hover:opacity-100 transition-opacity" />
                      <a
                        href={photo}
                        target="_blank"
                        rel="noreferrer"
                        className="absolute bottom-2 right-2 opacity-0 hover:opacity-100 transition-opacity rounded-lg bg-white/90 p-1.5"
                        aria-label="View full size"
                      >
                        <ExternalLink size={14} className="text-slate-900" />
                      </a>
                    </div>
                  ))}
                </div>
              </article>
            )}
          </div>

          {/* Right Column - Location Card, Contact Actions */}
          <div className="space-y-6">
            {/* Primary Location Card */}
            {primaryLocation && (
              <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 sticky top-24">
                <div className="flex items-center gap-2 mb-4">
                  <MapPinCheck size={18} className="text-emerald-400" />
                  <h2 className="text-lg font-bold text-white">Primary Location</h2>
                </div>
                <div className="space-y-3">
                  <div className="font-semibold text-white">{primaryLocation.name}</div>
                  <div className="text-sm text-slate-400">
                    {[primaryLocation.address, primaryLocation.city, primaryLocation.state, primaryLocation.pincode]
                      .filter(Boolean)
                      .join(", ")}
                  </div>
                  {primaryLocation.timings && (
                    <div className="flex items-center gap-1.5 text-sm text-emerald-400">
                      <Clock size={14} />
                      <span>{primaryLocation.timings}</span>
                    </div>
                  )}
                  <a
                    href={buildGoogleMapsLink(primaryLocation)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-emerald-500/50 hover:text-white transition"
                  >
                    <MapPin size={16} />
                    <span>Open in Google Maps</span>
                  </a>
                </div>
              </article>
            )}

            {/* Other Locations */}
            {facility.locations?.length > 1 && (
              <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <h2 className="text-lg font-bold text-white mb-4">All Locations</h2>
                <div className="space-y-3">
                  {facility.locations
                    .filter((l) => !l.is_primary)
                    .map((loc) => (
                      <a
                        key={loc.id}
                        href={buildGoogleMapsLink(loc)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-sm hover:border-slate-700 transition"
                      >
                        <div>
                          <div className="font-medium text-white">{loc.name}</div>
                          <div className="text-slate-400 truncate max-w-[200px]">
                            {[loc.address, loc.city, loc.state].filter(Boolean).join(", ")}
                          </div>
                        </div>
                        <ExternalLink size={16} className="text-slate-500 hover:text-emerald-400" />
                      </a>
                    ))}
                </div>
              </article>
            )}

            {/* Contact Actions */}
            <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <h2 className="text-lg font-bold text-white mb-4">Connect</h2>
              <div className="space-y-3">
                {waLink && (
                  <a
                    href={waLink}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition"
                  >
                    <MessageCircle size={18} />
                    <span>Enquire on WhatsApp</span>
                  </a>
                )}
                {facility.instagram_handle && (
                  <a
                    href={`https://instagram.com/${facility.instagram_handle}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-3 text-sm font-medium text-slate-200 hover:border-slate-600 transition"
                  >
                    <Link2 size={18} />
                    <span>@{facility.instagram_handle}</span>
                  </a>
                )}
                {facility.website_url && (
                  <a
                    href={facility.website_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-3 text-sm font-medium text-slate-200 hover:border-slate-600 transition"
                  >
                    <ExternalLink size={18} />
                    <span>Website</span>
                  </a>
                )}
              </div>
            </article>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/60 bg-slate-950/50 py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="text-center text-sm text-slate-500">
            © {new Date().getFullYear()} VYRON. Own Your Performance.
          </p>
        </div>
      </footer>
    </div>
  );
}