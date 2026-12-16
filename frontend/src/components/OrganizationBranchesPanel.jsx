import { useEffect, useState } from "react";
import {
  Edit,
  MapPin,
  Save,
  UserCheck,
  X,
} from "lucide-react";
import { api, errorText } from "../api";

function OrganizationBranchesPanel() {
  const [org, setOrg] = useState(null);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editingOrg, setEditingOrg] = useState(null);
  const [showAddLocation, setShowAddLocation] = useState(false);
  const [editingLocation, setEditingLocation] = useState(null);

  const ORG_TYPE_LABELS = {
    gym: "Gym",
    club: "Sports Club",
    academy: "Sports Academy",
    facility: "Sports Facility / Turf",
    studio: "Fitness / Yoga Studio",
    coach: "Independent Coach",
  };

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    try {
      const [orgData, locsData] = await Promise.all([
        api("/organizations/current/"),
        api("/organizations/locations/"),
      ]);
      setOrg(orgData);
      setLocations(Array.isArray(locsData) ? locsData : []);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }

  async function saveOrganization() {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const data = await api("/organizations/current/", {
        method: "PATCH",
        body: editingOrg,
      });
      setOrg(data);
      setEditingOrg(null);
      setSuccess("Organization details saved.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function createLocation(data) {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const loc = await api("/organizations/locations/", {
        method: "POST",
        body: data,
      });
      setLocations((prev) => [...prev, loc]);
      setShowAddLocation(false);
      setSuccess("Location added.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function updateLocation(id, data) {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const loc = await api(`/organizations/locations/${id}/`, {
        method: "PATCH",
        body: data,
      });
      setLocations((prev) => prev.map((l) => (l.id === id ? loc : l)));
      setEditingLocation(null);
      setSuccess("Location updated.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function deleteLocation(id) {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await api(`/organizations/locations/${id}/`, { method: "DELETE" });
      setLocations((prev) => prev.filter((l) => l.id !== id));
      setSuccess("Location deactivated.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="skeleton h-72 rounded-2xl" />;
  }

  return (
    <div className="space-y-5">
      {/* Error Banner */}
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

      {/* Success Banner */}
      {success && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200"
        >
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess("")} className="p-1 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Organization Profile Card */}
      <div className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5">
        <div className="border-b border-white/[0.06] pb-3 mb-4">
          <h3 className="text-base font-bold text-slate-100">Organization Profile</h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Your organization details and public identity.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {/* Organization Type Badge */}
          <div>
            <p className="text-xs font-semibold text-slate-300">Organization Type</p>
            <span className="mt-1 inline-block rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
              {ORG_TYPE_LABELS[org?.org_type] || org?.org_type || "Gym"}
            </span>
          </div>

          {/* Public Slug */}
          <div>
            <p className="text-xs font-semibold text-slate-300">Public Slug</p>
            <p className="mt-0.5 text-xs text-slate-200 font-mono bg-slate-950/60 rounded px-2 py-0.5">
              {org?.slug || "—"}
            </p>
          </div>

          {/* Verified Status */}
          <div>
            <p className="text-xs font-semibold text-slate-300">Verified Status</p>
            {org?.is_verified ? (
              <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                <Check size={12} />
                Verified
              </span>
            ) : (
              <span className="mt-0.5 inline-block rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                Pending Verification
              </span>
            )}
          </div>
        </div>

        {/* Editable Fields */}
        <div className="mt-5 space-y-3">
          <div>
            <p className="text-xs font-semibold text-slate-300">Organization Name</p>
            {editingOrg ? (
              <input
                type="text"
                value={editingOrg.name || ""}
                onChange={(e) => setEditingOrg((f) => ({ ...f, name: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
              />
            ) : (
              <p className="mt-1 text-sm text-slate-200">{org?.name}</p>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-300">Description</p>
            {editingOrg ? (
              <textarea
                rows={2}
                value={editingOrg.description || ""}
                onChange={(e) => setEditingOrg((f) => ({ ...f, description: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
              />
            ) : (
              <p className="mt-1 text-sm text-slate-200">{org?.description || "—"}</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-slate-300">Contact Email</p>
              {editingOrg ? (
                <input
                  type="email"
                  value={editingOrg.contact_email || ""}
                  onChange={(e) => setEditingOrg((f) => ({ ...f, contact_email: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
                />
              ) : (
                <p className="mt-1 text-sm text-slate-200">{org?.contact_email || "—"}</p>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-300">Contact Phone</p>
              {editingOrg ? (
                <input
                  type="tel"
                  value={editingOrg.contact_phone || ""}
                  onChange={(e) => setEditingOrg((f) => ({ ...f, contact_phone: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
                />
              ) : (
                <p className="mt-1 text-sm text-slate-200">{org?.contact_phone || "—"}</p>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2 pt-2">
            {editingOrg ? (
              <>
                <button
                  type="button"
                  onClick={() => setEditingOrg(org)}
                  disabled={saving}
                  className="rounded-xl border border-white/10 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveOrganization}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  <Save size={12} />
                  {saving ? "Saving..." : "Save Organization"}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setEditingOrg({ ...org })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5"
              >
                <Edit size={12} />
                Edit Organization
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Locations / Branches List */}
      <div className="rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-100">Locations / Branches</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Manage physical locations of your {ORG_TYPE_LABELS[org?.org_type] || "Gym"}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddLocation(true)}
            className="rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            + Add Branch
          </button>
        </div>

        <div className="space-y-3">
          {locations.length === 0 ? (
            <p className="text-xs text-slate-400">No locations configured.</p>
          ) : (
            locations.map((loc) => (
              <div
                key={loc.id}
                className="rounded-xl border border-white/[0.08] bg-slate-950/60 p-4"
              >
                <div className="flex items-start justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-slate-100">{loc.name}</p>
                      {loc.is_primary && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                          <MapPin size={10} />
                          Primary Branch
                        </span>
                      )}
                      {!loc.is_active && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                          Inactive
                        </span>
                      )}
                    </div>
                    {(loc.address || loc.city || loc.state) && (
                      <p className="text-xs text-slate-400">
                        {[loc.address, loc.city, loc.state].filter(Boolean).join(", ")}
                      </p>
                    )}
                    {loc.timings && (
                      <p className="text-xs text-slate-400">Hours: {loc.timings}</p>
                    )}
                  </div>
                  {loc.is_active && (
                    <button
                      type="button"
                      onClick={() => setEditingLocation(loc)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"
                      title="Edit location"
                    >
                      <Edit size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add Location Modal */}
      {showAddLocation && (
        <AddLocationForm
          onClose={() => setShowAddLocation(false)}
          onSubmit={createLocation}
          saving={saving}
        />
      )}

      {/* Edit Location Modal */}
      {editingLocation && (
        <AddLocationForm
          loc={editingLocation}
          onClose={() => setEditingLocation(null)}
          onSubmit={(data) => updateLocation(editingLocation.id, data)}
          saving={saving}
        />
      )}
    </div>
  );
}

function AddLocationForm({ loc = null, onClose, onSubmit, saving }) {
  const [form, setForm] = useState(loc
    ? { name: loc.name || "", address: loc.address || "", city: loc.city || "", state: loc.state || "", pincode: loc.pincode || "", country: loc.country || "IN", timings: loc.timings || "", is_primary: loc.is_primary || false }
    : { name: "", address: "", city: "", state: "", pincode: "", country: "IN", timings: "", is_primary: false }
  );

  async function handleSubmit(e) {
    e.preventDefault();
    const { is_primary, ...data } = form;
    await onSubmit(data);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-slate-900/95 p-5">
        <h3 className="text-lg font-bold text-slate-100">{loc ? "Edit Branch" : "Add New Branch"}</h3>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <p className="text-xs font-semibold text-slate-300">Branch Name</p>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
              placeholder="e.g. Main Branch, Downtown"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-300">Address</p>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
              placeholder="Street address"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-slate-300">City</p>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-300">State</p>
              <input
                type="text"
                value={form.state}
                onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-slate-300">Pincode</p>
              <input
                type="text"
                value={form.pincode}
                onChange={(e) => setForm((f) => ({ ...f, pincode: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
                placeholder="6 digit code"
              />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-300">Country</p>
              <input
                type="text"
                value={form.country}
                onChange={(e) => setForm((f) => ({ ...f, country: e.target.value.toUpperCase() }))}
                className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
                placeholder="IN"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-300">Opening Hours</p>
            <input
              type="text"
              value={form.timings}
              onChange={(e) => setForm((f) => ({ ...f, timings: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
              placeholder="e.g. Mon–Sat 5 AM – 10 PM"
            />
          </div>

          {!loc && (
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="is_primary"
                checked={form.is_primary}
                onChange={(e) => setForm((f) => ({ ...f, is_primary: e.target.checked }))}
                className="h-4 w-4 rounded border border-white/10 bg-slate-950/80"
              />
              <label htmlFor="is_primary" className="text-xs text-slate-300">
                Set as Primary Branch
              </label>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-white/10 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {saving ? "Saving..." : loc ? "Update Branch" : "Add Branch"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default OrganizationBranchesPanel;