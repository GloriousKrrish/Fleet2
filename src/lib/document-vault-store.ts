export const ENABLE_INVOICE_VAULT = false;

import { supabase } from "@/integrations/supabase/client";
import { logAudit } from "./erp-store";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type VaultDocumentType = "INVOICE" | "TRIP_DOCUMENT" | "EXPENSE_DOCUMENT" | "OCR_DOCUMENT";
export type VaultDocumentStatus = "ACTIVE" | "ARCHIVED";

export interface VaultDocument {
  id: string;
  userId: string | null;
  tenantId: string;
  invoiceId: string | null;
  documentName: string;
  documentType: VaultDocumentType;
  storagePath: string;
  publicUrl: string;
  fileSize: number;
  fileExtension: string;
  version: number;
  status: VaultDocumentStatus;
  metadata: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface VaultFilterOptions {
  searchQuery?: string;
  documentType?: VaultDocumentType | "ALL";
  status?: VaultDocumentStatus | "ALL";
  dateStart?: string;
  dateEnd?: string;
}

// ---------------------------------------------------------------------------
// LocalStorage Fallback System
// ---------------------------------------------------------------------------

const LOCAL_VAULT_KEY = "fleetflux_local_vault";

function getLocalVaultDocs(): VaultDocument[] {
  if (typeof window === "undefined") return [];
  try {
    const data = localStorage.getItem(LOCAL_VAULT_KEY);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    console.error("[Local Vault Store] Failed to read from LocalStorage:", e);
    return [];
  }
}

function saveLocalVaultDocs(docs: VaultDocument[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_VAULT_KEY, JSON.stringify(docs));
  } catch (e) {
    console.error("[Local Vault Store] Failed to write to LocalStorage:", e);
  }
}

// ---------------------------------------------------------------------------
// Store Operations
// ---------------------------------------------------------------------------

/** Get current tenant ID based on user profile */
export async function getTenantId(): Promise<string> {
  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;
    if (!user) return "demo-tenant";

    const { data: profile } = await supabase
      .from("profiles")
      .select("tenant_id")
      .eq("id", user.id)
      .maybeSingle();

    return profile?.tenant_id || user.id;
  } catch {
    return "demo-tenant";
  }
}

/** Get all documents from the vault (filtered & sorted) */
export async function getVaultDocuments(
  filters: VaultFilterOptions = {}
): Promise<VaultDocument[]> {
  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;
    if (!user) {
      console.warn("[Vault Store] getVaultDocuments called but no user session exists. Using LocalStorage.");
      return filterLocalDocs(getLocalVaultDocs(), filters);
    }

    const tenantId = await getTenantId();
    console.log(`[Vault Store] Querying vault documents for tenant: ${tenantId}`);

    let query = (supabase as any)
      .from("document_vault")
      .select("*")
      .eq("tenant_id", tenantId);

    // Apply basic filter conditions on query where possible
    if (filters.status && filters.status !== "ALL") {
      query = query.eq("status", filters.status);
    }
    if (filters.documentType && filters.documentType !== "ALL") {
      query = query.eq("document_type", filters.documentType);
    }

    query = query.order("created_at", { ascending: false });

    const { data, error } = await query;

    if (error) {
      console.warn("[Vault Store] DB error fetching vault docs, falling back to LocalStorage:", error);
      return filterLocalDocs(getLocalVaultDocs(), filters);
    }

    const docs = (data || []).map((row: any) => ({
      id: row.id,
      userId: row.user_id,
      tenantId: row.tenant_id,
      invoiceId: row.invoice_id,
      documentName: row.document_name,
      documentType: row.document_type as VaultDocumentType,
      storagePath: row.storage_path,
      publicUrl: row.public_url,
      fileSize: Number(row.file_size),
      fileExtension: row.file_extension,
      version: row.version,
      status: row.status as VaultDocumentStatus,
      metadata: row.metadata || {},
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    return filterLocalDocs(docs, filters);
  } catch (err) {
    console.warn("[Vault Store] Exception in getVaultDocuments, using LocalStorage:", err);
    return filterLocalDocs(getLocalVaultDocs(), filters);
  }
}

// Client-side helper for searching/filtering
function filterLocalDocs(docs: VaultDocument[], filters: VaultFilterOptions): VaultDocument[] {
  let result = [...docs];

  if (filters.searchQuery) {
    const q = filters.searchQuery.toLowerCase();
    result = result.filter(
      (d) =>
        d.documentName.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q) ||
        (d.metadata?.invoiceNumber && String(d.metadata.invoiceNumber).toLowerCase().includes(q)) ||
        (d.metadata?.clientName && String(d.metadata.clientName).toLowerCase().includes(q)) ||
        (d.metadata?.truckNumber && String(d.metadata.truckNumber).toLowerCase().includes(q)) ||
        (d.metadata?.tripRef && String(d.metadata.tripRef).toLowerCase().includes(q))
    );
  }

  if (filters.documentType && filters.documentType !== "ALL") {
    result = result.filter((d) => d.documentType === filters.documentType);
  }

  if (filters.status && filters.status !== "ALL") {
    result = result.filter((d) => d.status === filters.status);
  }

  if (filters.dateStart) {
    const start = new Date(filters.dateStart).getTime();
    result = result.filter((d) => new Date(d.createdAt).getTime() >= start);
  }

  if (filters.dateEnd) {
    const end = new Date(filters.dateEnd).getTime();
    result = result.filter((d) => new Date(d.createdAt).getTime() <= end);
  }

  return result;
}

/** Upload document binary/blob to Supabase Storage */
export async function uploadDocumentFile(
  fileName: string,
  fileBlob: Blob | File
): Promise<{ storagePath: string; publicUrl: string } | null> {
  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;
    if (!user) throw new Error("No authenticated session for storage upload.");

    const tenantId = await getTenantId();
    const fileExt = fileName.split(".").pop() || "pdf";
    // Path structure: tenant_id/document_type/uuid_version.ext or standard prefix
    const path = `${tenantId}/${Date.now()}_${Math.random().toString(36).substring(2, 8)}.${fileExt}`;

    console.log(`[Vault Storage] Uploading file to 'invoice-vault' bucket at path: ${path}`);
    const { data, error } = await supabase.storage
      .from("invoice-vault")
      .upload(path, fileBlob, {
        cacheControl: "3600",
        upsert: true,
      });

    if (error) {
      throw error;
    }

    // Try to get public URL. Note: for private buckets, we might use a signed URL, 
    // but the spec asks for public_url or support for preview. We'll get publicUrl
    // and if access fails, we fallback to signed URL or local object URLs.
    const { data: urlData } = supabase.storage.from("invoice-vault").getPublicUrl(path);
    const publicUrl = urlData?.publicUrl || "";

    console.log(`[Vault Storage] Upload successful. Path: ${path}, Public URL: ${publicUrl}`);
    return { storagePath: path, publicUrl };
  } catch (err) {
    console.error("[Vault Storage] Storage upload failed:", err);
    return null;
  }
}

/** Save document metadata to DB or local storage fallback */
export async function saveDocumentRecord(
  docData: Omit<VaultDocument, "id" | "userId" | "tenantId" | "createdAt" | "updatedAt" | "status" | "version"> & {
    version?: number;
    status?: VaultDocumentStatus;
  }
): Promise<VaultDocument> {
  let user: any = null;
  let tenantId = "demo-tenant";

  try {
    const { data: userData } = await supabase.auth.getUser();
    user = userData?.user;
    if (user) {
      tenantId = await getTenantId();
    }
  } catch (err) {
    console.warn("[Vault Store] Failed to resolve user session for record save:", err);
  }

  // Determine version: check if document with same name/invoiceId already exists to increment version
  let nextVersion = docData.version || 1;
  try {
    const existing = await getVaultDocuments({ status: "ALL" });
    const matches = existing.filter(
      (d) =>
        (docData.invoiceId && d.invoiceId === docData.invoiceId) ||
        (d.documentName === docData.documentName && d.documentType === docData.documentType)
    );
    if (matches.length > 0) {
      // Find highest version and add 1
      const maxVer = Math.max(...matches.map((m) => m.version));
      nextVersion = maxVer + 1;
    }
  } catch (e) {
    console.warn("[Vault Store] Error determining document version, defaulting to 1:", e);
  }

  const status = docData.status || "ACTIVE";

  if (user) {
    try {
      const payload = {
        user_id: user.id,
        tenant_id: tenantId,
        invoice_id: docData.invoiceId,
        document_name: docData.documentName,
        document_type: docData.documentType,
        storage_path: docData.storagePath,
        public_url: docData.publicUrl,
        file_size: docData.fileSize,
        file_extension: docData.fileExtension,
        version: nextVersion,
        status: status,
        metadata: docData.metadata,
      };

      console.log("[Vault Store] Saving document record to DB:", payload);
      const { data, error } = await (supabase as any)
        .from("document_vault")
        .insert(payload)
        .select()
        .single();

      if (!error && data) {
        console.log(`[Vault Store] DB save successful. Vault ID: ${data.id}, Version: ${data.version}`);
        
        // Log to ERP Audit logs
        await logAudit(
          tenantId,
          "VAULT_DOCUMENT_CREATED",
          "document_vault",
          data.id,
          null,
          { documentName: data.document_name, type: data.document_type, version: data.version }
        );

        return {
          id: data.id,
          userId: data.user_id,
          tenantId: data.tenant_id,
          invoiceId: data.invoice_id,
          documentName: data.document_name,
          documentType: data.document_type as VaultDocumentType,
          storagePath: data.storage_path,
          publicUrl: data.public_url,
          fileSize: Number(data.file_size),
          fileExtension: data.file_extension,
          version: data.version,
          status: data.status as VaultDocumentStatus,
          metadata: data.metadata || {},
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        };
      } else {
        console.warn("[Vault Store] DB insert failed. Falling back to LocalStorage:", error);
      }
    } catch (err) {
      console.warn("[Vault Store] DB exception. Falling back to LocalStorage:", err);
    }
  }

  // LocalStorage Fallback
  console.log("[Vault Store] Writing document metadata copy to LocalStorage...");
  const localDocs = getLocalVaultDocs();
  
  const fallbackDoc: VaultDocument = {
    id: typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `val-${Math.random().toString(36).substring(2, 15)}`,
    userId: user?.id || null,
    tenantId: tenantId,
    invoiceId: docData.invoiceId,
    documentName: docData.documentName,
    documentType: docData.documentType,
    storagePath: docData.storagePath,
    publicUrl: docData.publicUrl,
    fileSize: docData.fileSize,
    fileExtension: docData.fileExtension,
    version: nextVersion,
    status: status,
    metadata: docData.metadata || {},
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  localDocs.push(fallbackDoc);
  saveLocalVaultDocs(localDocs);

  // Log audit
  await logAudit(
    tenantId,
    "VAULT_DOCUMENT_CREATED_LOCAL",
    "document_vault",
    fallbackDoc.id,
    null,
    { documentName: fallbackDoc.documentName, type: fallbackDoc.documentType, version: fallbackDoc.version }
  ).catch(() => {});

  return fallbackDoc;
}

/** Update document status (Archive/Restore) */
export async function updateDocumentStatus(
  docId: string,
  status: VaultDocumentStatus
): Promise<boolean> {
  const tenantId = await getTenantId();
  try {
    const { data: userData } = await supabase.auth.getUser();
    if (userData?.user) {
      const { error } = await (supabase as any)
        .from("document_vault")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", docId);

      if (!error) {
        console.log(`[Vault Store] Document ${docId} updated status to ${status} in DB.`);
        
        await logAudit(
          tenantId,
          status === "ARCHIVED" ? "VAULT_DOCUMENT_ARCHIVED" : "VAULT_DOCUMENT_RESTORED",
          "document_vault",
          docId
        );
        return true;
      }
    }
  } catch (err) {
    console.warn("[Vault Store] Error updating doc status in DB, trying LocalStorage:", err);
  }

  // LocalStorage Fallback
  const localDocs = getLocalVaultDocs();
  const idx = localDocs.findIndex((d) => d.id === docId);
  if (idx !== -1) {
    localDocs[idx].status = status;
    localDocs[idx].updatedAt = new Date().toISOString();
    saveLocalVaultDocs(localDocs);
    console.log(`[Vault Store] Document ${docId} updated status to ${status} in LocalStorage.`);
    
    await logAudit(
      tenantId,
      status === "ARCHIVED" ? "VAULT_DOCUMENT_ARCHIVED_LOCAL" : "VAULT_DOCUMENT_RESTORED_LOCAL",
      "document_vault",
      docId
    ).catch(() => {});
    return true;
  }

  return false;
}

/** Create a Temporary Signed URL for secure download/preview from a private bucket */
export async function getDocumentDownloadUrl(storagePath: string): Promise<string> {
  try {
    // If it's a local base64 fallback or object URL, return directly
    if (storagePath.startsWith("data:") || storagePath.startsWith("blob:") || storagePath.startsWith("http")) {
      return storagePath;
    }

    console.log(`[Vault Storage] Generating signed read URL for path: ${storagePath}`);
    const { data, error } = await supabase.storage
      .from("invoice-vault")
      .createSignedUrl(storagePath, 300); // 5 minutes validity

    if (error) {
      throw error;
    }

    return data.signedUrl;
  } catch (err) {
    console.warn("[Vault Storage] Failed to get signed URL, returning fallback public URL:", err);
    // Construct public URL fallback path
    const { data } = supabase.storage.from("invoice-vault").getPublicUrl(storagePath);
    return data?.publicUrl || storagePath;
  }
}

/** Track download / print audits */
export async function auditVaultAction(docId: string, action: "VIEW" | "DOWNLOAD" | "PRINT" | "SHARE") {
  const tenantId = await getTenantId();
  try {
    await logAudit(
      tenantId,
      `VAULT_DOCUMENT_${action}`,
      "document_vault",
      docId
    );
  } catch (e) {
    console.warn("[Vault Store] Failed to audit action:", action, e);
  }
}

/** Delete document permanently */
export async function deleteDocumentPermanently(docId: string, storagePath: string): Promise<boolean> {
  const tenantId = await getTenantId();
  try {
    const { data: userData } = await supabase.auth.getUser();
    if (userData?.user) {
      // 1. Delete from storage bucket
      try {
        await supabase.storage.from("invoice-vault").remove([storagePath]);
      } catch (err) {
        console.warn("[Vault Store] Storage file deletion failed or file not found:", err);
      }

      // 2. Delete from DB
      const { error } = await (supabase as any)
        .from("document_vault")
        .delete()
        .eq("id", docId);

      if (!error) {
        console.log(`[Vault Store] Document ${docId} deleted permanently from DB.`);
        await logAudit(tenantId, "VAULT_DOCUMENT_DELETED_PERMANENTLY", "document_vault", docId);
        return true;
      }
    }
  } catch (err) {
    console.warn("[Vault Store] Error permanently deleting doc in DB, trying LocalStorage:", err);
  }

  // LocalStorage Fallback
  const localDocs = getLocalVaultDocs();
  const filtered = localDocs.filter((d) => d.id !== docId);
  if (localDocs.length !== filtered.length) {
    saveLocalVaultDocs(filtered);
    console.log(`[Vault Store] Document ${docId} deleted permanently from LocalStorage.`);
    await logAudit(tenantId, "VAULT_DOCUMENT_DELETED_PERMANENTLY_LOCAL", "document_vault", docId).catch(() => {});
    return true;
  }

  return false;
}
