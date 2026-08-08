import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  fetchAllUsers,
  fetchRBACAuditLogs,
  createAdminUser,
  toggleAdminStatus,
  deleteAdminUser,
  resetAdminPassword,
  type RBACUser,
  type RBACAuditLog,
  type UserStatus,
} from "@/services/rbacService";

export function UserManagement() {
  const [users, setUsers] = useState<RBACUser[]>([]);
  const [logs, setLogs] = useState<RBACAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // New admin form state
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const fetchedUsers = await fetchAllUsers();
      const fetchedLogs = await fetchRBACAuditLogs();
      setUsers(fetchedUsers);
      setLogs(fetchedLogs);
    } catch (err: any) {
      setError(err.message || "Failed to load RBAC users or audit logs.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!form.name.trim()) return setError("Name is required.");
    if (!form.email.trim() || !/\S+@\S+\.\S+/.test(form.email)) return setError("Valid email required.");
    if (!form.phone.trim()) return setError("Phone number is required.");
    if (!form.password || form.password.length < 8) return setError("Password must be 8+ characters.");

    setSubmitting(true);
    const res = await createAdminUser(form);
    setSubmitting(false);

    if (res.success) {
      setSuccessMsg("Administrator account created successfully!");
      setForm({ name: "", email: "", phone: "", password: "" });
      loadData();
    } else {
      setError(res.error || "Failed to create Admin user.");
    }
  };

  const handleToggleStatus = async (userId: string, currentStatus: UserStatus) => {
    setError(null);
    setSuccessMsg(null);
    const nextStatus: UserStatus = currentStatus === "ACTIVE" ? "DISABLED" : "ACTIVE";
    
    const res = await toggleAdminStatus(userId, nextStatus);
    if (res.success) {
      setSuccessMsg(`User status successfully updated to ${nextStatus}.`);
      loadData();
    } else {
      setError(res.error || "Failed to change user status.");
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setError(null);
    setSuccessMsg(null);
    if (!confirm("Are you sure you want to delete this administrator account permanently? This action cannot be undone.")) {
      return;
    }

    const res = await deleteAdminUser(userId);
    if (res.success) {
      setSuccessMsg("User account deleted successfully.");
      loadData();
    } else {
      setError(res.error || "Failed to delete user account.");
    }
  };

  const handleResetPassword = async (userId: string) => {
    setError(null);
    setSuccessMsg(null);
    const res = await resetAdminPassword(userId);
    if (res.success) {
      setSuccessMsg("Password reset email sent to the administrator.");
    } else {
      setError(res.error || "Failed to request password reset.");
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">
          Access Control Center
        </div>
        <h2 className="font-serif-i text-4xl mt-2 text-white">
          Security & User Hierarchy
        </h2>
        <p className="text-sm text-white/60 mt-2 max-w-2xl">
          Create, verify, disable and manage administrator access. Define roles, audits and enforce
          security protocols across FleetNova ERP environments.
        </p>
      </div>

      {error && (
        <div className="rounded-md border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-400">
          ⚠️ {error}
        </div>
      )}

      {successMsg && (
        <div className="rounded-md border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-400">
          ✨ {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Create Form */}
        <div className="liquid-glass-strong p-6 rounded-xl space-y-4 h-fit">
          <div className="text-xs uppercase tracking-wider text-white/40 font-semibold">
            Provision New Administrator
          </div>
          <form onSubmit={handleCreateAdmin} className="space-y-4">
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. John Doe"
                className="w-full liquid-glass rounded px-3 py-2 text-xs placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-amber-500/30 border border-white/5 text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="e.g. admin@fleetnova.com"
                className="w-full liquid-glass rounded px-3 py-2 text-xs placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-amber-500/30 border border-white/5 text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="e.g. 9876543210"
                className="w-full liquid-glass rounded px-3 py-2 text-xs placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-amber-500/30 border border-white/5 text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
                Password
              </label>
              <input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Minimum 8 characters"
                className="w-full liquid-glass rounded px-3 py-2 text-xs placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-amber-500/30 border border-white/5 text-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#D2F53E] hover:bg-[#c0e035] text-black font-semibold text-xs uppercase tracking-wider py-2.5 rounded-lg transition disabled:opacity-40 mt-2"
            >
              {submitting ? "Provisioning..." : "Provision Admin"}
            </button>
          </form>
        </div>

        {/* User List */}
        <div className="lg:col-span-2 liquid-glass-strong p-6 rounded-xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs uppercase tracking-wider text-white/40 font-semibold">
              Authorized Users Directory
            </div>
            <button
              onClick={loadData}
              className="liquid-glass text-[10px] px-2.5 py-1 rounded hover:bg-white/5 text-white/50"
            >
              Refresh
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs align-middle">
              <thead>
                <tr className="border-b border-white/10 text-white/40">
                  <th className="py-2.5">User</th>
                  <th className="py-2.5">Role</th>
                  <th className="py-2.5">Status</th>
                  <th className="py-2.5">Created At</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-white/40">
                      Loading users list...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-white/40">
                      No users found.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const isOwner = u.role === "OWNER";
                    return (
                      <tr key={u.id} className="border-b border-white/5 hover:bg-white/[0.01]">
                        <td className="py-3">
                          <div className="font-semibold text-white">{u.name}</div>
                          <div className="text-[10px] text-white/40 font-mono mt-0.5">{u.email}</div>
                        </td>
                        <td className="py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-extrabold tracking-wider ${
                              isOwner
                                ? "bg-amber-500/25 text-amber-400 border border-amber-500/20"
                                : u.role === "ADMIN"
                                  ? "bg-blue-500/25 text-blue-400 border border-blue-500/20"
                                  : "bg-neutral-800 text-white/50 border border-white/5"
                            }`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                u.status === "ACTIVE" ? "bg-emerald-400" : "bg-red-400"
                              }`}
                            />
                            <span className="text-[10px] text-white/70">{u.status}</span>
                          </div>
                        </td>
                        <td className="py-3 text-white/40 font-mono text-[10px]">
                          {new Date(u.created_at).toLocaleDateString("en-IN")}
                        </td>
                        <td className="py-3 text-right">
                          {!isOwner ? (
                            <div className="flex gap-1.5 justify-end">
                              <button
                                onClick={() => handleToggleStatus(u.id, u.status)}
                                className={`px-2 py-1 rounded text-[10px] transition font-medium ${
                                  u.status === "ACTIVE"
                                    ? "bg-red-500/10 text-red-400 border border-red-500/10 hover:bg-red-500/20"
                                    : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/10 hover:bg-emerald-500/20"
                                }`}
                              >
                                {u.status === "ACTIVE" ? "Disable" : "Enable"}
                              </button>
                              <button
                                onClick={() => handleResetPassword(u.id)}
                                className="px-2 py-1 rounded text-[10px] bg-white/5 border border-white/5 text-white/60 hover:text-white hover:bg-white/10 transition font-medium"
                              >
                                Reset Pass
                              </button>
                              <button
                                onClick={() => handleDeleteUser(u.id)}
                                className="px-2 py-1 rounded text-[10px] bg-red-950/20 text-red-500 border border-red-500/10 hover:bg-red-950/40 hover:text-red-400 transition"
                                title="Delete user permanently"
                              >
                                Delete
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] text-white/20 italic pr-2">System Owner</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="liquid-glass-strong p-6 rounded-xl space-y-4">
        <div className="text-xs uppercase tracking-wider text-white/40 font-semibold">
          Security Auditing Ledger
        </div>
        <div className="max-h-60 overflow-y-auto pr-2 space-y-2">
          {loading ? (
            <div className="py-8 text-center text-white/40 text-xs">Loading logs...</div>
          ) : logs.length === 0 ? (
            <div className="py-8 text-center text-white/40 text-xs">No security events logged.</div>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className="flex items-start justify-between p-3 rounded bg-white/[0.02] border border-white/5 text-xs gap-4"
              >
                <div>
                  <span className="text-amber-400 font-semibold uppercase text-[9px] tracking-wider bg-amber-400/10 px-1.5 py-0.5 rounded mr-2">
                    {log.action}
                  </span>
                  <span className="text-white/80">{log.details}</span>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-[10px] text-white/40 font-mono">
                    {new Date(log.created_at).toLocaleString("en-IN")}
                  </div>
                  <div className="text-[9px] text-white/30 mt-0.5 font-mono">
                    Actor: {log.actor_email}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
