// ============================================================
// EXPENSE ENGINE MODULE
// ============================================================

import { useState, useEffect, useCallback } from "react";
import type {
  Expense,
  ExpenseFormData,
  ExpenseCategory,
  Vehicle,
  ERPTrip,
  Vendor,
} from "@/lib/erp-types";
import {
  getExpenses,
  createExpense,
  approveExpense,
  rejectExpense,
  getVehicles,
  getERPTrips,
  getVendors,
} from "@/lib/erp-store";
import { supabase } from "@/integrations/supabase/client";
import {
  ERPBadge,
  ERPAlert,
  ERPModuleHeader,
  ERPTable,
  ERPModal,
  ERPField,
  ERPInput,
  ERPSelect,
  ERPTextarea,
  ERPButton,
  ERPEmpty,
  ERPSkeleton,
  formatDate,
  formatINR,
} from "./erp-ui";

const CATEGORIES: ExpenseCategory[] = [
  "FUEL",
  "REPAIR",
  "FOOD",
  "HOTEL",
  "DRIVER_ADVANCE",
  "PARKING",
  "TOLL",
  "EMERGENCY",
];

const CATEGORY_ICONS: Record<ExpenseCategory, string> = {
  FUEL: "⛽",
  REPAIR: "🔧",
  FOOD: "🍱",
  HOTEL: "🏨",
  DRIVER_ADVANCE: "💰",
  PARKING: "🅿️",
  TOLL: "🛣️",
  EMERGENCY: "🚨",
};

const emptyForm = (): ExpenseFormData => ({
  erp_trip_id: "",
  vehicle_id: "",
  vendor_id: "",
  category: "FUEL",
  amount: 0,
  description: "",
  expense_date: new Date().toISOString().split("T")[0],
  notes: "",
});

export function ExpenseEngine({ tenantId }: { tenantId: string }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [trips, setTrips] = useState<ERPTrip[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<ExpenseFormData>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [filterCat, setFilterCat] = useState<ExpenseCategory | "ALL">("ALL");
  const [userId, setUserId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [e, t, v, vend] = await Promise.all([
        getExpenses(tenantId),
        getERPTrips(tenantId),
        getVehicles(tenantId),
        getVendors(tenantId),
      ]);
      setExpenses(e);
      setTrips(t);
      setVehicles(v);
      setVendors(vend);
      const { data } = await supabase.auth.getUser();
      setUserId(data.user?.id ?? null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async () => {
    if (!form.category || form.amount <= 0) {
      setError("Category and Amount are required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createExpense(tenantId, form);
      setShowModal(false);
      setForm(emptyForm());
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (id: string) => {
    if (!userId) return;
    try {
      await approveExpense(tenantId, id, userId);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleReject = async (id: string) => {
    try {
      await rejectExpense(tenantId, id);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const filtered =
    filterCat === "ALL" ? expenses : expenses.filter((e) => e.category === filterCat);

  const pending = expenses.filter((e) => e.approval_status === "PENDING");
  const totalAmount = expenses.reduce((s, e) => s + e.amount, 0);

  const tripMap = Object.fromEntries(trips.map((t) => [t.id, t.trip_ref]));
  const vehicleMap = Object.fromEntries(vehicles.map((v) => [v.id, v.registration_number]));
  const vendorMap = Object.fromEntries(vendors.map((v) => [v.id, v.vendor_name]));

  return (
    <div>
      <ERPModuleHeader
        title="💳 Expense Engine"
        subtitle={`${expenses.length} expenses • Total: ${formatINR(totalAmount)}`}
        actions={
          <div className="flex items-center gap-2">
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value as any)}
              className="bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white"
              style={{ background: "#0d1117" }}
            >
              <option value="ALL">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_ICONS[c]} {c}
                </option>
              ))}
            </select>
            <ERPButton
              onClick={() => {
                setForm(emptyForm());
                setShowModal(true);
              }}
            >
              + Add Expense
            </ERPButton>
          </div>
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

      {pending.length > 0 && (
        <div className="mb-4">
          <ERPAlert
            variant="warning"
            title={`${pending.length} expense(s) awaiting approval`}
            message="Review and approve or reject pending expense claims."
          />
        </div>
      )}

      {loading ? (
        <ERPSkeleton />
      ) : filtered.length === 0 ? (
        <ERPEmpty
          icon="💳"
          title="No expenses found"
          subtitle="Record your first expense entry."
          action={
            <ERPButton
              onClick={() => {
                setForm(emptyForm());
                setShowModal(true);
              }}
            >
              + Add Expense
            </ERPButton>
          }
        />
      ) : (
        <ERPTable
          columns={["Date", "Category", "Trip", "Vehicle", "Vendor", "Amount", "Status", "Actions"]}
          rows={filtered.map((ex) => [
            formatDate(ex.expense_date),
            <span>
              {CATEGORY_ICONS[ex.category]} {ex.category.replace(/_/g, " ")}
            </span>,
            tripMap[ex.erp_trip_id ?? ""] ?? <span className="text-white/30">—</span>,
            vehicleMap[ex.vehicle_id ?? ""] ?? <span className="text-white/30">—</span>,
            vendorMap[ex.vendor_id ?? ""] ?? <span className="text-white/30">—</span>,
            <span className="font-semibold text-white">{formatINR(ex.amount)}</span>,
            <ERPBadge status={ex.approval_status} />,
            <div className="flex gap-1.5">
              {ex.approval_status === "PENDING" && (
                <>
                  <ERPButton variant="ghost" onClick={() => handleApprove(ex.id)}>
                    ✓ Approve
                  </ERPButton>
                  <ERPButton variant="danger" onClick={() => handleReject(ex.id)}>
                    ✕ Reject
                  </ERPButton>
                </>
              )}
            </div>,
          ])}
        />
      )}

      {showModal && (
        <ERPModal title="Add Expense" onClose={() => setShowModal(false)} width="max-w-xl">
          <div className="grid grid-cols-2 gap-4">
            <ERPField label="Category" required>
              <ERPSelect
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({ ...f, category: e.target.value as ExpenseCategory }))
                }
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_ICONS[c]} {c.replace(/_/g, " ")}
                  </option>
                ))}
              </ERPSelect>
            </ERPField>
            <ERPField label="Amount (₹)" required>
              <ERPInput
                type="number"
                placeholder="0"
                value={form.amount}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    amount: Math.round((parseFloat(e.target.value) || 0) * 100) / 100,
                  }))
                }
              />
            </ERPField>
            <ERPField label="Expense Date">
              <ERPInput
                type="date"
                value={form.expense_date}
                onChange={(e) => setForm((f) => ({ ...f, expense_date: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Trip (optional)">
              <ERPSelect
                value={form.erp_trip_id}
                onChange={(e) => setForm((f) => ({ ...f, erp_trip_id: e.target.value }))}
              >
                <option value="">— None —</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.trip_ref}: {t.source} → {t.destination}
                  </option>
                ))}
              </ERPSelect>
            </ERPField>
            <ERPField label="Vehicle (optional)">
              <ERPSelect
                value={form.vehicle_id}
                onChange={(e) => setForm((f) => ({ ...f, vehicle_id: e.target.value }))}
              >
                <option value="">— None —</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registration_number}
                  </option>
                ))}
              </ERPSelect>
            </ERPField>
            <ERPField label="Vendor (optional)">
              <ERPSelect
                value={form.vendor_id}
                onChange={(e) => setForm((f) => ({ ...f, vendor_id: e.target.value }))}
              >
                <option value="">— None —</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vendor_name} ({v.vendor_type})
                  </option>
                ))}
              </ERPSelect>
            </ERPField>
            <div className="col-span-2">
              <ERPField label="Description">
                <ERPTextarea
                  placeholder="What was this expense for?"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </ERPField>
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <ERPButton variant="ghost" onClick={() => setShowModal(false)}>
              Cancel
            </ERPButton>
            <ERPButton onClick={handleSave} disabled={saving}>
              {saving ? "Saving…" : "Add Expense"}
            </ERPButton>
          </div>
        </ERPModal>
      )}
    </div>
  );
}
