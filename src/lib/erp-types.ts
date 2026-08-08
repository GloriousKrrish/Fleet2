// ============================================================
// FLEET ERP – TYPE DEFINITIONS
// Isolated from existing invoice-store.ts and billing types
// ============================================================

// ─── Enums ──────────────────────────────────────────────────

export type VehicleStatus = "ACTIVE" | "IN_TRIP" | "SERVICE" | "BLOCKED" | "EXPIRED_DOCUMENTS";
export type DriverStatus = "ACTIVE" | "ON_TRIP" | "ON_LEAVE" | "BLOCKED";
export type ERPTripStatus = "PLANNED" | "RUNNING" | "COMPLETED" | "SETTLED";
export type ExpenseCategory =
  | "FUEL"
  | "REPAIR"
  | "FOOD"
  | "HOTEL"
  | "DRIVER_ADVANCE"
  | "PARKING"
  | "TOLL"
  | "EMERGENCY";
export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";
export type VendorType =
  | "MECHANIC"
  | "FUEL_STATION"
  | "TYRE_VENDOR"
  | "REPAIR_SHOP"
  | "PARTS_SUPPLIER";
export type NotifType =
  | "INSURANCE_EXPIRY"
  | "PERMIT_EXPIRY"
  | "TRIP_COMPLETION"
  | "EXPENSE_PENDING"
  | "INVOICE_OVERDUE"
  | "DOCUMENT_EXPIRY";

// ─── Vehicle ────────────────────────────────────────────────

export interface Vehicle {
  id: string;
  tenant_id: string;
  vehicle_id: string;
  registration_number: string;
  vehicle_type: string;
  capacity_tons: number;
  owner_type: "OWNED" | "LEASED" | "HIRED";
  insurance_status: string;
  insurance_expiry?: string | null;
  permit_status: string;
  permit_expiry?: string | null;
  fitness_expiry?: string | null;
  rc_document_url?: string | null;
  insurance_doc_url?: string | null;
  status: VehicleStatus;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

// ─── Driver ─────────────────────────────────────────────────

export interface Driver {
  id: string;
  tenant_id: string;
  driver_id: string;
  full_name: string;
  license_number: string;
  license_expiry?: string | null;
  phone?: string | null;
  emergency_contact?: string | null;
  address?: string | null;
  advance_balance: number;
  status: DriverStatus;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

// ─── ERP Trip ───────────────────────────────────────────────

export interface ERPTrip {
  id: string;
  tenant_id: string;
  trip_ref: string;
  vehicle_id?: string | null;
  driver_id?: string | null;
  billing_trip_id?: string | null;
  source: string;
  destination: string;
  customer: string;
  start_date?: string | null;
  end_date?: string | null;
  distance_km: number;
  estimated_cost: number;
  actual_cost: number;
  status: ERPTripStatus;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

// ─── Vendor ─────────────────────────────────────────────────

export interface Vendor {
  id: string;
  tenant_id: string;
  vendor_name: string;
  vendor_type: VendorType;
  contact_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  rating: number;
  total_spend: number;
  invoice_count: number;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

// ─── Expense ─────────────────────────────────────────────────

export interface Expense {
  id: string;
  tenant_id: string;
  erp_trip_id?: string | null;
  vehicle_id?: string | null;
  vendor_id?: string | null;
  category: ExpenseCategory;
  amount: number;
  description?: string | null;
  receipt_url?: string | null;
  expense_date: string;
  approval_status: ApprovalStatus;
  approved_by?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

// ─── Audit Log ───────────────────────────────────────────────

export interface AuditLog {
  id: string;
  tenant_id: string;
  user_id?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  old_value?: Record<string, unknown> | null;
  new_value?: Record<string, unknown> | null;
  created_at: string;
}

// ─── Notification ────────────────────────────────────────────

export interface ERPNotification {
  id: string;
  tenant_id: string;
  user_id?: string | null;
  type: NotifType;
  title: string;
  message: string;
  entity_type?: string | null;
  entity_id?: string | null;
  is_read: boolean;
  created_at: string;
}

// ─── Feature Flags ───────────────────────────────────────────

export const ERP_FLAGS = {
  VEHICLE_MANAGEMENT: "erp_vehicle_management",
  DRIVER_MANAGEMENT: "erp_driver_management",
  TRIP_MANAGEMENT: "erp_trip_management",
  EXPENSE_ENGINE: "erp_expense_engine",
  VENDOR_MANAGEMENT: "erp_vendor_management",
  AUDIT_LOGS: "erp_audit_logs",
  NOTIFICATIONS: "erp_notifications",
} as const;

export type ERPFlagKey = (typeof ERP_FLAGS)[keyof typeof ERP_FLAGS];

export interface FeatureFlag {
  id: string;
  tenant_id: string;
  flag_key: ERPFlagKey;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

// ─── ERP Store State ─────────────────────────────────────────

export interface ERPState {
  flags: Partial<Record<ERPFlagKey, boolean>>;
  vehicles: Vehicle[];
  drivers: Driver[];
  erpTrips: ERPTrip[];
  vendors: Vendor[];
  expenses: Expense[];
  auditLogs: AuditLog[];
  notifications: ERPNotification[];
  loading: boolean;
  error: string | null;
}

// ─── Form shapes ─────────────────────────────────────────────

export interface VehicleFormData {
  vehicle_id: string;
  registration_number: string;
  vehicle_type: string;
  capacity_tons: number;
  owner_type: "OWNED" | "LEASED" | "HIRED";
  insurance_expiry: string;
  permit_expiry: string;
  fitness_expiry: string;
  status: VehicleStatus;
  notes: string;
}

export interface DriverFormData {
  driver_id: string;
  full_name: string;
  license_number: string;
  license_expiry: string;
  phone: string;
  emergency_contact: string;
  address: string;
  advance_balance: number;
  status: DriverStatus;
  notes: string;
}

export interface ERPTripFormData {
  trip_ref: string;
  vehicle_id: string;
  driver_id: string;
  source: string;
  destination: string;
  customer: string;
  start_date: string;
  end_date: string;
  distance_km: number;
  estimated_cost: number;
  actual_cost: number;
  status: ERPTripStatus;
  notes: string;
}

export interface ExpenseFormData {
  erp_trip_id: string;
  vehicle_id: string;
  vendor_id: string;
  category: ExpenseCategory;
  amount: number;
  description: string;
  expense_date: string;
  notes: string;
}

export interface VendorFormData {
  vendor_name: string;
  vendor_type: VendorType;
  contact_name: string;
  phone: string;
  email: string;
  address: string;
  rating: number;
  notes: string;
}
