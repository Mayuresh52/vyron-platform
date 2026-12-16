import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BadgeCheck,
  Building2,
  Clock,
  Dumbbell,
  ExternalLink,
  Link2,
  MapPin,
  MessageCircle,
  Search,
  Sparkles,
  X,
} from "lucide-react";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL ||
  (window.location.hostname.includes("workers.dev")
    ? "https://vyron-gym-saas.onrender.com"
    : "http://127.0.0.1:8000");

export default function Explore() {
  const [sports, setSports] = useState([]);
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [selectedSport, setSelectedSport] = useState("");
  const [selectedFacility, setSelectedFacility] = useState(null);

  useEffect(() => {
    fetch(`${API_BASE}/api/sports/`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setSports(Array.isArray(data) ? data : []))
      .catch(() => setSports([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (city.trim()) params.set("city", city.trim());
    if (selectedSport) params.set("sport", selectedSport);

    const qs = params.toString();
    fetch(`${API_BASE}/api/discover/${qs ? `?${qs}` : ""}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        setFacilities(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setFacilities([]);
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [query, city, selectedSport]);

  const buildWhatsAppLink = (facility) => {
    const raw = (facility.whatsapp_number || "").replace(/\D/g, "");
    if (!raw) return null;
    const phone = raw.length === 10 ? `91${raw}` : raw;
    const text = encodeURIComponent(
      `Hi ${facility.name}, I found your facility on VYRON and would like to know about memberships & timings.`
    );
    return `https://wa.me/${phone}?text=${text}`;
  };

  const activeFiltersCount = useMemo(
    () => [query.trim(), city.trim(), selectedSport].filter(Boolean).length,
    [query, city, selectedSport]
  );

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

      {/* Hero + Search Bar */}
      <section className="border-b border-slate-800/60 bg-gradient-to-b from-emerald-950/20 via-slate-950 to-slate-950 py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <Sparkles size={13} />
              <span>Discover Gyms, MMA Academies, Turfs & Studios</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Find the right training ground near you.
            </h1>
            <p className="mt-2.5 text-sm text-slate-400 sm:text-base">
              Browse verified fitness clubs, combat gyms, yoga studios, and sports facilities—connect directly on WhatsApp with zero middlemen.
            </p>
          </div>

          {/* Search Inputs */}
          <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by gym name, discipline, or area..."
                className="w-full rounded-xl border border-slate-800 bg-slate-900/90 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div className="relative sm:col-span-4">
              <MapPin
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City (e.g. Solapur, Pune)"
                className="w-full rounded-xl border border-slate-800 bg-slate-900/90 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              {activeFiltersCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setCity("");
                    setSelectedSport("");
                  }}
                  className="flex h-full w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm font-medium text-slate-300 hover:border-slate-600 hover:text-white"
                >
                  <X size={15} />
                  <span>Reset ({activeFiltersCount})</span>
                </button>
              ) : (
                <div className="flex h-full items-center justify-center rounded-xl border border-slate-800/80 bg-slate-900/40 px-3 py-2.5 text-xs text-slate-400">
                  {facilities.length} {facilities.length === 1 ? "facility" : "facilities"}
                </div>
              )}
            </div>
          </div>

          {/* Sport Filter Pills */}
          {sports.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedSport("")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  selectedSport === ""
                    ? "bg-emerald-500 text-slate-950"
                    : "border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700"
                }`}
              >
                All Sports
              </button>
              {sports.map((sport) => (
                <button
                  key={sport.id}
                  type="button"
                  onClick={() =>
                    setSelectedSport(selectedSport === sport.slug ? "" : sport.slug)
                  }
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    selectedSport === sport.slug
                      ? "bg-emerald-500 text-slate-950"
                      : "border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700"
                  }`}
                >
                  {sport.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Results Grid */}
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-72 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
              />
            ))}
          </div>
        ) : facilities.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-12 text-center">
            <Building2 size={32} className="mx-auto text-slate-500" />
            <h2 className="mt-3 text-lg font-semibold text-white">No facilities matched</h2>
            <p className="mt-1 text-sm text-slate-400">
              Try clearing your city or sport filter, or list your own gym on VYRON.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {facilities.map((facility) => {
              const primaryLoc =
                facility.locations?.find((l) => l.is_primary) || facility.locations?.[0];
              const waLink = buildWhatsAppLink(facility);

              return (
                <article
                  key={facility.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 transition hover:border-emerald-500/40"
                >
                  <div>
                    {/* Cover / Banner */}
                    <div className="relative h-36 bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950">
                      {facility.cover_image_url && (
                        <img
                          src={facility.cover_image_url}
                          alt={facility.name}
                          className="h-full w-full object-cover opacity-80"
                        />
                      )}
                      <div className="absolute left-3 top-3 flex items-center gap-1.5">
                        <span className="rounded-full bg-slate-950/85 px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-300 backdrop-blur">
                          {facility.org_type}
                        </span>
                        {facility.is_verified && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 backdrop-blur">
                            <BadgeCheck size={12} />
                            Verified
                          </span>
                        )}
                      </div>
                      {facility.starting_price_inr != null && (
                        <div className="absolute bottom-3 right-3 rounded-lg bg-slate-950/90 px-2.5 py-1 text-xs font-semibold text-emerald-400">
                          From ₹{facility.starting_price_inr.toLocaleString("en-IN")}/mo
                        </div>
                      )}
                    </div>

                    {/* Body */}
                    <div className="p-5">
                      <h3 className="text-lg font-bold text-white">{facility.name}</h3>
                      {facility.tagline && (
                        <p className="mt-0.5 text-xs font-medium text-emerald-400">
                          {facility.tagline}
                        </p>
                      )}

                      {primaryLoc && (
                        <p className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-400">
                          <MapPin size={13} className="shrink-0 text-slate-500" />
                          <span className="truncate">
                            {[primaryLoc.address, primaryLoc.city].filter(Boolean).join(", ")}
                          </span>
                        </p>
                      )}

                      {/* Sports Tags */}
                      {facility.sports?.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {facility.sports.slice(0, 4).map((sp) => (
                            <span
                              key={sp.id}
                              className="rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300"
                            >
                              {sp.name}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Amenities */}
                      {facility.amenities?.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {facility.amenities.slice(0, 4).map((am) => (
                            <span
                              key={am}
                              className="rounded-md bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-300"
                            >
                              {am}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="flex items-center gap-2 border-t border-slate-800/80 px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => setSelectedFacility(facility)}
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-600 hover:text-white"
                    >
                      View Details
                    </button>
                    {waLink && (
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                      >
                        <MessageCircle size={14} />
                        <span>WhatsApp</span>
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Facility Detail Modal */}
      {selectedFacility && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setSelectedFacility(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-white">{selectedFacility.name}</h2>
                  {selectedFacility.is_verified && (
                    <BadgeCheck size={18} className="text-emerald-400" />
                  )}
                </div>
                {selectedFacility.tagline && (
                  <p className="mt-1 text-sm text-emerald-400">{selectedFacility.tagline}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedFacility(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            {selectedFacility.bio && (
              <p className="mt-4 text-sm leading-relaxed text-slate-300">
                {selectedFacility.bio}
              </p>
            )}

            {/* Locations */}
            {selectedFacility.locations?.length > 0 && (
              <div className="mt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Locations
                </h3>
                <div className="mt-2 space-y-2">
                  {selectedFacility.locations.map((loc) => (
                    <div
                      key={loc.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs"
                    >
                      <div className="font-semibold text-white">{loc.name}</div>
                      <div className="mt-0.5 text-slate-400">
                        {[loc.address, loc.city, loc.state, loc.pincode]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                      {loc.timings && (
                        <div className="mt-1 flex items-center gap-1 text-emerald-400">
                          <Clock size={12} />
                          <span>{loc.timings}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Operating Hours */}
            {selectedFacility.operating_hours &&
              Object.keys(selectedFacility.operating_hours).length > 0 && (
                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Operating Hours
                  </h3>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {Object.entries(selectedFacility.operating_hours).map(([day, hrs]) => (
                      <div
                        key={day}
                        className="rounded-lg border border-slate-800 bg-slate-950/50 px-2.5 py-1.5 text-xs"
                      >
                        <span className="font-semibold uppercase text-slate-400">{day}: </span>
                        <span className="text-slate-200">{String(hrs)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Actions */}
            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-800 pt-4">
              {buildWhatsAppLink(selectedFacility) && (
                <a
                  href={buildWhatsAppLink(selectedFacility)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <MessageCircle size={16} />
                  <span>Enquire on WhatsApp</span>
                </a>
              )}
              {selectedFacility.instagram_handle && (
                <a
                  href={`https://instagram.com/${selectedFacility.instagram_handle}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:border-slate-600"
                >
                  <Link2 size={15} />
                  <span>@{selectedFacility.instagram_handle}</span>
                </a>
              )}
              {selectedFacility.website_url && (
                <a
                  href={selectedFacility.website_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:border-slate-600"
                >
                  <ExternalLink size={15} />
                  <span>Website</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}