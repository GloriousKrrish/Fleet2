// ============================================================
// AUDIT LOGS MODULE (Immutable read-only viewer)
// ============================================================

import { useState, useEffect, useCallback } from "react";
import type { AuditLog } from "@/lib/erp-types";
import { getAuditLogs } from "@/lib/erp-store";
import { ERPAlert, ERPModuleHeader, ERPTable, ERPEmpty, ERPSkeleton } from "./erp-ui";

const ACTION_ICONS: Record<string, string> = {
  VEHICLE_CREATED: "🚛",
  VEHICLE_UPDATED: "✏️",
  VEHICLE_DELETED: "🗑️",
  DRIVER_CREATED: "👤",
  DRIVER_UPDATED: "✏️",
  DRIVER_DELETED: "🗑️",
  ERP_TRIP_CREATED: "🗺️",
  ERP_TRIP_UPDATED: "✏️",
  ERP_TRIP_DELETED: "🗑️",
  VENDOR_CREATED: "🏢",
  VENDOR_UPDATED: "✏️",
  VENDOR_DELETED: "🗑️",
  EXPENSE_CREATED: "💳",
  EXPENSE_APPROVED: "✅",
  EXPENSE_REJECTED: "❌",
};

export function AuditLogs({ tenantId }: { tenantId: string }) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setLogs(await getAuditLogs(tenantId));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = logs.filter(
    (l) =>
      !search ||
      l.action.toLowerCase().includes(search.toLowerCase()) ||
      l.entity_type.toLowerCase().includes(search.toLowerCase()),
  );

  const formatTS = (ts: string) =>
    new Date(ts).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div>
      <ERPModuleHeader
        title="📋 Audit Logs"
        subtitle={`${logs.length} immutable records`}
        actions={
          <input
            placeholder="Search logs…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white placeholder-white/20 focus:outline-none"
          />
        }
      />

      <div className="mb-4">
        <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg px-4 py-3 text-xs text-blue-200">
          🔒 These logs are <strong>immutable</strong>. They cannot be edited, modified, or deleted
          — ever. All operations are tracked.
        </div>
      </div>

      {error && (
        <div className="mb-4">
          <ERPAlert
            variant="error"
            title="Error"
            message={error}
            onDismiss={() => setError(null)}
          />
        </div>
      )}

      {loading ? (
        <ERPSkeleton rows={8} />
      ) : filtered.length === 0 ? (
        <ERPEmpty
          icon="📋"
          title="No audit logs yet"
          subtitle="Actions will appear here as you use the system."
        />
      ) : (
        <ERPTable
          columns={["Timestamp", "Action", "Entity", "Entity ID", "Operator"]}
          rows={filtered.map((l) => [
            <span className="text-white/50 text-xs">{formatTS(l.created_at)}</span>,
            <span className="flex items-center gap-1.5">
              <span>{ACTION_ICONS[l.action] ?? "⚙️"}</span>
              <span className="font-mono text-xs text-white/80">{l.action}</span>
            </span>,
            <span className="text-white/60 text-xs font-mono">{l.entity_type}</span>,
            <span className="text-white/40 text-xs font-mono truncate max-w-[120px]">
              {l.entity_id?.slice(0, 12) ?? "—"}…
            </span>,
            <span className="text-white/40 text-xs font-mono truncate max-w-[120px]">
              {l.user_id?.slice(0, 8) ?? "system"}…
            </span>,
          ])}
        />
      )}
    </div>
  );
}

// ============================================================
// NOTIFICATION CENTER MODULE
// ============================================================

import type { ERPNotification, NotifType } from "@/lib/erp-types";
import { getNotifications, markNotificationRead, markAllNotificationsRead } from "@/lib/erp-store";
import { ERPButton } from "./erp-ui";

const NOTIF_ICONS: Record<NotifType, string> = {
  INSURANCE_EXPIRY: "🚨",
  PERMIT_EXPIRY: "📄",
  TRIP_COMPLETION: "✅",
  EXPENSE_PENDING: "💳",
  INVOICE_OVERDUE: "⚠️",
  DOCUMENT_EXPIRY: "📋",
};

export function NotificationCenter({ tenantId }: { tenantId: string }) {
  const [notifs, setNotifs] = useState<ERPNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setNotifs(await getNotifications(tenantId));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    load();
  }, [load]);

  const unread = notifs.filter((n) => !n.is_read);

  const handleMarkRead = async (id: string) => {
    await markNotificationRead(tenantId, id);
    await load();
  };

  const handleMarkAll = async () => {
    await markAllNotificationsRead(tenantId);
    await load();
  };

  const formatTS = (ts: string) =>
    new Date(ts).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div>
      <ERPModuleHeader
        title="🔔 Notification Center"
        subtitle={`${unread.length} unread`}
        actions={
          unread.length > 0 ? (
            <ERPButton variant="ghost" onClick={handleMarkAll}>
              Mark All Read
            </ERPButton>
          ) : undefined
        }
      />

      {error && (
        <div className="mb-4">
          <ERPAlert
            variant="error"
            title="Error"
            message={error}
            onDismiss={() => setError(null)}
          />
        </div>
      )}

      {loading ? (
        <ERPSkeleton rows={6} />
      ) : notifs.length === 0 ? (
        <ERPEmpty
          icon="🔔"
          title="No notifications"
          subtitle="System alerts will appear here automatically."
        />
      ) : (
        <div className="space-y-2">
          {notifs.map((n) => (
            <div
              key={n.id}
              className={`flex items-start justify-between gap-4 px-4 py-4 rounded-xl border transition ${
                n.is_read
                  ? "border-white/[0.05] bg-white/[0.01] opacity-50"
                  : "border-white/[0.1] bg-white/[0.03]"
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="text-xl mt-0.5">{NOTIF_ICONS[n.type] ?? "🔔"}</span>
                <div>
                  <div className="text-sm font-medium text-white">{n.title}</div>
                  <div className="text-xs text-white/50 mt-0.5">{n.message}</div>
                  <div className="text-[10px] text-white/25 mt-1.5">{formatTS(n.created_at)}</div>
                </div>
              </div>
              {!n.is_read && (
                <ERPButton variant="ghost" onClick={() => handleMarkRead(n.id)} className="text-xs">
                  Mark Read
                </ERPButton>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
