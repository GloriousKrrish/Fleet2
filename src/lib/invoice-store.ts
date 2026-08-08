/**
 * Invoice Store — Permanent PostgreSQL database CRUD for invoice archive + versioning.
 */

import { supabase } from "@/integrations/supabase/client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface LockedFields {
  invoiceNumber: string;
  client: string;
  route: string;
  truck: string;
  tons: number;
  freight: number;
  gst: number;
  total: number;
  status: string;
}

export interface EditableFields {
  invoiceDate: string;
  dueDate: string;
  paymentTerms: string;
  companyName: string;
  companyAddress: string;
  companyContact: string;
  companyGSTIN: string;
  companyPAN: string;
  companyLicense: string;
  companyFleetId: string;
  billToCompany: string;
  billToContact: string;
  billToAddress: string;
  billToGST: string;
  billToPAN: string;
  billToEmail: string;
  billToPhone: string;
  billToPO: string;
  pickupHub: string;
  deliveryHub: string;
  routeZone: string;
  destState: string;
  branchCode: string;
  gpsControl: string;
  bankName: string;
  bankAccount: string;
  bankIFSC: string;
  bankUPI: string;
  settlementRef: string;
  notes: string;
  termsAndConditions: string;
  footerText: string;
  remarks: string;
  // Branding / assets (stored as data URLs or simple strings)
  logoDataUrl: string; // image data URL or public storage URL for company logo
  logoWidth: string; // e.g. "120" (px) or percent as string
  logoPosition: string; // left | center | right
  stampDataUrl: string; // image data URL or public storage URL for company stamp
  stampSize: string; // e.g. "120" (px)
  stampRotate: string; // degrees as string
  stampPosition: string; // bottom-left | bottom-right | footer
  watermarkDataUrl: string;
  watermarkOpacity: string; // 0-1 as string
  signatureDataUrl: string;
  brandingTemplateName: string;
}

export interface StoredInvoice {
  id: string;
  tripId: string;
  invoiceNumber: string;
  version: number;
  createdAt: string;
  lastEditedAt: string;
  lockedFields: LockedFields;
  editableFields: EditableFields;
}

// ---------------------------------------------------------------------------
// Default editable field values
// ---------------------------------------------------------------------------

export function defaultEditableFields(): EditableFields {
  const today = new Date();
  const due = new Date(today);
  due.setDate(due.getDate() + 30);

  return {
    invoiceDate: today.toISOString().slice(0, 10),
    dueDate: due.toISOString().slice(0, 10),
    paymentTerms: "Net 30 Days",
    companyName: "NexusFleet Solutions Pvt. Ltd.",
    companyAddress:
      "Corporate HQ: Suite 850, Logistics Tech Park, Sector V, Salt Lake, Kolkata, WB, 700091",
    companyContact: "Phone: +91 33 4012 8899 | Email: corporate@nexusfleet.erp",
    companyGSTIN: "19AACN8573R1Z0",
    companyPAN: "AACN8573R",
    companyLicense: "Lic No: TR-99402/2022",
    companyFleetId: "NX-FLT-7500",
    billToCompany: "",
    billToContact: "",
    billToAddress: "",
    billToGST: "",
    billToPAN: "",
    billToEmail: "",
    billToPhone: "",
    billToPO: "",
    pickupHub: "",
    deliveryHub: "",
    routeZone: "",
    destState: "",
    branchCode: "",
    gpsControl: "GeoTrack-Locked (Route-Enforced)",
    bankName: "State Bank of India / Nexus Fleet Solutions",
    bankAccount: "4092110495821 / SBIN0001042",
    bankIFSC: "SBIN0001042",
    bankUPI: "nexusfleet@sbi / RTGS-IMPS-NEFT enabled",
    settlementRef: "",
    notes: "",
    termsAndConditions:
      "We hereby declare that this invoice shows the actual price of the logistics or freight service described and that all particulars and details specified are true, valid, and fully verified. Classification of services falls strictly under Transport Services Group (SAC 9965).\nIn accordance with transport contract guidelines, balances left outstanding past 30 days due date automatically accrue interest metrics at 18% per annum computed daily from day 31 onwards until receipt of final funds settlement.",
    footerText: "Powered by Fleet ERP Premium v4.12 • Confidential & Proprietary Document",
    remarks: "",
    // Branding defaults
    logoDataUrl: "",
    logoWidth: "140",
    logoPosition: "left",
    stampDataUrl: "",
    stampSize: "140",
    stampRotate: "0",
    stampPosition: "footer",
    watermarkDataUrl: "",
    watermarkOpacity: "0.06",
    signatureDataUrl: "",
    brandingTemplateName: "",
  };
}

// ---------------------------------------------------------------------------
// CRUD operations (Supabase Backed with LocalStorage Fallback)
// ---------------------------------------------------------------------------

const LOCAL_STORAGE_KEY = "fleetflux_local_invoices";

function getLocalInvoices(): StoredInvoice[] {
  if (typeof window === "undefined") return [];
  try {
    const data = localStorage.getItem(LOCAL_STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    console.error("[Local Invoice Store] Failed to read from LocalStorage:", e);
    return [];
  }
}

function saveLocalInvoices(invoices: StoredInvoice[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(invoices));
  } catch (e) {
    console.error("[Local Invoice Store] Failed to write to LocalStorage:", e);
  }
}

/** Get all invoices (all versions), newest first. */
export async function getAllInvoices(): Promise<StoredInvoice[]> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      console.warn("[Invoice Store] getAllInvoices called but no user session exists.");
      return getLocalInvoices();
    }

    console.log(`[Invoice Store] Querying all invoices for user: ${user.id} from DB...`);
    const { data, error } = await (supabase as any)
      .from("erp_invoices")
      .select("*")
      .eq("created_by", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.warn(
        "[Invoice Store] Error fetching all invoices from DB, falling back to LocalStorage:",
        error,
      );
      return getLocalInvoices();
    }

    console.log(`[Invoice Store] Retrieved invoices count for user ${user.id}:`, data?.length || 0);

    return (data || []).map((row: any) => ({
      id: row.id,
      tripId: row.trip_id,
      invoiceNumber: row.invoice_number,
      version: row.version,
      createdAt: row.created_at,
      lastEditedAt: row.last_edited_at,
      lockedFields: row.locked_fields as LockedFields,
      editableFields: row.editable_fields as EditableFields,
    }));
  } catch (err) {
    console.warn(
      "[Invoice Store] Failed to query all invoices due to exception, falling back to LocalStorage:",
      err,
    );
    return getLocalInvoices();
  }
}

/** Get all invoices for a specific trip, sorted by version ascending. */
export async function getInvoicesForTrip(tripId: string): Promise<StoredInvoice[]> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      console.warn("[Invoice Store] getInvoicesForTrip called but no user session exists.");
      return getLocalInvoices().filter((inv) => inv.tripId === tripId);
    }

    console.log(`[Invoice Store] Querying invoices for trip: ${tripId}, user: ${user.id}`);
    const { data, error } = await (supabase as any)
      .from("erp_invoices")
      .select("*")
      .eq("trip_id", tripId)
      .eq("created_by", user.id)
      .order("version", { ascending: true });

    if (error) {
      console.warn(
        `[Invoice Store] Error fetching invoices for trip ${tripId} from DB, falling back to LocalStorage:`,
        error,
      );
      return getLocalInvoices().filter((inv) => inv.tripId === tripId);
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      tripId: row.trip_id,
      invoiceNumber: row.invoice_number,
      version: row.version,
      createdAt: row.created_at,
      lastEditedAt: row.last_edited_at,
      lockedFields: row.locked_fields as LockedFields,
      editableFields: row.editable_fields as EditableFields,
    }));
  } catch (err) {
    console.warn(
      `[Invoice Store] Failed to query invoices for trip ${tripId} due to exception, falling back to LocalStorage:`,
      err,
    );
    return getLocalInvoices().filter((inv) => inv.tripId === tripId);
  }
}

/** Get the latest version of an invoice for a trip (or null). */
export async function getLatestInvoiceForTrip(tripId: string): Promise<StoredInvoice | null> {
  const versions = await getInvoicesForTrip(tripId);
  return versions.length > 0 ? versions[versions.length - 1] : null;
}

/** Get a single invoice by its unique id. */
export async function getInvoiceById(id: string): Promise<StoredInvoice | null> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      console.warn("[Invoice Store] getInvoiceById called but no user session exists.");
      return getLocalInvoices().find((inv) => inv.id === id) || null;
    }

    console.log(`[Invoice Store] Querying invoice by ID: ${id}, user: ${user.id}`);
    const { data, error } = await (supabase as any)
      .from("erp_invoices")
      .select("*")
      .eq("id", id)
      .eq("created_by", user.id)
      .maybeSingle();

    if (error) {
      console.warn(
        `[Invoice Store] Error fetching invoice ID ${id} from DB, falling back to LocalStorage:`,
        error,
      );
      return getLocalInvoices().find((inv) => inv.id === id) || null;
    }

    if (!data) return null;

    return {
      id: data.id,
      tripId: data.trip_id,
      invoiceNumber: data.invoice_number,
      version: data.version,
      createdAt: data.created_at,
      lastEditedAt: data.last_edited_at,
      lockedFields: data.locked_fields as LockedFields,
      editableFields: data.editable_fields as EditableFields,
    };
  } catch (err) {
    console.warn(
      `[Invoice Store] Failed to query invoice by ID ${id} due to exception, falling back to LocalStorage:`,
      err,
    );
    return getLocalInvoices().find((inv) => inv.id === id) || null;
  }
}

/** Create a brand-new invoice (version 1) for a trip. */
export async function createInvoice(
  tripId: string,
  lockedFields: LockedFields,
  editableFields: EditableFields,
): Promise<StoredInvoice> {
  let user: any = null;
  let tenantId = "";

  try {
    const { data: userData } = await supabase.auth.getUser();
    user = userData.user;
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("tenant_id")
        .eq("id", user.id)
        .maybeSingle();
      tenantId = profile?.tenant_id || user.id;
    }
  } catch (err) {
    console.warn("[Invoice Store] Error resolving user profile metadata:", err);
  }

  if (user) {
    try {
      const existing = await getInvoicesForTrip(tripId);
      const version = existing.length > 0 ? existing[existing.length - 1].version + 1 : 1;

      const payload = {
        tenant_id: tenantId,
        created_by: user.id,
        trip_id: tripId,
        invoice_number: lockedFields.invoiceNumber,
        version,
        locked_fields: lockedFields,
        editable_fields: editableFields,
      };

      console.log(
        `[Invoice Store] Inserting new invoice version for user ${user.id} in DB:`,
        payload,
      );
      const { data, error } = await (supabase as any)
        .from("erp_invoices")
        .insert(payload)
        .select()
        .single();

      if (!error && data) {
        console.log(
          `[Invoice Store] Successfully created invoice v${data.version} for trip ${tripId} in DB`,
        );
        return {
          id: data.id,
          tripId: data.trip_id,
          invoiceNumber: data.invoice_number,
          version: data.version,
          createdAt: data.created_at,
          lastEditedAt: data.last_edited_at,
          lockedFields: data.locked_fields as LockedFields,
          editableFields: data.editable_fields as EditableFields,
        };
      } else {
        console.warn("[Invoice Store] DB insert failed, falling back to LocalStorage:", error);
      }
    } catch (err) {
      console.warn("[Invoice Store] DB insert exception, falling back to LocalStorage:", err);
    }
  }

  // Fallback to local storage
  console.log("[Invoice Store] Saving invoice copy to LocalStorage...");
  const localInvoices = getLocalInvoices();
  const tripInvoices = localInvoices.filter((inv) => inv.tripId === tripId);
  const version = tripInvoices.length > 0 ? tripInvoices[tripInvoices.length - 1].version + 1 : 1;

  const newInvoice: StoredInvoice = {
    id:
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : Math.random().toString(36).substring(2, 15),
    tripId,
    invoiceNumber: lockedFields.invoiceNumber,
    version,
    createdAt: new Date().toISOString(),
    lastEditedAt: new Date().toISOString(),
    lockedFields,
    editableFields,
  };

  localInvoices.push(newInvoice);
  saveLocalInvoices(localInvoices);
  return newInvoice;
}

/** Save editable fields for an existing invoice (creates a NEW version). */
export async function saveNewVersion(
  tripId: string,
  lockedFields: LockedFields,
  editableFields: EditableFields,
): Promise<StoredInvoice> {
  return createInvoice(tripId, lockedFields, editableFields);
}

/** Update editable fields on an existing invoice in-place (same version). */
export async function updateEditableFields(
  invoiceId: string,
  editableFields: Partial<EditableFields>,
): Promise<StoredInvoice | null> {
  let user: any = null;
  try {
    const { data: userData } = await supabase.auth.getUser();
    user = userData.user;
  } catch (err) {
    console.warn("[Invoice Store] Error resolving user session during updateEditableFields:", err);
  }

  if (user) {
    try {
      const source = await getInvoiceById(invoiceId);
      if (source) {
        const updatedFields = { ...source.editableFields, ...editableFields };

        console.log(
          `[Invoice Store] In-place updating invoice ID: ${invoiceId}, user: ${user.id} in DB`,
        );
        const { data, error } = await (supabase as any)
          .from("erp_invoices")
          .update({ editable_fields: updatedFields })
          .eq("id", invoiceId)
          .eq("created_by", user.id)
          .select()
          .single();

        if (!error && data) {
          console.log(
            `[Invoice Store] Successfully updated invoice ID: ${invoiceId} in-place in DB`,
          );
          return {
            id: data.id,
            tripId: data.trip_id,
            invoiceNumber: data.invoice_number,
            version: data.version,
            createdAt: data.created_at,
            lastEditedAt: data.last_edited_at,
            lockedFields: data.locked_fields as LockedFields,
            editableFields: data.editable_fields as EditableFields,
          };
        } else {
          console.warn("[Invoice Store] DB update failed, falling back to LocalStorage:", error);
        }
      }
    } catch (err) {
      console.warn("[Invoice Store] DB update exception, falling back to LocalStorage:", err);
    }
  }

  // Fallback update
  console.log("[Invoice Store] Updating invoice copy in LocalStorage...");
  const localInvoices = getLocalInvoices();
  const index = localInvoices.findIndex((inv) => inv.id === invoiceId);
  if (index !== -1) {
    const updatedInvoice = {
      ...localInvoices[index],
      lastEditedAt: new Date().toISOString(),
      editableFields: {
        ...localInvoices[index].editableFields,
        ...editableFields,
      },
    };
    localInvoices[index] = updatedInvoice;
    saveLocalInvoices(localInvoices);
    return updatedInvoice;
  }

  return null;
}

/** Duplicate an invoice (creates new version with same editable data). */
export async function duplicateInvoice(invoiceId: string): Promise<StoredInvoice | null> {
  const source = await getInvoiceById(invoiceId);
  if (!source) return null;
  return createInvoice(source.tripId, source.lockedFields, source.editableFields);
}
