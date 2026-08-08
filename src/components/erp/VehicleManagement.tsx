// ============================================================
// VEHICLE ASSET MANAGEMENT MODULE
// ============================================================

import { useState, useEffect, useCallback } from "react";
import type { Vehicle, VehicleFormData, VehicleStatus } from "@/lib/erp-types";
import { getVehicles, createVehicle, updateVehicle, deleteVehicle } from "@/lib/erp-store";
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
  isExpired,
  isExpiringSoon,
} from "./erp-ui";

const emptyForm = (): VehicleFormData => ({
  vehicle_id: "",
  registration_number: "",
  vehicle_type: "",
  capacity_tons: 0,
  owner_type: "OWNED",
  insurance_expiry: "",
  permit_expiry: "",
  fitness_expiry: "",
  status: "ACTIVE",
  notes: "",
});

export function VehicleManagement({ tenantId }: { tenantId: string }) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [form, setForm] = useState<VehicleFormData>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setVehicles(await getVehicles(tenantId));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm());
    setShowModal(true);
  };
  const openEdit = (v: Vehicle) => {
    setEditing(v);
    setForm({
      vehicle_id: v.vehicle_id,
      registration_number: v.registration_number,
      vehicle_type: v.vehicle_type,
      capacity_tons: v.capacity_tons,
      owner_type: v.owner_type,
      insurance_expiry: v.insurance_expiry ?? "",
      permit_expiry: v.permit_expiry ?? "",
      fitness_expiry: v.fitness_expiry ?? "",
      status: v.status,
      notes: v.notes ?? "",
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.vehicle_id || !form.registration_number) {
      setError("Vehicle ID and Registration Number are required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await updateVehicle(tenantId, editing.id, form, editing);
      } else {
        await createVehicle(tenantId, form);
      }
      setShowModal(false);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (v: Vehicle) => {
    if (!confirm(`Delete vehicle ${v.registration_number}?`)) return;
    try {
      await deleteVehicle(tenantId, v.id);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  // Expiry alerts
  const expiryWarnings = vehicles.filter(
    (v) =>
      isExpired(v.insurance_expiry) ||
      isExpired(v.permit_expiry) ||
      isExpiringSoon(v.insurance_expiry) ||
      isExpiringSoon(v.permit_expiry),
  );

  return (
    <div>
      <ERPModuleHeader
        title="🚛 Vehicle Asset Management"
        subtitle={`${vehicles.length} vehicles registered`}
        actions={<ERPButton onClick={openAdd}>+ Add Vehicle</ERPButton>}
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

      {expiryWarnings.length > 0 && (
        <div className="mb-4">
          <ERPAlert
            variant="warning"
            title={`${expiryWarnings.length} vehicle(s) have expiring or expired documents`}
            message="Review insurance, permit, or fitness certificates immediately."
          />
        </div>
      )}

      {loading ? (
        <ERPSkeleton />
      ) : vehicles.length === 0 ? (
        <ERPEmpty
          icon="🚛"
          title="No vehicles registered"
          subtitle="Add your first vehicle to start managing your fleet."
          action={<ERPButton onClick={openAdd}>+ Add Vehicle</ERPButton>}
        />
      ) : (
        <ERPTable
          columns={[
            "Vehicle ID",
            "Registration",
            "Type",
            "Capacity",
            "Insurance",
            "Permit",
            "Status",
            "Actions",
          ]}
          rows={vehicles.map((v) => [
            <span className="font-mono text-xs">{v.vehicle_id}</span>,
            <span className="font-medium">{v.registration_number}</span>,
            v.vehicle_type || "—",
            `${v.capacity_tons}T`,
            <span
              className={
                isExpired(v.insurance_expiry)
                  ? "text-red-400 font-semibold"
                  : isExpiringSoon(v.insurance_expiry)
                    ? "text-amber-400"
                    : "text-white/60"
              }
            >
              {formatDate(v.insurance_expiry)}
            </span>,
            <span
              className={
                isExpired(v.permit_expiry)
                  ? "text-red-400 font-semibold"
                  : isExpiringSoon(v.permit_expiry)
                    ? "text-amber-400"
                    : "text-white/60"
              }
            >
              {formatDate(v.permit_expiry)}
            </span>,
            <ERPBadge status={v.status} />,
            <div className="flex gap-2">
              <ERPButton variant="ghost" onClick={() => openEdit(v)}>
                Edit
              </ERPButton>
              <ERPButton variant="danger" onClick={() => handleDelete(v)}>
                Delete
              </ERPButton>
            </div>,
          ])}
        />
      )}

      {showModal && (
        <ERPModal
          title={editing ? "Edit Vehicle" : "Add Vehicle"}
          onClose={() => setShowModal(false)}
          width="max-w-2xl"
        >
          <div className="grid grid-cols-2 gap-4">
            <ERPField label="Vehicle ID" required>
              <ERPInput
                placeholder="VH-001"
                value={form.vehicle_id}
                onChange={(e) => setForm((f) => ({ ...f, vehicle_id: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Registration Number" required>
              <ERPInput
                placeholder="MH 04 AB 1234"
                value={form.registration_number}
                onChange={(e) => setForm((f) => ({ ...f, registration_number: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Vehicle Type">
              <ERPInput
                placeholder="Truck / Tanker / Trailer…"
                value={form.vehicle_type}
                onChange={(e) => setForm((f) => ({ ...f, vehicle_type: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Capacity (Tons)">
              <ERPInput
                type="number"
                placeholder="20"
                value={form.capacity_tons}
                onChange={(e) =>
                  setForm((f) => ({ ...f, capacity_tons: parseFloat(e.target.value) || 0 }))
                }
              />
            </ERPField>
            <ERPField label="Owner Type">
              <ERPSelect
                value={form.owner_type}
                onChange={(e) => setForm((f) => ({ ...f, owner_type: e.target.value as any }))}
              >
                <option value="OWNED">Owned</option>
                <option value="LEASED">Leased</option>
                <option value="HIRED">Hired</option>
              </ERPSelect>
            </ERPField>
            <ERPField label="Status">
              <ERPSelect
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as VehicleStatus }))
                }
              >
                {["ACTIVE", "IN_TRIP", "SERVICE", "BLOCKED", "EXPIRED_DOCUMENTS"].map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/_/g, " ")}
                  </option>
                ))}
              </ERPSelect>
            </ERPField>
            <ERPField label="Insurance Expiry">
              <ERPInput
                type="date"
                value={form.insurance_expiry}
                onChange={(e) => setForm((f) => ({ ...f, insurance_expiry: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Permit Expiry">
              <ERPInput
                type="date"
                value={form.permit_expiry}
                onChange={(e) => setForm((f) => ({ ...f, permit_expiry: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Fitness Certificate Expiry">
              <ERPInput
                type="date"
                value={form.fitness_expiry}
                onChange={(e) => setForm((f) => ({ ...f, fitness_expiry: e.target.value }))}
              />
            </ERPField>
            <div />
            <div className="col-span-2">
              <ERPField label="Notes">
                <ERPTextarea
                  placeholder="Additional notes…"
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </ERPField>
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <ERPButton variant="ghost" onClick={() => setShowModal(false)}>
              Cancel
            </ERPButton>
            <ERPButton onClick={handleSave} disabled={saving}>
              {saving ? "Saving…" : editing ? "Update Vehicle" : "Add Vehicle"}
            </ERPButton>
          </div>
        </ERPModal>
      )}
    </div>
  );
}
