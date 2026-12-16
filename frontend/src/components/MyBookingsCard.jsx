import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { formatDate } from "../format";
import { FileText, XCircle } from "lucide-react";

export default function MyBookingsCard() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api("/api/scheduling/my-bookings/");
      setBookings(Array.isArray(data) ? data : data?.results || []);
    } catch (err) {
      setError("Failed to load your bookings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const handleCancel = async (bookingId) => {
    try {
      await api(`/api/scheduling/bookings/${bookingId}/cancel/`, { method: "POST" });
      fetchBookings();
    } catch (err) {
      alert("Failed to cancel booking.");
    }
  };

  if (loading) return <div className="animate-pulse h-48 bg-slate-900/60 rounded-2xl" />;

  if (error) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex items-center gap-2.5 mb-6">
          <FileText className="h-5 w-5 text-emerald-400" />
          <h2 className="text-xl font-bold text-white">My Bookings</h2>
        </div>
        <p className="text-sm text-slate-400">{error}</p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
      <div className="flex items-center gap-2.5 mb-6">
        <FileText className="h-5 w-5 text-emerald-400" />
        <h2 className="text-xl font-bold text-white">My Bookings</h2>
      </div>

      {bookings.length === 0 ? (
        <p className="text-sm text-slate-400">No bookings yet.</p>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => {
            const status = b.status || "CONFIRMED";
            const statusClass =
              status === "CONFIRMED"
                ? "bg-emerald-500/20 text-emerald-300"
                : status === "WAITLISTED"
                  ? "bg-amber-500/20 text-amber-300"
                  : "bg-slate-700 text-slate-300";
            const canCancel = status === "CONFIRMED" || status === "WAITLISTED";
            const startTime = b.slot?.start_time || b.start_time;
            const endTime = b.slot?.end_time || b.end_time;

            return (
              <div
                key={b.id}
                className="border border-slate-800 rounded-xl p-4 bg-slate-950/50 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{b.slot?.title || b.title || "Session"}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {b.slot?.gym?.name || b.gym?.name || "Facility"} • {b.slot?.coach_name || b.coach_name || "Coach"}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {formatDate(startTime?.slice(0, 10) || b.date)} • {formatTime(startTime)} – {formatTime(endTime)}
                  </p>
                </div>
                <div className="flex flex-col sm:items-end gap-2 sm:flex-row">
                  <span className={`px-2 py-1 rounded text-[10px] font-bold ${statusClass}`}>
                    {status}
                  </span>
                  {canCancel && (
                    <button
                      onClick={() => handleCancel(b.id)}
                      className="text-[10px] text-rose-400 hover:text-rose-300 underline"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}