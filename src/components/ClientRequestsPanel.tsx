import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  fetchClientRequests,
  updateClientRequestStatus,
  deleteClientRequest,
  type ClientRequest,
  type RequestStatus,
} from "@/services/clientRequestService";

const STATUSES: RequestStatus[] = [
  "Pending",
  "Reviewing",
  "Approved",
  "Rejected",
  "Completed",
];

const statusColors: Record<string, string> = {
  Pending: "bg-amber-500/20 text-amber-400",
  Reviewing: "bg-blue-500/20 text-blue-400",
  Approved: "bg-emerald-500/20 text-emerald-400",
  Rejected: "bg-red-500/20 text-red-400",
  Completed: "bg-emerald-600/20 text-emerald-300",
};

export function ClientRequestsPanel() {
  const [requests, setRequests] = useState<ClientRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | RequestStatus>("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadRequests = async () => {
    setLoading(true);
    const result = await fetchClientRequests();
    if (result.error) setError(result.error);
    else setRequests(result.data);
    setLoading(false);
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const handleStatusChange = async (id: string, newStatus: RequestStatus) => {
    const prev = requests;
    setRequests((r) => r.map((req) => (req.id === id ? { ...req, status: newStatus } : req)));
    const result = await updateClientRequestStatus(id, newStatus);
    if (!result.success) {
      setError(result.error || "Failed to update status");
      setRequests(prev);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this request permanently?")) return;
    const prev = requests;
    setRequests((r) => r.filter((req) => req.id !== id));
    const result = await deleteClientRequest(id);
    if (!result.success) {
      setError(result.error || "Failed to delete");
      setRequests(prev);
    }
  };

  const filtered =
    filter === "ALL" ? requests : requests.filter((r) => r.status === filter);

  const counts = {
    ALL: requests.length,
    Pending: requests.filter((r) => r.status === "Pending").length,
    Approved: requests.filter((r) => r.status === "Approved").length,
    Reviewing: requests.filter((r) => r.status === "Reviewing").length,
  };

  return (
    <div className="liquid-glass-strong mt-6 p-6 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">
            Client Fleet Requests
          </div>
          <div className="font-serif-i mt-2 text-4xl">Booking requests.</div>
          <p className="mt-2 text-xs text-white/40 max-w-md">
            Requests submitted by visitors from the public website. Review, approve, or reject
            each request and manage the logistics workflow.
          </p>
        </div>
        <button
          onClick={loadRequests}
          className="liquid-glass rounded-md px-4 py-2 text-xs tracking-wide hover:bg-white/5 transition"
        >
          ↻ Refresh
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {[
          { k: "Total", v: counts.ALL, c: "text-white" },
          { k: "Pending", v: counts.Pending, c: "text-amber-400" },
          { k: "Approved", v: counts.Approved, c: "text-emerald-400" },
          { k: "Reviewing", v: counts.Reviewing, c: "text-blue-400" },
        ].map((m) => (
          <div key={m.k} className="liquid-glass p-4">
            <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">{m.k}</div>
            <div className={`font-serif-i mt-2 text-3xl ${m.c}`}>{m.v}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="liquid-glass flex rounded-full p-1 text-xs mb-6 overflow-x-auto">
        {(["ALL", ...STATUSES] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`rounded-full px-4 py-1.5 transition whitespace-nowrap ${
              filter === s ? "bg-white text-black" : "text-white/70"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-white/40">Loading requests…</div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center text-sm text-white/40">
          {requests.length === 0
            ? "No booking requests yet. They will appear here when visitors submit from the homepage."
            : "No requests match this filter."}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((req) => {
            const isExpanded = expandedId === req.id;
            return (
              <motion.div
                key={req.id}
                layout
                className="liquid-glass border border-white/5 rounded-lg overflow-hidden"
              >
                {/* Header row */}
                <div
                  className="p-4 flex flex-wrap items-center gap-4 cursor-pointer hover:bg-white/[0.02] transition"
                  onClick={() => setExpandedId(isExpanded ? null : req.id)}
                >
                  <div className="flex-1 min-w-[200px]">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-white/40">
                        REQ-{req.id.slice(0, 6).toUpperCase()}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] tracking-wider ${
                          statusColors[req.status] || "bg-neutral-800 text-white/60"
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <div className="text-sm font-semibold mt-1">{req.company_name}</div>
                    <div className="text-xs text-white/50">{req.contact_person}</div>
                  </div>

                  <div className="text-xs text-white/50 min-w-[180px]">
                    <div>{req.pickup_location} → {req.drop_location}</div>
                    <div className="text-white/30 mt-0.5">{req.vehicle_type}</div>
                  </div>

                  <div className="text-xs text-white/40">
                    {new Date(req.created_at).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </div>

                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className={`text-white/30 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </div>

                {/* Expanded details */}
                {isExpanded && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="px-4 pb-4 border-t border-white/5"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 text-xs">
                      <div className="space-y-2">
                        <div className="text-[10px] uppercase tracking-wider text-white/40 font-semibold mb-2">
                          Contact Details
                        </div>
                        <div className="flex justify-between">
                          <span className="text-white/50">Email:</span>
                          <a href={`mailto:${req.email}`} className="text-amber-400 hover:underline">{req.email}</a>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-white/50">Phone:</span>
                          <a href={`tel:${req.phone}`} className="text-white">{req.phone}</a>
                        </div>
                        {req.alternate_phone && (
                          <div className="flex justify-between">
                            <span className="text-white/50">Alt Phone:</span>
                            <span className="text-white">{req.alternate_phone}</span>
                          </div>
                        )}
                        {req.business_type && (
                          <div className="flex justify-between">
                            <span className="text-white/50">Business:</span>
                            <span className="text-white">{req.business_type}</span>
                          </div>
                        )}
                        {req.gst_number && (
                          <div className="flex justify-between">
                            <span className="text-white/50">GST:</span>
                            <span className="text-white font-mono">{req.gst_number}</span>
                          </div>
                        )}
                        {req.pan_number && (
                          <div className="flex justify-between">
                            <span className="text-white/50">PAN:</span>
                            <span className="text-white font-mono">{req.pan_number}</span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <div className="text-[10px] uppercase tracking-wider text-white/40 font-semibold mb-2">
                          Logistics Details
                        </div>
                        <div className="flex justify-between">
                          <span className="text-white/50">Pickup:</span>
                          <span className="text-white">{req.pickup_location}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-white/50">Drop:</span>
                          <span className="text-white">{req.drop_location}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-white/50">Vehicle:</span>
                          <span className="text-white">{req.vehicle_type}</span>
                        </div>
                        {req.goods_type && (
                          <div className="flex justify-between">
                            <span className="text-white/50">Goods:</span>
                            <span className="text-white">{req.goods_type}</span>
                          </div>
                        )}
                        {req.weight_estimate && (
                          <div className="flex justify-between">
                            <span className="text-white/50">Weight:</span>
                            <span className="text-white">{req.weight_estimate}</span>
                          </div>
                        )}
                        {req.required_date && (
                          <div className="flex justify-between">
                            <span className="text-white/50">Date:</span>
                            <span className="text-white">
                              {new Date(req.required_date).toLocaleDateString("en-IN")}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-white/50">Urgency:</span>
                          <span
                            className={
                              req.urgency === "Urgent"
                                ? "text-red-400 font-semibold"
                                : req.urgency === "High"
                                  ? "text-amber-400"
                                  : "text-white"
                            }
                          >
                            {req.urgency}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-[10px] uppercase tracking-wider text-white/40 font-semibold mb-2">
                          Notes & Requirements
                        </div>
                        {req.special_requirements && (
                          <div>
                            <span className="text-white/50 text-[10px] uppercase">Special:</span>
                            <p className="text-white/80 mt-1">{req.special_requirements}</p>
                          </div>
                        )}
                        {req.notes && (
                          <div>
                            <span className="text-white/50 text-[10px] uppercase">Notes:</span>
                            <p className="text-white/80 mt-1">{req.notes}</p>
                          </div>
                        )}
                        {!req.special_requirements && !req.notes && (
                          <p className="text-white/30 italic">No additional notes.</p>
                        )}
                      </div>
                    </div>

                    {/* Internal Notes */}
                    <div className="mt-4 border-t border-white/5 pt-4">
                      <label className="block text-[10px] uppercase tracking-wider text-white/40 font-semibold mb-1.5">
                        Internal Owner Notes
                      </label>
                      <textarea
                        defaultValue={req.owner_notes || ""}
                        placeholder="Add internal notes about this booking request..."
                        onBlur={async (e) => {
                          const val = e.target.value;
                          if (val !== req.owner_notes) {
                            const result = await updateClientRequestStatus(req.id, req.status as RequestStatus, val);
                            if (result.success) {
                              setRequests((prevReqs) =>
                                prevReqs.map((r) => (r.id === req.id ? { ...r, owner_notes: val } : r))
                              );
                            } else {
                              alert("Failed to save notes: " + result.error);
                            }
                          }
                        }}
                        className="w-full liquid-glass rounded px-3 py-2 text-xs placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-amber-500/30 border border-white/5 resize-none bg-black/20 text-white"
                        rows={2}
                      />
                    </div>

                    {/* Actions */}
                    <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/5 pt-4">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-white/40 uppercase tracking-wider">
                          Status:
                        </span>
                        <select
                          value={req.status}
                          onChange={(e) =>
                            handleStatusChange(req.id, e.target.value as RequestStatus)
                          }
                          className="liquid-glass rounded px-3 py-1.5 text-xs bg-black/40 border border-white/10"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      <a
                        href={`mailto:${req.email}?subject=Regarding your fleet request REQ-${req.id.slice(0, 6).toUpperCase()}`}
                        className="liquid-glass rounded px-3 py-1.5 text-xs text-white/70 hover:text-white transition"
                      >
                        ✉ Email Client
                      </a>
                      <a
                        href={`tel:${req.phone}`}
                        className="liquid-glass rounded px-3 py-1.5 text-xs text-white/70 hover:text-white transition"
                      >
                        📞 Call
                      </a>
                      <button
                        onClick={() => handleDelete(req.id)}
                        className="liquid-glass rounded px-3 py-1.5 text-xs text-white/50 hover:text-red-400 transition ml-auto"
                      >
                        🗑 Delete
                      </button>
                    </div>
                  </motion.div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
