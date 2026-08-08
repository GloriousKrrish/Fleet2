// ============================================================
// DRIVER MANAGEMENT MODULE
// ============================================================

import { useState, useEffect, useCallback } from "react";
import type { Driver, DriverFormData, DriverStatus } from "@/lib/erp-types";
import { getDrivers, createDriver, updateDriver, deleteDriver } from "@/lib/erp-store";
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
  formatINR,
} from "./erp-ui";

const emptyForm = (): DriverFormData => ({
  driver_id: "",
  full_name: "",
  license_number: "",
  license_expiry: "",
  phone: "",
  emergency_contact: "",
  address: "",
  advance_balance: 0,
  status: "ACTIVE",
  notes: "",
});

export function DriverManagement({ tenantId }: { tenantId: string }) {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Driver | null>(null);
  const [form, setForm] = useState<DriverFormData>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDrivers(await getDrivers(tenantId));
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
  const openEdit = (d: Driver) => {
    setEditing(d);
    setForm({
      driver_id: d.driver_id,
      full_name: d.full_name,
      license_number: d.license_number,
      license_expiry: d.license_expiry ?? "",
      phone: d.phone ?? "",
      emergency_contact: d.emergency_contact ?? "",
      address: d.address ?? "",
      advance_balance: d.advance_balance,
      status: d.status,
      notes: d.notes ?? "",
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.driver_id || !form.full_name || !form.license_number) {
      setError("Driver ID, Full Name, and License Number are required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await updateDriver(tenantId, editing.id, form, editing);
      } else {
        await createDriver(tenantId, form);
      }
      setShowModal(false);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (d: Driver) => {
    if (!confirm(`Delete driver ${d.full_name}?`)) return;
    try {
      await deleteDriver(tenantId, d.id);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const licenseAlerts = drivers.filter(
    (d) => isExpired(d.license_expiry) || isExpiringSoon(d.license_expiry),
  );

  return (
    <div>
      <ERPModuleHeader
        title="👤 Driver Management"
        subtitle={`${drivers.length} drivers registered`}
        actions={<ERPButton onClick={openAdd}>+ Add Driver</ERPButton>}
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

      {licenseAlerts.length > 0 && (
        <div className="mb-4">
          <ERPAlert
            variant="warning"
            title={`${licenseAlerts.length} driver license(s) expiring or expired`}
            message="Renew licenses to keep drivers authorized for assignment."
          />
        </div>
      )}

      {loading ? (
        <ERPSkeleton />
      ) : drivers.length === 0 ? (
        <ERPEmpty
          icon="👤"
          title="No drivers registered"
          subtitle="Add your first driver to manage fleet personnel."
          action={<ERPButton onClick={openAdd}>+ Add Driver</ERPButton>}
        />
      ) : (
        <ERPTable
          columns={[
            "Driver ID",
            "Name",
            "License",
            "License Expiry",
            "Phone",
            "Advance",
            "Status",
            "Actions",
          ]}
          rows={drivers.map((d) => [
            <span className="font-mono text-xs">{d.driver_id}</span>,
            <span className="font-medium">{d.full_name}</span>,
            <span className="font-mono text-xs">{d.license_number}</span>,
            <span
              className={
                isExpired(d.license_expiry)
                  ? "text-red-400 font-semibold"
                  : isExpiringSoon(d.license_expiry)
                    ? "text-amber-400"
                    : "text-white/60"
              }
            >
              {formatDate(d.license_expiry)}
            </span>,
            d.phone ?? "—",
            <span className={d.advance_balance > 0 ? "text-amber-300" : "text-white/40"}>
              {formatINR(d.advance_balance)}
            </span>,
            <ERPBadge status={d.status} />,
            <div className="flex gap-2">
              <ERPButton variant="ghost" onClick={() => openEdit(d)}>
                Edit
              </ERPButton>
              <ERPButton variant="danger" onClick={() => handleDelete(d)}>
                Delete
              </ERPButton>
            </div>,
          ])}
        />
      )}

      {showModal && (
        <ERPModal
          title={editing ? "Edit Driver" : "Add Driver"}
          onClose={() => setShowModal(false)}
          width="max-w-2xl"
        >
          <div className="grid grid-cols-2 gap-4">
            <ERPField label="Driver ID" required>
              <ERPInput
                placeholder="DR-001"
                value={form.driver_id}
                onChange={(e) => setForm((f) => ({ ...f, driver_id: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Full Name" required>
              <ERPInput
                placeholder="Rajesh Kumar"
                value={form.full_name}
                onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
              />
            </ERPField>
            <ERPField label="License Number" required>
              <ERPInput
                placeholder="MH0420240012345"
                value={form.license_number}
                onChange={(e) => setForm((f) => ({ ...f, license_number: e.target.value }))}
              />
            </ERPField>
            <ERPField label="License Expiry">
              <ERPInput
                type="date"
                value={form.license_expiry}
                onChange={(e) => setForm((f) => ({ ...f, license_expiry: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Phone">
              <ERPInput
                placeholder="+91 98765 43210"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Emergency Contact">
              <ERPInput
                placeholder="Emergency phone"
                value={form.emergency_contact}
                onChange={(e) => setForm((f) => ({ ...f, emergency_contact: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Advance Balance (₹)">
              <ERPInput
                type="number"
                placeholder="0"
                value={form.advance_balance}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    advance_balance: Math.round((parseFloat(e.target.value) || 0) * 100) / 100,
                  }))
                }
              />
            </ERPField>
            <ERPField label="Status">
              <ERPSelect
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as DriverStatus }))}
              >
                {["ACTIVE", "ON_TRIP", "ON_LEAVE", "BLOCKED"].map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/_/g, " ")}
                  </option>
                ))}
              </ERPSelect>
            </ERPField>
            <div className="col-span-2">
              <ERPField label="Address">
                <ERPTextarea
                  placeholder="Driver address…"
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                />
              </ERPField>
            </div>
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
              {saving ? "Saving…" : editing ? "Update Driver" : "Add Driver"}
            </ERPButton>
          </div>
        </ERPModal>
      )}
    </div>
  );
}
