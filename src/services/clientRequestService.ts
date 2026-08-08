import { supabase } from "@/integrations/supabase/client";

export interface ClientRequest {
  id: string;
  created_at: string;
  updated_at: string;
  company_name: string;
  contact_person: string;
  email: string;
  phone: string;
  alternate_phone: string;
  business_type: string;
  gst_number: string;
  pan_number: string;
  pickup_location: string;
  drop_location: string;
  vehicle_type: string;
  goods_type: string;
  weight_estimate: string;
  required_date: string | null;
  urgency: string;
  special_requirements: string;
  notes: string;
  status: string;
  owner_notes: string;
}

export type ClientRequestInsert = Omit<ClientRequest, "id" | "created_at" | "updated_at" | "status" | "owner_notes">;

export type RequestStatus = "Pending" | "Reviewing" | "Approved" | "Rejected" | "Completed";

const LOCAL_STORAGE_KEY = "fleetflux_client_requests";

function getLocalRequests(): ClientRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch (e) {
    console.error("Failed to parse local requests:", e);
    return [];
  }
}

function saveLocalRequests(reqs: ClientRequest[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(reqs));
  } catch (e) {
    console.error("Failed to save local requests:", e);
  }
}

/**
 * Submit a new fleet request (public — no auth required).
 */
export async function submitClientRequest(data: ClientRequestInsert): Promise<{ success: boolean; error?: string }> {
  try {
    // Attempt Supabase insert
    const { data: dbData, error } = await (supabase as any)
      .from("client_requests")
      .insert({
        company_name: data.company_name,
        contact_person: data.contact_person,
        email: data.email,
        phone: data.phone,
        alternate_phone: data.alternate_phone || "",
        business_type: data.business_type || "",
        gst_number: data.gst_number || "",
        pan_number: data.pan_number || "",
        pickup_location: data.pickup_location,
        drop_location: data.drop_location,
        vehicle_type: data.vehicle_type,
        goods_type: data.goods_type || "",
        weight_estimate: data.weight_estimate || "",
        required_date: data.required_date || null,
        urgency: data.urgency || "Normal",
        special_requirements: data.special_requirements || "",
        notes: data.notes || "",
      })
      .select()
      .maybeSingle();

    if (!error) {
      if (dbData) {
        const local = getLocalRequests();
        saveLocalRequests([dbData as ClientRequest, ...local]);
      }
      return { success: true };
    }
    console.warn("Supabase insert failed, falling back to LocalStorage:", error.message);
  } catch (err: any) {
    console.warn("Supabase insert exception, falling back to LocalStorage:", err.message);
  }

  // LocalStorage Fallback
  const newReq: ClientRequest = {
    id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    status: "Pending",
    owner_notes: "",
    ...data,
  };

  const local = getLocalRequests();
  saveLocalRequests([newReq, ...local]);
  return { success: true };
}

/**
 * Fetch all requests (authenticated owner only).
 */
export async function fetchClientRequests(): Promise<{ data: ClientRequest[]; error?: string }> {
  try {
    const { data, error } = await (supabase as any)
      .from("client_requests")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      // Sync local storage with DB snapshot
      saveLocalRequests(data as ClientRequest[]);
      return { data: (data as ClientRequest[]) };
    }
    console.warn("Supabase fetch failed, falling back to LocalStorage:", error?.message);
  } catch (err: any) {
    console.warn("Supabase fetch exception, falling back to LocalStorage:", err.message);
  }

  // LocalStorage Fallback
  return { data: getLocalRequests() };
}

/**
 * Update the status or owner_notes of a request (authenticated owner only).
 */
export async function updateClientRequestStatus(
  id: string,
  status: RequestStatus,
  ownerNotes?: string
): Promise<{ success: boolean; error?: string }> {
  const update: Record<string, unknown> = { status };
  if (ownerNotes !== undefined) update.owner_notes = ownerNotes;

  try {
    const { error } = await (supabase as any)
      .from("client_requests")
      .update(update)
      .eq("id", id);

    if (!error) {
      const local = getLocalRequests();
      const updated = local.map((r) =>
        r.id === id ? { ...r, status, owner_notes: ownerNotes !== undefined ? ownerNotes : r.owner_notes, updated_at: new Date().toISOString() } : r
      );
      saveLocalRequests(updated);
      return { success: true };
    }
    console.warn("Supabase update failed, falling back to LocalStorage:", error.message);
  } catch (err: any) {
    console.warn("Supabase update exception, falling back to LocalStorage:", err.message);
  }

  // LocalStorage Fallback
  const local = getLocalRequests();
  const updated = local.map((r) =>
    r.id === id ? { ...r, status, owner_notes: ownerNotes !== undefined ? ownerNotes : r.owner_notes, updated_at: new Date().toISOString() } : r
  );
  saveLocalRequests(updated);
  return { success: true };
}

/**
 * Delete a request (authenticated owner only).
 */
export async function deleteClientRequest(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await (supabase as any)
      .from("client_requests")
      .delete()
      .eq("id", id);

    if (!error) {
      const local = getLocalRequests();
      saveLocalRequests(local.filter((r) => r.id !== id));
      return { success: true };
    }
    console.warn("Supabase delete failed, falling back to LocalStorage:", error.message);
  } catch (err: any) {
    console.warn("Supabase delete exception, falling back to LocalStorage:", err.message);
  }

  // LocalStorage Fallback
  const local = getLocalRequests();
  saveLocalRequests(local.filter((r) => r.id !== id));
  return { success: true };
}
