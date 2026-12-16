import { useEffect, useState, useRef } from "react";
import {
  Loader2,
  X,
  CheckCircle2,
  Calendar,
  Clock,
  GraduationCap,
  Dumbbell,
  Trash2,
  Eye,
  EyeOff,
  Plus,
} from "lucide-react";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";

const SLOT_TYPES = [
  { value: "group_class", label: "Group Class" },
  { value: "training_batch", label: "Training Batch" },
  { value: "turf_slot", label: "Turf Slot" },
  { value: "pt_session", label: "Personal Training" },
];

const AM_PM_OPTIONS = ["AM", "PM"];
const CAPACITY_MIN = 1;
const CAPACITY_MAX = 200;

export default function ScheduleSettings({ form, setForm }) {
  const { session } = useAuth();
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null); // slot ID being edited
  const [deleting, setDeleting] = useState(null); // slot ID being deleted
  const modalRef = useRef(null);

  // Load slots when form loads
  useEffect(() => {
    let cancelled = false;
    const loadSlots = async () => {
      if (cancelled) return;
      try {
        const data = await api("/api/scheduling/slots/");
        if (!cancelled) setSlots(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!cancelled) setError(errorText(err));
      }
    };
    loadSlots();
    return () => { cancelled = true; };
  }, [form]);

  // Format price for display
  const formatPrice = (price) => {
    if (price === 0 || price == null) return "Included";
    return `₹${Number(price).toLocaleString("en-IN")}`;
  };

  // Extract slot type label
  const getSlotTypeLabel = (type) => {
    const match = SLOT_TYPES.find((st) => st.value === type);
    return match ? match.label : type;
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError("");
    setCreating(true);

    const formData = new FormData();
    formData.append("title", e.target.title.value);
    formData.append("slot_type", e.target.slot_type.value);
    formData.append("coach_name", e.target.coach_name.value);
    formData.append("start_date", e.target.start_date.value);
    formData.append("start_time", e.target.start_time.value);
    formData.append("end_time", e.target.end_time.value);
    formData.append("capacity", e.target.capacity.value);
    formData.append("price", e.target.price.value || 0);

    try {
      const data = await api("/api/scheduling/slots/", {
        method: "POST",
        body: formData,
      });
      setSlots((prev) => [...prev, data]);
      setCreating(false);
      e.target.reset();
      // Reset editing state
      setEditing(null);
    } catch (err) {
      setError(errorText(err));
      setCreating(false);
    }
  };

  const handleEdit = async (e, slotId) => {
    e.preventDefault();
    setError("");
    setCreating(true);

    const formData = new FormData();
    formData.append("title", e.target.title.value);
    formData.append("slot_type", e.target.slot_type.value);
    formData.append("coach_name", e.target.coach_name.value);
    formData.append("start_date", e.target.start_date.value);
    formData.append("start_time", e.target.start_time.value);
    formData.append("end_time", e.target.end_time.value);
    formData.append("capacity", e.target.capacity.value);
    formData.append("price", e.target.price.value || 0);

    try {
      await api(`/api/scheduling/slots/${slotId}/`, {
        method: "PATCH",
        body: formData,
      });
      setSlots((prev) =>
        prev.map((slot) => (slot.id === slotId ? { ...slot, ...data } : slot))
      );
      setCreating(false);
      setEditing(null);
      e.target.reset();
    } catch (err) {
      setError(errorText(err));
      setCreating(false);
    }
  };

  const handleDelete = async (slotId) => {
    setDeleting(slotId);
    try {
      await api(`/api/scheduling/slots/${slotId}/`, { method: "DELETE" });
      setSlots((prev) => prev.filter((slot) => slot.id !== slotId));
      setError(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setDeleting(null);
    }
  };

  if (slots.length === 0 && !loading) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center">
        <div className="mx-auto text-slate-500 mb-4">
          <Loader2 size={32} />
        </div>
        <h3 className="text-lg font-semibold text-white">No Slots Published</h3>
        <p className="mt-2 text-slate-500">
          No scheduling slots have been published yet. Use the form below to create your first slot.
        </p>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
      <h2 className="text-xl font-bold text-white mb-6">Classes &amp; Slots Management</h2>

      {/* Error State */}
      {error && (
        <div className="mb-4 rounded-lg bg-rose-500/15 border border-rose-500/30 p-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Success State */}
      {success && (
        <div className="mb-4 rounded-lg bg-emerald-500/15 border border-emerald-500/30 p-3 text-sm text-emerald-300">
          {success}
        </div>
      )}

      {/* Quick Create Form */}
      <div className="mb-6 rounded-xl border border-slate-800 bg-slate-900/50 p-5">
        <h3 className="text-base font-semibold text-white mb-4">Create New Slot</h3>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label html="title" className="block text-xs font-medium text-slate-400 mb-1.5">
              Slot Title
            </label>
            <input
              id="title"
              type="text"
              required
              value={e => e.target?.value || ""}
              onChange={(e) => setForm(f => ({ ...f, title: e.target.value }))}
              placeholder="e.g., Morning Yoga Class"
              className="w-full rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none transition"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label html="slot_type" className="block text-xs font-medium text-slate-400 mb-1.5">
                Slot Type
              </label>
              <select
                onChange={(e) => setForm(f => ({ ...f, slot_type: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
              >
                <option value="">Select slot type...</option>
                {SLOT_TYPES.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label html="coach_name" className="block text-xs font-medium text-slate-400 mb-1.5">
                Coach / Instructor Name
              </label>
              <input
                type="text"
                value={e => e.target?.value || ""}
                onChange={(e) => setForm(f => ({ ...f, coach_name: e.target.value }))}
                placeholder="e.g., John Doe"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none transition"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label html="start_date" className="block text-xs font-medium text-slate-400 mb-1.5">
                Start Date
              </label>
              <input
                type="date"
                value={e => e.target?.value || ""}
                onChange={(e) => setForm(f => ({ ...f, start_date: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none transition"
              />
            </div>

            <div>
              <label html="start_time" className="block text-xs font-medium text-slate-400 mb-1.5">
                Start Time
              </label>
              <input
                type="time"
                value={e => e.target?.value || "09:00"}
                onChange={(e) => setForm(f => ({ ...f, start_time: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none transition"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label html="end_time" className="block text-xs font-medium text-slate-400 mb-1.5">
                End Time
              </label>
              <input
                type="time"
                value={e => e.target?.value || "10:00"}
                onChange={(e) => setForm(f => ({ ...f, end_time: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none transition"
              />
            </div>

            <div>
              <label html="capacity" className="block text-xs font-medium text-slate-400 mb-1.5">
                Capacity (spots)
              </label>
              <input
                type="number"
                min={CAPACITY_MIN}
                max={CAPACITY_MAX}
                value={e => e.target?.value || "10"}
                onChange={(e) => setForm(f => ({ ...f, capacity: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none transition"
              />
            </div>
          </div>

          <div>
            <label html="price" className="block text-xs font-medium text-slate-400 mb-1.5">
              Price (₹0 = Included)
            </label>
            <input
              type="number"
              min="0"
              value={e => e.target?.value || "0"}
              onChange={(e) => setForm(f => ({ ...f, price: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none transition"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Set to 0 if this slot is included with memberships.
            </p>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
          >
            {creating ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Creating Slot...</span>
              </>
            ) : (
              <>
                <Plus size={16} />
                <span>Create Slot</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Existing Slots List */}
      <div>
        {slots.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-slate-400">
              <thead className="border-b border-slate-800/60 bg-slate-900/50 sticky top-0">
                <tr>
                  <th className="text-left py-3 font-medium text-slate-200">Title</th>
                  <th className="text-left py-3 font-medium text-slate-200">Type</th>
                  <th className="text-left py-3 font-medium text-slate-200">Coach</th>
                  <th className="text-left py-3 font-medium text-slate-200">Date &amp; Time</th>
                  <th className="text-left py-3 font-medium text-slate-200">Capacity</th>
                  <th className="text-left py-3 font-medium text-slate-200">Price</th>
                  <th className="text-left py-3 font-medium text-slate-200">Actions</th>
                </tr>
              </thead>
              <tbody>
                {slots.map((slot) => {
                  const isEditing = editing === slot.id;
                  const slotTypeLabel = getSlotTypeLabel(slot.slot_type);
                  const priceDisplay = formatPrice(slot.price);
                  const startDisplay = slot.start_date
                    ? `${slot.start_date} at ${formatTime(slot.start_time)} – ${formatTime(slot.end_time)}`
                    : "TBD";

                  return (
                    <tr key={slot.id} className="border-b border-slate-800/50 hover:bg-slate-900/80 transition">
                      <td className="py-3 font-medium text-white">
                        {slot.title || "Untitled"}
                      </td>
                      <td className="py-3 font-medium text-slate-300">
                        {slotTypeLabel}
                      </td>
                      <td className="py-3 font-medium text-white">
                        {slot.coach_name || "—TBA"}
                      </td>
                      <td className="py-3 font-medium text-slate-300">
                        {startDisplay}
                      </td>
                      <td className="py-3 font-medium text-slate-300">
                        {slot.capacity || "—"}
                      </td>
                      <td className="py-3 font-medium text-emerald-300">
                        {priceDisplay}
                      </td>
                      <td className="py-3">
                        <div className="flex gap-2">
                          <button
                            onClick={() => setEditing(slot.id)}
                            className="p-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15 transition"
                            title="Edit slot"
                          >
                            <Pen size={14} />
                          </button>
                          <button
                            onClick={() => setDeleting(slot.id)}
                            className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/15 transition"
                            title="Delete slot"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-slate-500 py-8">No slots published yet.</p>
        )}
      </div>

      {/* Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setEditing(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 animate-in slide-in-from-top-2 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-white mb-4">Edit Slot</h3>
            <form
              onSubmit={(e) => {
                const slot = slots.find((s) => s.id === editing);
                if (slot) {
                  handleEdit(e, editing);
                }
                setEditing(null);
              }}
            >
              <input
                type="hidden"
                value={editing}
                name="slotId"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Title
                  </label>
                  <input
                    required
                    type="text"
                    value={editing ? slots.find((s) => s.id === editing)?.title || "" : ""}
                    onChange={(e) => setForm(f => ({ ...f, title: e.target.value }))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500/60 focus:outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Type
                  </label>
                  <select
                    onChange={(e) => setForm(f => ({ ...f, slot_type: e.target.value }))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900/50 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                  >
                    <option value="">Select type...</option>
                    {SLOT_TYPES.map((st) => (
                      <option
                        key={st.value}
                        value={st.value}
                        selected={editing ? slots.find((s) => s.id === editing)?.slot_type === st.value : false}
                      >
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-300 hover:border-slate-600 hover:text-white transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setDeleting(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 animate-in slide-in-from-top-2 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-white mb-4">Delete Slot</h3>
            <p className="mb-6 text-slate-400">
              Are you sure you want to delete this slot? This action cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-300 hover:border-slate-600 hover:text-white transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(deleting)}
                className="flex-1 rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-rose-400 transition"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
