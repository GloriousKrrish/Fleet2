// ============================================================
// FLEET ERP — DATA STORE v4 (Recovery & Handshake)
// Schema: feature_key (UNIQUE), enabled (boolean), tenant_id (nullable)
// Added: validateERPConnection(), repairERP(), graceful catch blocks
// Avoids secondary pools — uses shared stable Supabase instance.
// ============================================================

import { supabase as rawSupabase } from "@/integrations/supabase/client";
const supabase = rawSupabase as any;
import { ERP_FLAGS } from "./erp-types";
import type {
  Vehicle,
  Driver,
  ERPTrip,
  Vendor,
  Expense,
  AuditLog,
  ERPNotification,
  VehicleFormData,
  DriverFormData,
  ERPTripFormData,
  ExpenseFormData,
  VendorFormData,
  ERPFlagKey,
} from "./erp-types";

export type ERPAvailability = "available" | "uninitialized" | "error" | "offline";

// ─── Connection Health & Validation ───────────────────────────
export async function validateERPConnection(): Promise<ERPAvailability> {
  if (!supabase) return "offline"; // Failsafe if instance is null

  try {
    // 5-second timeout for the connection probe so it doesn't hang UI
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const { error } = await supabase
      .from("erp_feature_flags")
      .select("id")
      .limit(1)
      .abortSignal(controller.signal);

    clearTimeout(timeoutId);

    if (!error) return "available";

    const code = (error as any).code ?? "";
    const msg = error.message?.toLowerCase() ?? "";

    // Missing table / uninitialized schema
    if (
      code === "42P01" ||
      msg.includes("does not exist") ||
      msg.includes("relation") ||
      msg.includes("not found")
    ) {
      return "uninitialized";
    }

    // Hard connection failures
    if (
      code === "08006" ||
      code === "08001" ||
      msg.includes("connection refused") ||
      msg.includes("timeout") ||
      msg.includes("fetch")
    ) {
      return "offline";
    }

    return "error";
  } catch (err: any) {
    if (
      err.name === "AbortError" ||
      err.message?.includes("fetch") ||
      err.message?.includes("timeout")
    ) {
      return "offline";
    }
    return "error";
  }
}

// ─── Self-Healing Routine ─────────────────────────────────────
export async function repairERP(tenantId?: string): Promise<boolean> {
  try {
    await initializeERP(tenantId);
    return true;
  } catch {
    return false;
  }
}

// ─── Feature Flag Row ─────────────────────────────────────────
export interface FlagRow {
  id: string;
  tenant_id: string | null;
  feature_key: string;
  module_name: string;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

// ─── initializeERP ────────────────────────────────────────────
// Seeds default flags. Safe to call multiple times (ON CONFLICT DO NOTHING in DB).
export async function initializeERP(_tenantId?: string): Promise<void> {
  const defaults = [
    { feature_key: ERP_FLAGS.VEHICLE_MANAGEMENT, module_name: "vehicles" },
    { feature_key: ERP_FLAGS.DRIVER_MANAGEMENT, module_name: "drivers" },
    { feature_key: ERP_FLAGS.TRIP_MANAGEMENT, module_name: "trips" },
    { feature_key: ERP_FLAGS.EXPENSE_ENGINE, module_name: "expenses" },
    { feature_key: ERP_FLAGS.VENDOR_MANAGEMENT, module_name: "vendors" },
    { feature_key: ERP_FLAGS.AUDIT_LOGS, module_name: "audit_logs" },
    { feature_key: ERP_FLAGS.NOTIFICATIONS, module_name: "alerts" },
  ];
  const rows = defaults.map((d) => ({
    ...d,
    enabled: false,
    updated_at: new Date().toISOString(),
  }));

  try {
    await supabase
      .from("erp_feature_flags")
      .upsert(rows, { onConflict: "feature_key", ignoreDuplicates: true })
      .throwOnError();
  } catch (e) {
    // Swallow initialization errors safely to prevent bubbling up and causing hard crashes
    console.warn("[ERP Seed] Warning during initialization:", e);
  }
}

// ─── Get All Flags ────────────────────────────────────────────
export async function getFeatureFlags(): Promise<FlagRow[]> {
  try {
    const { data, error } = await supabase
      .from("erp_feature_flags")
      .select("*")
      .order("feature_key");
    if (error) throw error;
    return (data ?? []) as FlagRow[];
  } catch (e) {
    console.warn("[ERP Flags] Could not fetch flags, defaulting to empty.", e);
    return [];
  }
}

// ─── Toggle Flag ──────────────────────────────────────────────
export async function setFeatureFlag(
  _tenantId: string,
  flagKey: string,
  enabled: boolean,
): Promise<void> {
  const moduleName = flagKey.replace("erp_", "").replace("_management", "").replace("_engine", "");

  const { error } = await supabase.from("erp_feature_flags").upsert(
    {
      feature_key: flagKey,
      module_name: moduleName,
      enabled,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "feature_key" },
  );

  if (error) throw error;
}

// ─── Audit Logger (non-fatal) ─────────────────────────────────
export async function logAudit(
  tenantId: string,
  action: string,
  entityType: string,
  entityId?: string,
  oldValue?: unknown,
  newValue?: unknown,
): Promise<void> {
  try {
    const { data } = await supabase.auth.getUser();
    await supabase.from("erp_audit_logs").insert({
      tenant_id: tenantId,
      user_id: data.user?.id ?? null,
      action,
      entity_type: entityType,
      entity_id: entityId,
      old_value: oldValue as any,
      new_value: newValue as any,
    });
  } catch {
    /* non-fatal */
  }
}

function cleanDates<T extends Record<string, any>>(form: T, keys: string[]): T {
  const cleaned = { ...form } as any;
  for (const key of keys) {
    if (cleaned[key] === "") {
      cleaned[key] = null;
    }
  }
  return cleaned as T;
}

// ─── VEHICLES ─────────────────────────────────────────────────
export async function getVehicles(tenantId: string): Promise<Vehicle[]> {
  const { data, error } = await supabase
    .from("erp_vehicles")
    .select("*")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Vehicle[];
}
export async function createVehicle(tenantId: string, form: VehicleFormData): Promise<Vehicle> {
  const cleaned = cleanDates(form, ["insurance_expiry", "permit_expiry", "fitness_expiry"]);
  const { data, error } = await supabase
    .from("erp_vehicles")
    .insert({ ...cleaned, tenant_id: tenantId })
    .select()
    .single();
  if (error) throw error;
  await logAudit(tenantId, "VEHICLE_CREATED", "vehicle", data.id, null, form);
  return data as Vehicle;
}
export async function updateVehicle(
  tenantId: string,
  id: string,
  form: Partial<VehicleFormData>,
  old?: unknown,
): Promise<Vehicle> {
  const cleaned = cleanDates(form, ["insurance_expiry", "permit_expiry", "fitness_expiry"]);
  const { data, error } = await supabase
    .from("erp_vehicles")
    .update({ ...cleaned, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .select()
    .single();
  if (error) throw error;
  await logAudit(tenantId, "VEHICLE_UPDATED", "vehicle", id, old, form);
  return data as Vehicle;
}
export async function deleteVehicle(tenantId: string, id: string): Promise<void> {
  const { error } = await supabase
    .from("erp_vehicles")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId);
  if (error) throw error;
  await logAudit(tenantId, "VEHICLE_DELETED", "vehicle", id);
}

// ─── DRIVERS ──────────────────────────────────────────────────
export async function getDrivers(tenantId: string): Promise<Driver[]> {
  const { data, error } = await supabase
    .from("erp_drivers")
    .select("*")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Driver[];
}
export async function createDriver(tenantId: string, form: DriverFormData): Promise<Driver> {
  const cleaned = cleanDates(form, ["license_expiry"]);
  const { data, error } = await supabase
    .from("erp_drivers")
    .insert({ ...cleaned, tenant_id: tenantId })
    .select()
    .single();
  if (error) throw error;
  await logAudit(tenantId, "DRIVER_CREATED", "driver", data.id, null, form);
  return data as Driver;
}
export async function updateDriver(
  tenantId: string,
  id: string,
  form: Partial<DriverFormData>,
  old?: unknown,
): Promise<Driver> {
  const cleaned = cleanDates(form, ["license_expiry"]);
  const { data, error } = await supabase
    .from("erp_drivers")
    .update({ ...cleaned, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .select()
    .single();
  if (error) throw error;
  await logAudit(tenantId, "DRIVER_UPDATED", "driver", id, old, form);
  return data as Driver;
}
export async function deleteDriver(tenantId: string, id: string): Promise<void> {
  const { error } = await supabase
    .from("erp_drivers")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId);
  if (error) throw error;
  await logAudit(tenantId, "DRIVER_DELETED", "driver", id);
}

// ─── ERP TRIPS ────────────────────────────────────────────────
export async function getERPTrips(tenantId: string): Promise<ERPTrip[]> {
  const { data, error } = await supabase
    .from("erp_trips")
    .select("*")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as ERPTrip[];
}
export async function createERPTrip(tenantId: string, form: ERPTripFormData): Promise<ERPTrip> {
  const cleaned = cleanDates(form, ["start_date", "end_date"]);
  const { data, error } = await supabase
    .from("erp_trips")
    .insert({ ...cleaned, tenant_id: tenantId })
    .select()
    .single();
  if (error) throw error;
  await logAudit(tenantId, "ERP_TRIP_CREATED", "erp_trip", data.id, null, form);
  return data as ERPTrip;
}
export async function updateERPTrip(
  tenantId: string,
  id: string,
  form: Partial<ERPTripFormData>,
  old?: unknown,
): Promise<ERPTrip> {
  const cleaned = cleanDates(form, ["start_date", "end_date"]);
  const { data, error } = await supabase
    .from("erp_trips")
    .update({ ...cleaned, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .select()
    .single();
  if (error) throw error;
  await logAudit(tenantId, "ERP_TRIP_UPDATED", "erp_trip", id, old, form);
  return data as ERPTrip;
}
export async function deleteERPTrip(tenantId: string, id: string): Promise<void> {
  const { error } = await supabase
    .from("erp_trips")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId);
  if (error) throw error;
  await logAudit(tenantId, "ERP_TRIP_DELETED", "erp_trip", id);
}

// ─── VENDORS ──────────────────────────────────────────────────
export async function getVendors(tenantId: string): Promise<Vendor[]> {
  const { data, error } = await supabase
    .from("erp_vendors")
    .select("*")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("vendor_name");
  if (error) throw error;
  return (data ?? []) as Vendor[];
}
export async function createVendor(tenantId: string, form: VendorFormData): Promise<Vendor> {
  const { data, error } = await supabase
    .from("erp_vendors")
    .insert({ ...form, tenant_id: tenantId })
    .select()
    .single();
  if (error) throw error;
  await logAudit(tenantId, "VENDOR_CREATED", "vendor", data.id, null, form);
  return data as Vendor;
}
export async function updateVendor(
  tenantId: string,
  id: string,
  form: Partial<VendorFormData>,
  old?: unknown,
): Promise<Vendor> {
  const { data, error } = await supabase
    .from("erp_vendors")
    .update({ ...form, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .select()
    .single();
  if (error) throw error;
  await logAudit(tenantId, "VENDOR_UPDATED", "vendor", id, old, form);
  return data as Vendor;
}
export async function deleteVendor(tenantId: string, id: string): Promise<void> {
  const { error } = await supabase
    .from("erp_vendors")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId);
  if (error) throw error;
  await logAudit(tenantId, "VENDOR_DELETED", "vendor", id);
}

// ─── EXPENSES ─────────────────────────────────────────────────
export async function getExpenses(tenantId: string): Promise<Expense[]> {
  const { data, error } = await supabase
    .from("erp_expenses")
    .select("*")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("expense_date", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Expense[];
}
export async function createExpense(tenantId: string, form: ExpenseFormData): Promise<Expense> {
  const cleaned = cleanDates(form, ["expense_date"]);
  const { data, error } = await supabase
    .from("erp_expenses")
    .insert({
      ...cleaned,
      tenant_id: tenantId,
      vendor_id: form.vendor_id || null,
      erp_trip_id: form.erp_trip_id || null,
      vehicle_id: form.vehicle_id || null,
    })
    .select()
    .single();
  if (error) throw error;
  await logAudit(tenantId, "EXPENSE_CREATED", "expense", data.id, null, form);
  return data as Expense;
}
export async function approveExpense(tenantId: string, id: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from("erp_expenses")
    .update({
      approval_status: "APPROVED",
      approved_by: userId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("tenant_id", tenantId);
  if (error) throw error;
  await logAudit(tenantId, "EXPENSE_APPROVED", "expense", id);
}
export async function rejectExpense(tenantId: string, id: string): Promise<void> {
  const { error } = await supabase
    .from("erp_expenses")
    .update({ approval_status: "REJECTED", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId);
  if (error) throw error;
  await logAudit(tenantId, "EXPENSE_REJECTED", "expense", id);
}

// ─── AUDIT LOGS ───────────────────────────────────────────────
export async function getAuditLogs(tenantId: string, limit = 200): Promise<AuditLog[]> {
  const { data, error } = await supabase
    .from("erp_audit_logs")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as AuditLog[];
}

// ─── NOTIFICATIONS ────────────────────────────────────────────
export async function getNotifications(tenantId: string): Promise<ERPNotification[]> {
  const { data, error } = await supabase
    .from("erp_notifications")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as ERPNotification[];
}
export async function markNotificationRead(tenantId: string, id: string): Promise<void> {
  await supabase
    .from("erp_notifications")
    .update({ is_read: true })
    .eq("id", id)
    .eq("tenant_id", tenantId);
}
export async function markAllNotificationsRead(tenantId: string): Promise<void> {
  await supabase
    .from("erp_notifications")
    .update({ is_read: true })
    .eq("tenant_id", tenantId)
    .eq("is_read", false);
}

export async function syncCockpitToERP(tenantId: string, trip: {
  id: string;
  client: string;
  truck: string;
  origin: string;
  destination: string;
  material: string;
  tons: number;
  freight: number;
  tax: number;
  total: number;
  status: string;
  trip_date: string;
}): Promise<void> {
  try {
    console.log("[Productivity Automation] Running sync Cockpit -> ERP for trip:", trip.id);
    
    // 1. Vehicle Sync
    let resolvedVehicleId: string | null = null;
    if (trip.truck && trip.truck !== "AUTO-ASSIGN") {
      const regNum = trip.truck.trim();
      const { data: existingVehicles } = await supabase
        .from("erp_vehicles")
        .select("id")
        .eq("tenant_id", tenantId)
        .ilike("registration_number", regNum)
        .is("deleted_at", null);

      if (existingVehicles && existingVehicles.length > 0) {
        resolvedVehicleId = existingVehicles[0].id;
      } else {
        // Create vehicle
        const newVehicleId = `V-${Math.floor(Math.random() * 9000 + 1000)}`;
        const { data: createdVehicle, error } = await supabase
          .from("erp_vehicles")
          .insert({
            tenant_id: tenantId,
            vehicle_id: newVehicleId,
            registration_number: regNum,
            vehicle_type: "HCV",
            capacity_tons: Number(trip.tons) || 12,
            owner_type: "OWNED",
            status: "ACTIVE",
            insurance_status: "ACTIVE",
            permit_status: "ACTIVE",
          })
          .select()
          .single();
        if (!error && createdVehicle) {
          resolvedVehicleId = createdVehicle.id;
          await logAudit(tenantId, "VEHICLE_CREATED", "vehicle", createdVehicle.id, null, {
            registration_number: regNum,
            source: "Cockpit Sync"
          });
        }
      }
    }

    // 2. Client / Vendor Sync
    let resolvedVendorId: string | null = null;
    if (trip.client && trip.client !== "Unassigned") {
      const clientName = trip.client.trim();
      const { data: existingVendors } = await supabase
        .from("erp_vendors")
        .select("id")
        .eq("tenant_id", tenantId)
        .ilike("vendor_name", clientName)
        .is("deleted_at", null);

      if (existingVendors && existingVendors.length > 0) {
        resolvedVendorId = existingVendors[0].id;
      } else {
        // Create vendor
        const { data: createdVendor, error } = await supabase
          .from("erp_vendors")
          .insert({
            tenant_id: tenantId,
            vendor_name: clientName,
            vendor_type: "REPAIR_SHOP",
            rating: 5,
            total_spend: Number(trip.total) || 0,
            invoice_count: 1,
            notes: "Automatically created from billing cockpit ingestion.",
          })
          .select()
          .single();
        if (!error && createdVendor) {
          resolvedVendorId = createdVendor.id;
          await logAudit(tenantId, "VENDOR_CREATED", "vendor", createdVendor.id, null, {
            vendor_name: clientName,
            source: "Cockpit Sync"
          });
        }
      }
    }

    // 3. Trip Sync
    const { data: existingTrips } = await supabase
      .from("erp_trips")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("billing_trip_id", trip.id)
      .is("deleted_at", null);

    const tripStatusMap: Record<string, any> = {
      PAID: "COMPLETED",
      PENDING: "RUNNING",
      OVERDUE: "RUNNING",
    };
    const erpStatus = tripStatusMap[trip.status] || "PLANNED";

    const erpTripPayload = {
      tenant_id: tenantId,
      trip_ref: `FN-${trip.id.slice(0, 6).toUpperCase()}`,
      billing_trip_id: trip.id,
      vehicle_id: resolvedVehicleId,
      driver_id: null,
      source: trip.origin || "Origin",
      destination: trip.destination || "Destination",
      customer: trip.client || "Unassigned",
      start_date: trip.trip_date || new Date().toISOString().slice(0, 10),
      end_date: trip.status === "PAID" ? new Date().toISOString().slice(0, 10) : null,
      distance_km: 150,
      estimated_cost: Number(trip.freight) || 0,
      actual_cost: Number(trip.freight) || 0,
      status: erpStatus,
      notes: `Automatically synchronized from Cockpit Trip. Material: ${trip.material || "General freight"}`,
    };

    if (existingTrips && existingTrips.length > 0) {
      // Update existing
      const existingTripId = existingTrips[0].id;
      const { error } = await supabase
        .from("erp_trips")
        .update({
          ...erpTripPayload,
          updated_at: new Date().toISOString()
        })
        .eq("id", existingTripId);
      if (!error) {
        await logAudit(tenantId, "ERP_TRIP_UPDATED", "erp_trip", existingTripId);
      }
    } else {
      // Create new
      const { data: createdTrip, error } = await supabase
        .from("erp_trips")
        .insert(erpTripPayload)
        .select()
        .single();
      if (!error && createdTrip) {
        await logAudit(tenantId, "ERP_TRIP_CREATED", "erp_trip", createdTrip.id);
      }
    }

  } catch (err) {
    console.error("[Productivity Automation] Failed to sync cockpit trip to ERP:", err);
  }
}
