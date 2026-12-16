import { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Globe,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { api, errorText } from "../api";
import Field from "./Field";

const DAYS = [
  ["mon", "Monday"],
  ["tue", "Tuesday"],
  ["wed", "Wednesday"],
  ["thu", "Thursday"],
  ["fri", "Friday"],
  ["sat", "Saturday"],
  ["sun", "Sunday"],
];

const AMENITY_SUGGESTIONS = [
  "Parking",
  "Lockers",
  "AC / Climate Control",
  "Showers",
  "Changing Rooms",
  "Water Station",
  "Cafe / Juice Bar",
  "Pro Shop",
  "Physiotherapy",
  "Massage",
  "Sauna / Steam Room",
  "Swimming Pool",
  "Indoor Courts",
  "Outdoor Courts",
  "Turf / Field",
  "Free Weights",
  "Machines",
  "Cardio Equipment",
  "Functional Training Area",
  "Group Class Studio",
  "Personal Training",
  "Nutrition Counseling",
  "Kids Area",
  "WiFi",
  "Towel Service",
  "Lockers with Charging",
];

function Toggle({ on, disabled, onClick, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-150 ${
        on ? "bg-emerald-500" : "bg-slate-700"
      } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-150 ${
          on ? "left-[22px]" : "left-0.5"
        }`}
      />
    </button>
  );
}

function ChipInput({ label, value, onChange, suggestions = [], placeholder }) {
  const [input, setInput] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef(null);
  const wrapperRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleAdd(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    if (!value.map((v) => v.toLowerCase()).includes(text.toLowerCase())) {
      onChange([...value, text]);
    }
    setInput("");
    setShowSuggestions(false);
  }

  function handleKeyDown(e) {
    if (e.key === "Enter") {
      handleAdd(e);
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
      inputRef.current?.blur();
    }
  }

  function handleSuggestionClick(suggestion) {
    if (!value.map((v) => v.toLowerCase()).includes(suggestion.toLowerCase())) {
      onChange([...value, suggestion]);
    }
    setInput("");
    setShowSuggestions(false);
  }

  function handleRemove(item) {
    onChange(value.filter((v) => v !== item));
  }

  const filteredSuggestions = suggestions
    .filter((s) => s.toLowerCase().includes(input.toLowerCase()))
    .filter((s) => !value.map((v) => v.toLowerCase()).includes(s.toLowerCase()))
    .slice(0, 8);

  return (
    <div ref={wrapperRef} className="relative">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-300">{label}</span>
        <div className="rounded-lg border border-slate-700 bg-slate-800 p-2 min-h-[48px]">
          <div className="flex flex-wrap gap-2 mb-1.5">
            {value.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-medium text-emerald-300"
              >
                {item}
                <button
                  type="button"
                  onClick={() => handleRemove(item)}
                  className="p-0.5 hover:bg-emerald-500/20 rounded transition"
                  aria-label={`Remove ${item}`}
                >
                  <X size={12} className="text-emerald-400" />
                </button>
              </span>
            ))}
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder || "Type and press Enter to add"}
              className="flex-1 min-w-[120px] bg-transparent border-none text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
              autoComplete="off"
            />
          </div>
          {showSuggestions && filteredSuggestions.length > 0 && (
            <div className="absolute z-10 mt-1 w-full max-h-48 overflow-auto rounded-lg border border-slate-600 bg-slate-900 shadow-lg">
              {filteredSuggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => handleSuggestionClick(suggestion)}
                  className="w-full px-3 py-2 text-left text-sm text-slate-100 hover:bg-slate-800"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
        </div>
      </label>
    </div>
  );
}

function OperatingHoursEditor({ value, onChange }) {
  return (
    <div className="space-y-3">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-300">Operating Hours</span>
        <p className="text-xs text-slate-500 mb-2">
          Set daily schedule (e.g., "06:00–22:00" or "Closed"). Empty = use organization default.
        </p>
      </label>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {DAYS.map(([key, label]) => (
          <div key={key} className="space-y-1">
            <label className="block text-xs font-medium text-slate-400 uppercase tracking-wider">
              {label}
            </label>
            <input
              type="text"
              value={value[key] || ""}
              onChange={(e) => onChange({ ...value, [key]: e.target.value || undefined })}
              placeholder={key === "sun" ? "Closed" : "06:00–22:00"}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function SportsManager({ orgId, initialSports, allSports, busy, onBusyChange }) {
  const [sports, setSports] = useState(initialSports);
  const [adding, setAdding] = useState(false);
  const [selectedSportId, setSelectedSportId] = useState("");

  const availableSports = allSports.filter(
    (s) => !sports.some((os) => os.sport?.id === s.id)
  );

  async function handleAdd(e) {
    e.preventDefault();
    if (!selectedSportId) return;
    onBusyChange(true);
    try {
      const data = await api(`/organizations/${orgId}/sports/`, {
        method: "POST",
        body: { sport_id: Number(selectedSportId) },
      });
      setSports((prev) => [...prev, data]);
      setSelectedSportId("");
    } catch (err) {
      alert(errorText(err));
    } finally {
      onBusyChange(false);
    }
  }

  async function handleRemove(sportId) {
    onBusyChange(true);
    try {
      await api(`/organizations/${orgId}/sports/${sportId}/`, {
        method: "DELETE",
      });
      setSports((prev) => prev.filter((os) => os.sport?.id !== sportId));
    } catch (err) {
      alert(errorText(err));
    } finally {
      onBusyChange(false);
    }
  }

  async function handlePrimaryChange(sportId, isPrimary) {
    onBusyChange(true);
    try {
      const data = await api(`/organizations/${orgId}/sports/${sportId}/`, {
        method: "PATCH",
        body: { is_primary: isPrimary },
      });
      setSports((prev) =>
        prev.map((os) =>
          os.sport?.id === sportId ? { ...os, is_primary: data.is_primary } : os
        )
      );
    } catch (err) {
      alert(errorText(err));
    } finally {
      onBusyChange(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-slate-100">Sports Offered</h3>
        <button
          type="button"
          onClick={() => setAdding(true)}
          disabled={busy || availableSports.length === 0}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08] disabled:opacity-50"
        >
          <Plus size={14} className="text-emerald-400" />
          Add Sport
        </button>
      </div>

      {sports.length === 0 ? (
        <p className="text-sm text-slate-500">
          No sports added yet. Click "Add Sport" to select from the catalog.
        </p>
      ) : (
        <div className="space-y-2">
          {sports.map((os) => (
            <div
              key={os.sport?.id || os.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-950/60 p-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-lg">{os.sport?.icon || "🏋️"}</span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-100 truncate">
                    {os.sport?.name}
                  </p>
                  <p className="text-[11px] text-slate-500 capitalize">
                    {os.sport?.category?.replace("_", " ") || "Other"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {sports.length > 1 && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={os.is_primary}
                      onChange={(e) =>
                        handlePrimaryChange(os.sport?.id, e.target.checked)
                      }
                      disabled={busy}
                      className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-emerald-500 focus:ring-emerald-500"
                    />
                    <span className="text-[11px] text-slate-400">Primary</span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => handleRemove(os.sport?.id)}
                  disabled={busy || os.is_primary}
                  className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded transition disabled:opacity-30 disabled:cursor-not-allowed"
                  title={os.is_primary ? "Cannot remove primary sport" : "Remove sport"}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {adding && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <form onSubmit={handleAdd} className="space-y-3">
            <h4 className="text-sm font-semibold text-emerald-300">Add Sport to Organization</h4>
            <div className="flex gap-2">
              <select
                value={selectedSportId}
                onChange={(e) => setSelectedSportId(e.target.value)}
                className="flex-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
                required
              >
                <option value="">Select a sport...</option>
                {availableSports.map((sport) => (
                  <option key={sport.id} value={sport.id}>
                    {sport.name} ({sport.category?.replace("_", " ")})
                  </option>
                ))}
              </select>
              <div className="flex gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={busy || !selectedSportId}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdding(false);
                    setSelectedSportId("");
                  }}
                  disabled={busy}
                  className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function PublicProfileSettings() {
  const [org, setOrg] = useState(null);
  const [profile, setProfile] = useState(null);
  const [sports, setSports] = useState([]);
  const [allSports, setAllSports] = useState([]);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [coverBusy, setCoverBusy] = useState(false);
  const coverRef = useRef(null);

  const initialProfile = {
    tagline: "",
    bio: "",
    cover_image_url: "",
    whatsapp_number: "",
    instagram_handle: "",
    website_url: "",
    starting_price_inr: "",
    is_public: false,
    amenities: [],
    operating_hours: {},
  };

  const form = profile || initialProfile;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [orgData, profileData, sportsData] = await Promise.all([
          api("/organizations/current/"),
          api("/organizations/current/profile/"),
          api("/sports/"),
        ]);
        if (cancelled) return;
        setOrg(orgData);
        setProfile({
          ...initialProfile,
          ...profileData,
          amenities: profileData.amenities || [],
          operating_hours: profileData.operating_hours || {},
          starting_price_inr: profileData.starting_price_inr ?? "",
        });
        setSports(profileData.org_sports || orgData.sports || []);
        setAllSports(sportsData.results || sportsData || []);
        setSaved(JSON.stringify(form));
      } catch (err) {
        if (!cancelled) setError(errorText(err));
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const dirty = profile !== null && JSON.stringify(form) !== saved;

  const set = (name) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setProfile((f) => ({ ...f, [name]: value }));
  };

  const setAmenities = (amenities) => setProfile((f) => ({ ...f, amenities }));
  const setOperatingHours = (hours) => setProfile((f) => ({ ...f, operating_hours: hours }));

  async function save(event) {
    event.preventDefault();
    if (!dirty || saving) return;
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const data = await api("/organizations/current/profile/", {
        method: "PATCH",
        body: {
          tagline: form.tagline.trim(),
          bio: form.bio.trim(),
          cover_image_url: form.cover_image_url.trim(),
          whatsapp_number: form.whatsapp_number.trim(),
          instagram_handle: form.instagram_handle.trim().replace(/^@/, ""),
          website_url: form.website_url.trim(),
          starting_price_inr: form.starting_price_inr ? Number(form.starting_price_inr) : null,
          is_public: form.is_public,
          amenities: form.amenities,
          operating_hours: form.operating_hours,
        },
      });
      setProfile(data);
      setSaved(JSON.stringify(data));
      setNotice("Public profile saved.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function uploadCover(e) {
    const chosen = e.target.files[0];
    e.target.value = "";
    if (!chosen) return;
    setCoverBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("cover_image", chosen);
      const data = await api("/organizations/current/profile/cover/", {
        method: "POST",
        body,
      });
      setProfile((f) => ({ ...f, cover_image_url: data.cover_image_url }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setCoverBusy(false);
    }
  }

  async function removeCover() {
    setCoverBusy(true);
    setError("");
    try {
      await api("/organizations/current/profile/cover/", { method: "DELETE" });
      setProfile((f) => ({ ...f, cover_image_url: "" }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setCoverBusy(false);
    }
  }

  if (org === null) {
    return (
      <div className="space-y-5">
        <div className="skeleton h-72 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
            Public Directory Profile
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Manage how <b>{org.name}</b> appears in the VYRON consumer discovery directory.
            <span className="text-emerald-400 ml-1">Public = visible to everyone.</span>
          </p>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-200"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} className="p-1 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 size={14} className="text-emerald-400" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice("")} className="p-1 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      <form onSubmit={save} className="space-y-5">
        <div className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5 sm:p-6 space-y-6">
          {/* PUBLIC VISIBILITY TOGGLE */}
          <div className="border-b border-white/[0.06] pb-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <h2 className="text-base font-bold text-slate-100">Public Directory Listing</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Toggle to publish this organization in the VYRON consumer discovery directory.
                  Public profiles appear in search results, category pages, and the facility detail page.
                </p>
              </div>
              <Toggle
                on={form.is_public}
                onClick={() => set("is_public")( { target: { checked: !form.is_public } } )}
                label="Public directory visibility"
                disabled={saving}
              />
            </div>
            {form.is_public && (
              <div className="mt-3 flex items-center gap-2 text-xs text-emerald-400">
                <Globe size={13} className="shrink-0" />
                <span>This organization is publicly discoverable on VYRON.</span>
              </div>
            )}
          </div>

          {/* COVER IMAGE */}
          <div className="border-b border-white/[0.06] pb-6">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-300">Cover Image</span>
              <p className="text-xs text-slate-400 mb-3">
                Hero image for your public profile (16:9 recommended, max 2MB).
              </p>
              <div className="relative">
                <div className="aspect-video w-full max-w-2xl rounded-xl border border-white/10 bg-slate-950 overflow-hidden">
                  {form.cover_image_url ? (
                    <img
                      src={form.cover_image_url}
                      alt="Cover image"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-500">
                      <ImagePlus size={32} className="text-slate-600" />
                    </div>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => coverRef.current?.click()}
                    disabled={coverBusy}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08] disabled:opacity-50"
                  >
                    <ImagePlus size={14} className="text-emerald-400" />
                    {coverBusy ? "Uploading..." : form.cover_image_url ? "Change Cover" : "Upload Cover"}
                  </button>
                  {form.cover_image_url && (
                    <button
                      type="button"
                      onClick={removeCover}
                      disabled={coverBusy}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-rose-400"
                    >
                      <Trash2 size={13} /> Remove
                    </button>
                  )}
                  <span className="text-[11px] text-slate-500">
                    PNG, JPG or WebP up to 2 MB · Saves immediately
                  </span>
                  <input
                    ref={coverRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={uploadCover}
                    className="hidden"
                  />
                </div>
              </div>
            </label>
          </div>

          {/* BASIC INFO */}
          <div className="border-b border-white/[0.06] pb-6">
            <h3 className="text-sm font-bold text-slate-100 mb-4">Basic Information</h3>
            <div className="space-y-4">
              <Field
                label="Tagline (max 160 chars)"
                value={form.tagline}
                onChange={set("tagline")}
                maxLength={160}
                placeholder="Short, catchy description for search results"
              />
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-300">Bio / Description</span>
                <textarea
                  value={form.bio}
                  onChange={set("bio")}
                  rows={4}
                  className="w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                  placeholder="Describe your facility, vibe, specialties, and what makes you unique..."
                />
              </label>
            </div>
          </div>

          {/* CONTACT & LINKS */}
          <div className="border-b border-white/[0.06] pb-6">
            <h3 className="text-sm font-bold text-slate-100 mb-4">Contact &amp; Links</h3>
            <div className="space-y-4">
              <Field
                label="WhatsApp Number"
                value={form.whatsapp_number}
                onChange={set("whatsapp_number")}
                placeholder="+91 98765 43210"
                type="tel"
              />
              <Field
                label="Instagram Handle"
                value={form.instagram_handle}
                onChange={set("instagram_handle")}
                placeholder="your_gym_handle"
              />
              <Field
                label="Website URL"
                value={form.website_url}
                onChange={set("website_url")}
                placeholder="https://yourgym.com"
                type="url"
              />
            </div>
          </div>

          {/* PRICING */}
          <div className="border-b border-white/[0.06] pb-6">
            <h3 className="text-sm font-bold text-slate-100 mb-4">Starting Price</h3>
            <div className="space-y-2">
              <Field
                label="Starting Price (INR/month or session)"
                value={form.starting_price_inr}
                onChange={set("starting_price_inr")}
                placeholder="e.g., 1999"
                type="number"
                min="0"
              />
              <p className="text-xs text-slate-500">
                Optional starting price shown in directory cards. Helps consumers filter by budget.
              </p>
            </div>
          </div>

          {/* AMENITIES */}
          <div className="border-b border-white/[0.06] pb-6">
            <ChipInput
              label="Amenities"
              value={form.amenities}
              onChange={setAmenities}
              suggestions={AMENITY_SUGGESTIONS}
              placeholder="Add amenity (e.g., Parking, Lockers, AC)..."
            />
          </div>

          {/* OPERATING HOURS */}
          <div className="border-b border-white/[0.06] pb-6">
            <OperatingHoursEditor value={form.operating_hours} onChange={setOperatingHours} />
          </div>

          {/* SPORTS */}
          <div>
            <SportsManager
              orgId={org.id}
              initialSports={sports}
              allSports={allSports}
              busy={busy}
              onBusyChange={setBusy}
            />
          </div>
        </div>

        {/* SAVE BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
          <div className="text-sm text-slate-400">
            {dirty ? "You have unsaved changes." : "All changes saved."}
          </div>
          <button
            type="submit"
            disabled={!dirty || saving || busy}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Check size={16} />
                Save Changes
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}