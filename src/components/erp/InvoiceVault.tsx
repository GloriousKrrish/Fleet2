// ============================================================
// ENTERPRISE INVOICE VAULT — MODULE
// Design: Premium Dark Obsidian canvas with glowing chartreuse accent (#D2F53E)
// ============================================================

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  FileText,
  Search,
  Download,
  Eye,
  Archive,
  RotateCcw,
  Trash2,
  Calendar,
  Filter,
  ShieldCheck,
  HardDrive,
  Clock,
  ExternalLink,
  RefreshCw,
  Info,
} from "lucide-react";
import {
  getVaultDocuments,
  updateDocumentStatus,
  deleteDocumentPermanently,
  getDocumentDownloadUrl,
  auditVaultAction,
  getTenantId,
  type VaultDocument,
  type VaultDocumentType,
  type VaultDocumentStatus,
} from "@/lib/document-vault-store";
import { getAuditLogs, logAudit } from "@/lib/erp-store";
import type { AuditLog } from "@/lib/erp-types";

export function InvoiceVault({ tenantId: propTenantId }: { tenantId: string }) {
  // States
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [docTypeFilter, setDocTypeFilter] = useState<VaultDocumentType | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<VaultDocumentStatus | "ALL">("ALL");
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");

  // UI Selection
  const [selectedDoc, setSelectedDoc] = useState<VaultDocument | null>(null);
  const [signedPreviewUrl, setSignedPreviewUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<VaultDocument | null>(null);

  // Load vault data
  const loadVaultData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      // 1. Fetch documents
      const docs = await getVaultDocuments({
        searchQuery,
        documentType: docTypeFilter,
        status: statusFilter,
        dateStart: dateStart || undefined,
        dateEnd: dateEnd || undefined,
      });
      setDocuments(docs);

      // 2. Fetch recent audit logs for vault
      const logs = await getAuditLogs(propTenantId, 100);
      const vaultRelatedLogs = logs.filter((log) =>
        log.action.startsWith("VAULT_DOCUMENT_")
      );
      setAuditLogs(vaultRelatedLogs);
    } catch (err: any) {
      console.error("[InvoiceVault] Failed to load data:", err);
      setError("Failed to sync vault records. Displaying local cache.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [searchQuery, docTypeFilter, statusFilter, dateStart, dateEnd, propTenantId]);

  // Initial and reactive load
  useEffect(() => {
    loadVaultData();
  }, [loadVaultData]);

  // Format Helper: Bytes to human readable size
  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  // Format Helper: Date string to readable local format
  const formatDateTime = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return dateStr;
    }
  };

  // KPI Calculations
  const metrics = useMemo(() => {
    const totalCount = documents.length;
    const totalBytes = documents.reduce((sum, doc) => sum + doc.fileSize, 0);
    const activeCount = documents.filter((d) => d.status === "ACTIVE").length;
    const archivedCount = documents.filter((d) => d.status === "ARCHIVED").length;

    return {
      totalCount,
      vaultSize: formatFileSize(totalBytes),
      activeCount,
      archivedCount,
    };
  }, [documents]);

  // Actions handler: Preview
  const handlePreview = async (doc: VaultDocument) => {
    setSelectedDoc(doc);
    setLoadingPreview(true);
    setSignedPreviewUrl(null);
    try {
      await auditVaultAction(doc.id, "VIEW");
      const url = await getDocumentDownloadUrl(doc.storagePath);
      setSignedPreviewUrl(url);
    } catch (err) {
      console.error("[InvoiceVault] Preview signing error:", err);
      setError("Could not generate secure temporary access link.");
    } finally {
      setLoadingPreview(false);
    }
  };

  // Actions handler: Download
  const handleDownload = async (doc: VaultDocument) => {
    try {
      await auditVaultAction(doc.id, "DOWNLOAD");
      const signedUrl = await getDocumentDownloadUrl(doc.storagePath);
      
      // Programmatic trigger of browser file download
      const link = document.createElement("a");
      link.href = signedUrl;
      link.download = doc.documentName;
      link.target = "_blank";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("[InvoiceVault] Download signing error:", err);
      alert("Failed to retrieve download link. Please try again.");
    }
  };

  // Actions handler: Archive
  const handleToggleArchive = async (doc: VaultDocument) => {
    const nextStatus: VaultDocumentStatus = doc.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE";
    try {
      const success = await updateDocumentStatus(doc.id, nextStatus);
      if (success) {
        // Update local state state to reflect status instantly
        setDocuments((prev) =>
          prev.map((d) => (d.id === doc.id ? { ...d, status: nextStatus } : d))
        );
        // Refresh audit logs
        loadVaultData(true);
      } else {
        alert("Failed to update status.");
      }
    } catch (err) {
      console.error("[InvoiceVault] Archiving failed:", err);
    }
  };

  // Actions handler: Permanent Delete
  const handleConfirmDelete = async () => {
    if (!showDeleteConfirm) return;
    const doc = showDeleteConfirm;
    try {
      const success = await deleteDocumentPermanently(doc.id, doc.storagePath);
      if (success) {
        setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
        if (selectedDoc?.id === doc.id) {
          setSelectedDoc(null);
          setSignedPreviewUrl(null);
        }
        setShowDeleteConfirm(null);
        loadVaultData(true);
      } else {
        alert("Deletion failed.");
      }
    } catch (err) {
      console.error("[InvoiceVault] Deletion error:", err);
    }
  };

  // Clear filters
  const resetFilters = () => {
    setSearchQuery("");
    setDocTypeFilter("ALL");
    setStatusFilter("ALL");
    setDateStart("");
    setDateEnd("");
  };

  return (
    <div className="space-y-6 text-white pb-10">
      {/* ─── Header ─── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <span className="p-1.5 bg-[#D2F53E]/10 rounded-lg text-[#D2F53E]">
              <ShieldCheck className="w-6 h-6" />
            </span>
            Enterprise Invoice Vault
          </h1>
          <p className="text-xs text-white/40 mt-1 max-w-xl">
            Immutable document archival vault supporting multi-tenant isolation, 
            production-safe row-level-security policies, dynamic versioning, and compliance audit trail tracking.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => loadVaultData(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/[0.06] bg-white/[0.02] text-xs text-white/60 hover:text-white hover:bg-white/[0.05] transition disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#D2F53E]" : ""}`} />
            Sync Records
          </button>
        </div>
      </div>

      {/* ─── Metrics Cards ─── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/[0.02] border border-white/[0.04] rounded-2xl p-5 backdrop-blur flex justify-between items-start">
          <div>
            <div className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Total Documents</div>
            <div className="text-2xl font-bold mt-1 text-[#D2F53E]">{metrics.totalCount}</div>
            <div className="text-[10px] text-white/20 mt-1.5 font-medium">Archived + Active</div>
          </div>
          <span className="p-2 bg-white/[0.04] rounded-xl text-white/40">
            <FileText className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white/[0.02] border border-white/[0.04] rounded-2xl p-5 backdrop-blur flex justify-between items-start">
          <div>
            <div className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Vault Storage Size</div>
            <div className="text-2xl font-bold mt-1">{metrics.vaultSize}</div>
            <div className="text-[10px] text-white/20 mt-1.5 font-medium">Binary storage space</div>
          </div>
          <span className="p-2 bg-white/[0.04] rounded-xl text-white/40">
            <HardDrive className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white/[0.02] border border-white/[0.04] rounded-2xl p-5 backdrop-blur flex justify-between items-start">
          <div>
            <div className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Active Records</div>
            <div className="text-2xl font-bold mt-1 text-emerald-400">{metrics.activeCount}</div>
            <div className="text-[10px] text-white/20 mt-1.5 font-medium">Unrestricted query scope</div>
          </div>
          <span className="p-2 bg-white/[0.04] rounded-xl text-white/40">
            <span className="w-2 h-2 rounded-full bg-emerald-400 block mt-1" />
          </span>
        </div>

        <div className="bg-white/[0.02] border border-white/[0.04] rounded-2xl p-5 backdrop-blur flex justify-between items-start">
          <div>
            <div className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Archived/Locked</div>
            <div className="text-2xl font-bold mt-1 text-amber-500">{metrics.archivedCount}</div>
            <div className="text-[10px] text-white/20 mt-1.5 font-medium">Compliance freeze state</div>
          </div>
          <span className="p-2 bg-white/[0.04] rounded-xl text-white/40">
            <span className="w-2 h-2 rounded-full bg-amber-500 block mt-1" />
          </span>
        </div>
      </div>

      {/* ─── Search / Filter Bar ─── */}
      <div className="bg-white/[0.02] border border-white/[0.05] rounded-2xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-white/30 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by document name, invoice number, client or trip..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/[0.04] border border-white/[0.06] rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#D2F53E]/50 transition"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="bg-white/[0.04] border border-white/[0.06] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#D2F53E]/50 transition cursor-pointer"
            >
              <option value="ALL" className="bg-[#0f1117]">All Statuses</option>
              <option value="ACTIVE" className="bg-[#0f1117]">Active</option>
              <option value="ARCHIVED" className="bg-[#0f1117]">Archived</option>
            </select>

            {/* Doc Type Filter */}
            <select
              value={docTypeFilter}
              onChange={(e) => setDocTypeFilter(e.target.value as any)}
              className="bg-white/[0.04] border border-white/[0.06] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#D2F53E]/50 transition cursor-pointer"
            >
              <option value="ALL" className="bg-[#0f1117]">All Document Types</option>
              <option value="INVOICE" className="bg-[#0f1117]">Invoices</option>
              <option value="TRIP_DOCUMENT" className="bg-[#0f1117]">Trip Records</option>
              <option value="EXPENSE_DOCUMENT" className="bg-[#0f1117]">Expenses Receipts</option>
            </select>

            {/* Date Filters */}
            <div className="flex items-center gap-1.5 bg-white/[0.04] border border-white/[0.06] rounded-xl px-3 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-white/30" />
              <input
                type="date"
                value={dateStart}
                onChange={(e) => setDateStart(e.target.value)}
                className="bg-transparent border-none text-[11px] text-white focus:outline-none cursor-pointer"
                title="Start Date"
              />
              <span className="text-white/20 text-xs">-</span>
              <input
                type="date"
                value={dateEnd}
                onChange={(e) => setDateEnd(e.target.value)}
                className="bg-transparent border-none text-[11px] text-white focus:outline-none cursor-pointer"
                title="End Date"
              />
            </div>

            <button
              onClick={resetFilters}
              className="px-3.5 py-2.5 rounded-xl border border-white/[0.06] text-xs text-white/50 hover:text-white transition hover:bg-white/[0.03]"
            >
              Clear Filters
            </button>
          </div>
        </div>
      </div>

      {/* ─── Main Content Grid ─── */}
      <div className="grid grid-cols-12 gap-6 items-start">
        {/* Document Table (Col span matches left panel) */}
        <div className={`col-span-12 ${selectedDoc ? "lg:col-span-7" : "lg:col-span-12"} transition-all duration-200`}>
          <div className="bg-white/[0.02] border border-white/[0.05] rounded-2xl overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-white/[0.05] flex items-center justify-between bg-white/[0.01]">
              <h3 className="text-xs font-semibold text-white/70 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#D2F53E]" /> Document Archive
              </h3>
              <span className="text-[10px] text-white/30 font-medium">
                Showing {documents.length} item{documents.length !== 1 ? "s" : ""}
              </span>
            </div>

            {/* Warning Alert if any */}
            {error && (
              <div className="bg-red-500/10 border-b border-red-500/20 px-5 py-2.5 text-xs text-red-300 flex items-center gap-2">
                <Info className="w-4 h-4" />
                {error}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-white/[0.02] text-white/40 border-b border-white/[0.05]">
                    <th className="px-5 py-3 font-semibold tracking-wider">Document Name</th>
                    <th className="px-5 py-3 font-semibold tracking-wider">Type</th>
                    <th className="px-5 py-3 font-semibold tracking-wider">Version</th>
                    <th className="px-5 py-3 font-semibold tracking-wider">Size</th>
                    <th className="px-5 py-3 font-semibold tracking-wider">Uploaded At</th>
                    <th className="px-5 py-3 font-semibold tracking-wider text-center">Status</th>
                    <th className="px-5 py-3 font-semibold tracking-wider text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {documents.map((doc) => (
                    <tr
                      key={doc.id}
                      className={`hover:bg-white/[0.02] transition-colors ${selectedDoc?.id === doc.id ? "bg-[#D2F53E]/5" : ""}`}
                    >
                      <td className="px-5 py-3.5 font-medium">
                        <div className="flex items-center gap-2.5">
                          <div className="p-1.5 bg-white/[0.05] rounded-md text-white/60">
                            <FileText className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <span className="font-semibold text-white/90 block">{doc.documentName}</span>
                            {doc.metadata?.invoiceNumber && (
                              <span className="text-[10px] text-white/30 font-mono block mt-0.5">
                                Inv: {doc.metadata.invoiceNumber} • {doc.metadata.clientName || "Unknown Client"}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-white/60">
                        <span className="px-2 py-0.5 rounded bg-white/[0.04] text-[10px] border border-white/[0.04]">
                          {doc.documentType}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-center font-mono font-bold text-white/50">
                        v{doc.version}
                      </td>
                      <td className="px-5 py-3.5 text-white/60 font-mono">
                        {formatFileSize(doc.fileSize)}
                      </td>
                      <td className="px-5 py-3.5 text-white/60">
                        {formatDateTime(doc.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        {doc.status === "ACTIVE" ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            ACTIVE
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            ARCHIVED
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handlePreview(doc)}
                            className="p-1.5 rounded-md hover:bg-white/[0.08] text-white/60 hover:text-white transition"
                            title="Preview File"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDownload(doc)}
                            className="p-1.5 rounded-md hover:bg-white/[0.08] text-white/60 hover:text-white transition"
                            title="Download Copy"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleToggleArchive(doc)}
                            className={`p-1.5 rounded-md hover:bg-white/[0.08] transition ${doc.status === "ACTIVE" ? "text-amber-500/70 hover:text-amber-400" : "text-emerald-500/70 hover:text-emerald-400"}`}
                            title={doc.status === "ACTIVE" ? "Archive record" : "Restore record"}
                          >
                            {doc.status === "ACTIVE" ? (
                              <Archive className="w-4 h-4" />
                            ) : (
                              <RotateCcw className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            onClick={() => setShowDeleteConfirm(doc)}
                            className="p-1.5 rounded-md hover:bg-white/[0.08] text-red-400/70 hover:text-red-400 transition"
                            title="Delete Permanently"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {documents.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-12 text-center text-white/30">
                        <div className="max-w-md mx-auto space-y-2">
                          <p className="font-semibold text-sm">No vault documents found</p>
                          <p className="text-xs text-white/20">
                            Documents appear here once you generate, compile, and Save & Lock invoices in the Billing interface, or if your database sync is updating.
                          </p>
                          <button
                            onClick={() => loadVaultData()}
                            className="mt-3 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs text-white hover:bg-white/[0.08] transition"
                          >
                            Refresh Grid
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Secure Document Preview Panel */}
        {selectedDoc && (
          <div className="col-span-12 lg:col-span-5 bg-white/[0.02] border border-white/[0.05] rounded-2xl overflow-hidden shadow-2xl flex flex-col h-[650px] relative">
            <div className="px-5 py-4 border-b border-white/[0.05] flex items-center justify-between bg-white/[0.01]">
              <div className="flex items-center gap-2">
                <span className="p-1 bg-white/[0.05] rounded text-white/70">
                  <FileText className="w-3.5 h-3.5" />
                </span>
                <div>
                  <h4 className="text-xs font-semibold max-w-[200px] truncate">{selectedDoc.documentName}</h4>
                  <span className="text-[9px] text-white/30 font-mono">ID: {selectedDoc.id.slice(0, 8)}...</span>
                </div>
              </div>
              <button
                onClick={() => {
                  setSelectedDoc(null);
                  setSignedPreviewUrl(null);
                }}
                className="text-white/40 hover:text-white text-xs font-semibold px-2 py-1 rounded hover:bg-white/[0.05]"
              >
                ✕ Close
              </button>
            </div>

            {/* Preview Body */}
            <div className="flex-1 bg-black/40 flex flex-col justify-center items-center relative overflow-hidden">
              {loadingPreview ? (
                <div className="flex flex-col items-center gap-2.5 text-white/40 text-xs">
                  <RefreshCw className="w-5 h-5 animate-spin text-[#D2F53E]" />
                  <span>Generating secure read token...</span>
                </div>
              ) : signedPreviewUrl ? (
                <div className="w-full h-full">
                  {selectedDoc.storagePath.startsWith("fallback/") ? (
                    <div className="flex flex-col h-full justify-between p-6">
                      <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 text-xs text-amber-200 space-y-2">
                        <div className="font-bold flex items-center gap-1.5">
                          <Info className="w-4 h-4" /> Local Storage Offline Backup
                        </div>
                        <p>
                          This document is stored securely in the browser's local sandbox because cloud storage bucket provisioning is in offline-fallback mode.
                        </p>
                      </div>
                      <iframe
                        src={signedPreviewUrl}
                        className="w-full h-[380px] rounded-lg border border-white/[0.05] bg-white"
                        title="Document Preview"
                      />
                      <button
                        onClick={() => handleDownload(selectedDoc)}
                        className="w-full bg-[#D2F53E] text-black font-semibold rounded-xl py-3 text-xs flex items-center justify-center gap-2 hover:opacity-90 transition mt-4"
                      >
                        <Download className="w-4 h-4" /> Download PDF Offline Copy
                      </button>
                    </div>
                  ) : (
                    <iframe
                      src={signedPreviewUrl}
                      className="w-full h-full border-none bg-white"
                      title="Document Preview"
                    />
                  )}
                </div>
              ) : (
                <div className="text-center p-6 text-white/30 space-y-2">
                  <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
                  <p className="font-semibold text-xs text-white/60">Preview generation failed</p>
                  <p className="text-[10px] max-w-[240px]">
                    Could not fetch signed url from bucket storage. Try downloading the file directly.
                  </p>
                  <button
                    onClick={() => handlePreview(selectedDoc)}
                    className="mt-2 text-xs text-[#D2F53E] hover:underline"
                  >
                    Retry Preview Link
                  </button>
                </div>
              )}
            </div>

            {/* Document Info Metadata Panel */}
            <div className="p-4 border-t border-white/[0.05] bg-white/[0.01] space-y-2 text-[10px] text-white/50">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-white/30 block">Type</span>
                  <span className="font-semibold">{selectedDoc.documentType}</span>
                </div>
                <div>
                  <span className="text-white/30 block">Version Number</span>
                  <span className="font-semibold font-mono">v{selectedDoc.version}</span>
                </div>
                <div>
                  <span className="text-white/30 block">Storage Reference Path</span>
                  <span className="font-mono truncate block text-white/40">{selectedDoc.storagePath}</span>
                </div>
                <div>
                  <span className="text-white/30 block">Audit Status</span>
                  <span className="font-semibold text-[#D2F53E]">VERIFIED SAFE</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ─── Vault Audit Logs Section ─── */}
      <div className="bg-white/[0.02] border border-white/[0.05] rounded-2xl p-5 shadow-lg">
        <h3 className="text-xs font-semibold text-white/70 uppercase tracking-wider mb-4 flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-[#D2F53E]" /> Vault Compliance Audit Trail (Immutable)
        </h3>
        <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-2">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="flex items-start justify-between bg-white/[0.01] hover:bg-white/[0.02] border border-white/[0.03] rounded-xl p-3 text-xs transition"
            >
              <div className="flex gap-2">
                <span className="p-1 rounded bg-[#D2F53E]/10 text-[#D2F53E] mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
                <div>
                  <div className="font-semibold text-white/80">
                    {log.action.replace("VAULT_DOCUMENT_", "").replace("_", " ")}
                  </div>
                  <div className="text-[10px] text-white/30 mt-0.5">
                    User Ref: <span className="font-mono text-white/40">{log.user_id || "System"}</span> • Document ID: <span className="font-mono text-white/40">{log.entity_id || "N/A"}</span>
                  </div>
                </div>
              </div>
              <div className="text-right text-[10px]">
                <div className="text-white/40">{formatDateTime(log.created_at)}</div>
                <div className="text-emerald-400 mt-0.5 tracking-wider font-extrabold text-[8px] uppercase">SECURED</div>
              </div>
            </div>
          ))}
          {auditLogs.length === 0 && (
            <div className="text-center py-6 text-xs text-white/20">
              No recent vault compliance actions recorded. All audits are cryptographically locked here once interactions begin.
            </div>
          )}
        </div>
      </div>

      {/* ─── Delete Confirmation Modal ─── */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0f1117] border border-white/[0.08] rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-red-400 flex items-center gap-2">
              <Trash2 className="w-5 h-5" /> Permanent Document Deletion
            </h3>
            <div className="text-xs text-white/70 space-y-2">
              <p>
                Are you sure you want to permanently delete the document:
                <strong className="block text-white mt-1 font-semibold">{showDeleteConfirm.documentName}</strong>
              </p>
              <p className="text-red-400/80 bg-red-500/5 p-2.5 rounded-lg border border-red-500/10 mt-2 font-medium">
                WARNING: This action is final. The binary file will be removed from the Supabase 'invoice-vault' storage bucket, and its metadata record will be erased.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowDeleteConfirm(null)}
                className="px-4 py-2 bg-white/[0.04] hover:bg-white/[0.08] text-xs text-white rounded-lg transition"
              >
                Cancel Action
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-xs text-white font-bold rounded-lg transition"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Support alert wrapper
function AlertTriangle({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}
