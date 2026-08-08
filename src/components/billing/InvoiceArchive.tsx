import { useState, useMemo, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  getAllInvoices,
  getInvoicesForTrip,
  duplicateInvoice,
  type StoredInvoice,
} from "@/lib/invoice-store";
import { InvoicePreview } from "./InvoicePreview";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ArchiveFilter = "ALL" | "PAID" | "PENDING" | "OVERDUE";

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    PAID: "bg-[oklch(0.72_0.17_150)]/20 text-[oklch(0.85_0.17_150)]",
    PENDING: "bg-[oklch(0.82_0.17_85)]/20 text-[oklch(0.9_0.17_85)]",
    OVERDUE: "bg-[oklch(0.65_0.23_25)]/25 text-[oklch(0.82_0.2_25)]",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[10px] tracking-[0.15em] ${map[status] ?? "text-white/50"}`}
    >
      {status}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Archive Preview Modal
// ---------------------------------------------------------------------------

function ArchivePreviewModal({
  invoice,
  allVersions,
  onClose,
  onDuplicate,
}: {
  invoice: StoredInvoice;
  allVersions: StoredInvoice[];
  onClose: () => void;
  onDuplicate: (id: string) => void;
}) {
  const [selectedVersion, setSelectedVersion] = useState(invoice.id);
  const [error, setError] = useState<string | null>(null);
  const viewing = allVersions.find((v) => v.id === selectedVersion) ?? invoice;

  const handlePrint = () => {
    setError(null);
    const printContent = document.getElementById("invoice-print-area");
    if (!printContent) {
      setError("Invoice print preview content was not found.");
      return;
    }
    const printWindow = window.open("", "_blank", "width=900,height=700");
    if (!printWindow) {
      setError(
        "Failed to open print window: popups are blocked by your browser. Please allow popups for this dashboard.",
      );
      return;
    }
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Invoice ${viewing.invoiceNumber} v${viewing.version}</title>
        <link href="https://fonts.googleapis.com/css2?family=Barlow:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
        <style>
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
          }
          @page {
            size: A4 portrait;
            margin: 0;
          }
          body {
            background: #fff;
            width: 210mm;
            margin: 0;
            padding: 0;
          }
          #invoice-print-area {
            width: 210mm !important;
            min-height: 297mm !important;
            padding: 15mm !important;
            box-sizing: border-box !important;
            position: relative !important;
          }
        </style>
      </head>
      <body>
        ${printContent.outerHTML}
        <script>
          window.onload = function() {
            var imgs = document.images;
            var len = imgs.length;
            var counter = 0;
            if (len === 0) {
              window.print();
              return;
            }
            function incrementCounter() {
              counter++;
              if (counter === len) {
                setTimeout(function() {
                  window.print();
                }, 150);
              }
            }
            for (var i = 0; i < len; i++) {
              if (imgs[i].complete) {
                incrementCounter();
              } else {
                imgs[i].addEventListener('load', incrementCounter);
                imgs[i].addEventListener('error', incrementCounter);
              }
            }
          };
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
  };

  const formatDate = (d: string) =>
    new Date(d).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/80 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 30 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="liquid-glass-strong w-full max-w-5xl my-8 overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06]">
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-white/40">
              Invoice Archive • Preview
            </div>
            <div className="font-serif-i text-2xl mt-1">
              {viewing.invoiceNumber}{" "}
              <span className="text-base text-white/40">v{viewing.version}</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* Version selector */}
            {allVersions.length > 1 && (
              <select
                value={selectedVersion}
                onChange={(e) => setSelectedVersion(e.target.value)}
                className="liquid-glass rounded-md px-3 py-1.5 text-xs"
              >
                {allVersions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Version {v.version} — {formatDate(v.createdAt)}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={onClose}
              className="liquid-glass rounded-full w-8 h-8 flex items-center justify-center text-white/60 hover:text-white"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Error Alert Banner */}
        {error && (
          <div className="mx-6 mt-4 p-4 rounded-lg bg-red-500/10 border border-red-500/30 flex items-start justify-between gap-3">
            <div className="text-xs text-red-200">
              <span className="font-semibold block">⚠️ System Notification</span>
              <span className="mt-0.5 block opacity-90">{error}</span>
            </div>
            <button
              onClick={() => setError(null)}
              className="text-xs text-red-200/50 hover:text-red-200 transition"
            >
              ✕
            </button>
          </div>
        )}

        {/* Invoice Preview */}
        <div className="max-h-[calc(100vh-220px)] overflow-y-auto bg-white">
          <InvoicePreview invoice={viewing} />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/[0.06]">
          <div className="text-[10px] text-white/30">
            Created {formatDate(viewing.createdAt)} • Last edited {formatDate(viewing.lastEditedAt)}
            {allVersions.length > 1 && ` • ${allVersions.length} versions`}
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                onDuplicate(viewing.id);
                onClose();
              }}
              className="liquid-glass rounded-md px-4 py-2 text-xs text-white/70 hover:text-white transition"
            >
              Duplicate
            </button>
            <button
              onClick={handlePrint}
              className="liquid-glass-strong rounded-md px-5 py-2.5 text-xs transition hover:bg-white/[0.05]"
            >
              Download / Print PDF
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Main Archive Component
// ---------------------------------------------------------------------------

export function InvoiceArchive() {
  const [invoices, setInvoices] = useState<StoredInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ArchiveFilter>("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [previewInvoice, setPreviewInvoice] = useState<StoredInvoice | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getAllInvoices();
      setInvoices(data);
    } catch (err) {
      console.error("[Invoice Archive] Failed to load invoices:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Deduplicate: show only the latest version per trip
  const latestPerTrip = useMemo(() => {
    const map = new Map<string, StoredInvoice>();
    // invoices are already sorted newest first
    for (const inv of invoices) {
      if (!map.has(inv.tripId)) {
        map.set(inv.tripId, inv);
      } else {
        const existing = map.get(inv.tripId)!;
        if (inv.version > existing.version) {
          map.set(inv.tripId, inv);
        }
      }
    }
    return Array.from(map.values());
  }, [invoices]);

  const filtered = useMemo(() => {
    let result = latestPerTrip;
    if (statusFilter !== "ALL") {
      result = result.filter((i) => i.lockedFields.status === statusFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (i) =>
          i.invoiceNumber.toLowerCase().includes(q) ||
          i.lockedFields.client.toLowerCase().includes(q) ||
          i.lockedFields.route.toLowerCase().includes(q),
      );
    }
    if (dateFrom) result = result.filter((i) => i.editableFields.invoiceDate >= dateFrom);
    if (dateTo) result = result.filter((i) => i.editableFields.invoiceDate <= dateTo);
    return result;
  }, [latestPerTrip, statusFilter, search, dateFrom, dateTo]);

  const handleDuplicate = async (id: string) => {
    try {
      await duplicateInvoice(id);
      await refresh();
    } catch (err) {
      console.error("[Invoice Archive] Duplicate failed:", err);
    }
  };

  const formatDate = (d: string) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  // Get all versions of the previewed invoice from the loaded state
  const previewInvoiceVersions = useMemo(() => {
    if (!previewInvoice) return [];
    return invoices
      .filter((i) => i.tripId === previewInvoice.tripId)
      .sort((a, b) => a.version - b.version);
  }, [previewInvoice, invoices]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin" />
      </div>
    );
  }

  if (invoices.length === 0) return null;

  return (
    <>
      <div className="liquid-glass-strong mt-6 p-6 md:p-8">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">
              Permanent Invoice Ledger
            </div>
            <div className="font-serif-i mt-2 text-4xl">Invoice archive.</div>
          </div>
          <div className="liquid-glass flex rounded-full p-1 text-xs">
            {(["ALL", "PAID", "PENDING", "OVERDUE"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`rounded-full px-4 py-1.5 transition ${statusFilter === s ? "bg-white text-black" : "text-white/70"}`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Search & filters */}
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          <div className="md:col-span-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice number, client, route…"
              className="liquid-glass w-full rounded-md px-4 py-3 text-sm placeholder:text-white/30 focus:outline-none"
            />
          </div>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="liquid-glass rounded-md px-4 py-3 text-sm text-white/70 focus:outline-none"
            placeholder="From date"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="liquid-glass rounded-md px-4 py-3 text-sm text-white/70 focus:outline-none"
            placeholder="To date"
          />
        </div>

        {/* Summary stats */}
        <div className="mt-4 flex gap-4 text-[10px] uppercase tracking-[0.15em] text-white/40">
          <span>
            {filtered.length} invoice{filtered.length !== 1 ? "s" : ""}
          </span>
          <span>•</span>
          <span>{invoices.length} total versions</span>
        </div>

        {/* Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="text-[10px] uppercase tracking-[0.18em] text-white/40">
              <tr className="border-b border-white/10">
                <th className="py-3 pr-4">Invoice</th>
                <th className="py-3 pr-4">Client</th>
                <th className="py-3 pr-4">Route</th>
                <th className="py-3 pr-4">Total</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 pr-4">Date</th>
                <th className="py-3 pr-4">Version</th>
                <th className="py-3 pr-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inv) => {
                const tripVersions = invoices.filter((i) => i.tripId === inv.tripId);
                return (
                  <tr key={inv.id} className="border-b border-white/5 align-middle">
                    <td className="py-4 pr-4 font-mono text-xs">{inv.invoiceNumber}</td>
                    <td className="py-4 pr-4">{inv.lockedFields.client}</td>
                    <td className="py-4 pr-4 text-white/70">{inv.lockedFields.route}</td>
                    <td className="py-4 pr-4 font-medium">
                      ₹{inv.lockedFields.total.toLocaleString("en-IN")}
                    </td>
                    <td className="py-4 pr-4">
                      <StatusPill status={inv.lockedFields.status} />
                    </td>
                    <td className="py-4 pr-4 text-white/70 text-xs">
                      {formatDate(inv.editableFields.invoiceDate)}
                    </td>
                    <td className="py-4 pr-4 text-xs">
                      <span className="liquid-glass rounded-full px-2 py-0.5 text-[10px]">
                        v{inv.version}
                        {tripVersions.length > 1 && ` (${tripVersions.length} ver)`}
                      </span>
                    </td>
                    <td className="py-4 pr-4">
                      <div className="flex gap-1">
                        <button
                          onClick={() => setPreviewInvoice(inv)}
                          className="liquid-glass rounded px-2 py-1 text-xs text-white/70 hover:text-white transition"
                          title="View / Print"
                        >
                          👁️
                        </button>
                        <button
                          onClick={() => handleDuplicate(inv.id)}
                          className="liquid-glass rounded px-2 py-1 text-xs text-white/70 hover:text-white transition"
                          title="Duplicate"
                        >
                          📋
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-white/40">
                    No archived invoices match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Preview Modal */}
      <AnimatePresence>
        {previewInvoice && (
          <ArchivePreviewModal
            invoice={previewInvoice}
            allVersions={previewInvoiceVersions}
            onClose={() => setPreviewInvoice(null)}
            onDuplicate={handleDuplicate}
          />
        )}
      </AnimatePresence>
    </>
  );
}
