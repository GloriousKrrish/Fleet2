// ============================================================
// TRIP MANAGEMENT MODULE (ERP trips – independent from billing)
// ============================================================

import { useState, useEffect, useCallback } from "react";
import type { ERPTrip, ERPTripFormData, ERPTripStatus, Vehicle, Driver } from "@/lib/erp-types";
import {
  getERPTrips,
  createERPTrip,
  updateERPTrip,
  deleteERPTrip,
  getVehicles,
  getDrivers,
} from "@/lib/erp-store";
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

const emptyForm = (): ERPTripFormData => ({
  trip_ref: "",
  vehicle_id: "",
  driver_id: "",
  source: "",
  destination: "",
  customer: "",
  start_date: "",
  end_date: "",
  distance_km: 0,
  estimated_cost: 0,
  actual_cost: 0,
  status: "PLANNED",
  notes: "",
});

export function TripManagement({ tenantId }: { tenantId: string }) {
  const [trips, setTrips] = useState<ERPTrip[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ERPTrip | null>(null);
  const [form, setForm] = useState<ERPTripFormData>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [filterStatus, setFilterStatus] = useState<ERPTripStatus | "ALL">("ALL");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [t, v, d] = await Promise.all([
        getERPTrips(tenantId),
        getVehicles(tenantId),
        getDrivers(tenantId),
      ]);
      setTrips(t);
      setVehicles(v);
      setDrivers(d);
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
  const openEdit = (t: ERPTrip) => {
    setEditing(t);
    setForm({
      trip_ref: t.trip_ref,
      vehicle_id: t.vehicle_id ?? "",
      driver_id: t.driver_id ?? "",
      source: t.source,
      destination: t.destination,
      customer: t.customer,
      start_date: t.start_date ?? "",
      end_date: t.end_date ?? "",
      distance_km: t.distance_km,
      estimated_cost: t.estimated_cost,
      actual_cost: t.actual_cost,
      status: t.status,
      notes: t.notes ?? "",
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.trip_ref || !form.source || !form.destination) {
      setError("Trip Ref, Source, and Destination are required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        vehicle_id: form.vehicle_id || null,
        driver_id: form.driver_id || null,
      } as any;
      if (editing) {
        await updateERPTrip(tenantId, editing.id, payload, editing);
      } else {
        await createERPTrip(tenantId, payload);
      }
      setShowModal(false);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (t: ERPTrip) => {
    if (!confirm(`Delete trip ${t.trip_ref}?`)) return;
    try {
      await deleteERPTrip(tenantId, t.id);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const filtered = filterStatus === "ALL" ? trips : trips.filter((t) => t.status === filterStatus);

  const vehicleMap = Object.fromEntries(vehicles.map((v) => [v.id, v.registration_number]));
  const driverMap = Object.fromEntries(drivers.map((d) => [d.id, d.full_name]));

  return (
    <div>
      <ERPModuleHeader
        title="🗺️ Trip Management"
        subtitle={`${trips.length} total trips`}
        actions={
          <div className="flex items-center gap-2">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white"
              style={{ background: "#0d1117" }}
            >
              <option value="ALL">All Status</option>
              {["PLANNED", "RUNNING", "COMPLETED", "SETTLED"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <ERPButton onClick={openAdd}>+ New Trip</ERPButton>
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

      {loading ? (
        <ERPSkeleton />
      ) : filtered.length === 0 ? (
        <ERPEmpty
          icon="🗺️"
          title="No trips found"
          subtitle="Create a new trip to start tracking."
          action={<ERPButton onClick={openAdd}>+ New Trip</ERPButton>}
        />
      ) : (
        <ERPTable
          columns={[
            "Trip Ref",
            "Route",
            "Customer",
            "Vehicle",
            "Driver",
            "Start",
            "Est. Cost",
            "Actual Cost",
            "Status",
            "Actions",
          ]}
          rows={filtered.map((t) => [
            <span className="font-mono text-xs font-semibold">{t.trip_ref}</span>,
            <span className="text-white/80">
              {t.source} → {t.destination}
            </span>,
            t.customer || "—",
            vehicleMap[t.vehicle_id ?? ""] ?? <span className="text-white/30">—</span>,
            driverMap[t.driver_id ?? ""] ?? <span className="text-white/30">—</span>,
            formatDate(t.start_date),
            formatINR(t.estimated_cost),
            <span
              className={t.actual_cost > t.estimated_cost ? "text-red-300" : "text-emerald-300"}
            >
              {formatINR(t.actual_cost)}
            </span>,
            <ERPBadge status={t.status} />,
            <div className="flex gap-2">
              <ERPButton variant="ghost" onClick={() => openEdit(t)}>
                Edit
              </ERPButton>
              <ERPButton variant="danger" onClick={() => handleDelete(t)}>
                Delete
              </ERPButton>
            </div>,
          ])}
        />
      )}

      {showModal && (
        <ERPModal
          title={editing ? "Edit Trip" : "New Trip"}
          onClose={() => setShowModal(false)}
          width="max-w-2xl"
        >
          <div className="grid grid-cols-2 gap-4">
            <ERPField label="Trip Reference" required>
              <ERPInput
                placeholder="TR-2024-001"
                value={form.trip_ref}
                onChange={(e) => setForm((f) => ({ ...f, trip_ref: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Customer">
              <ERPInput
                placeholder="Client name"
                value={form.customer}
                onChange={(e) => setForm((f) => ({ ...f, customer: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Source" required>
              <ERPInput
                placeholder="Origin city"
                value={form.source}
                onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Destination" required>
              <ERPInput
                placeholder="Destination city"
                value={form.destination}
                onChange={(e) => setForm((f) => ({ ...f, destination: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Assign Vehicle">
              <ERPSelect
                value={form.vehicle_id}
                onChange={(e) => setForm((f) => ({ ...f, vehicle_id: e.target.value }))}
              >
                <option value="">— None —</option>
                {vehicles
                  .filter((v) => v.status === "ACTIVE" || v.id === editing?.vehicle_id)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registration_number} ({v.vehicle_type})
                    </option>
                  ))}
              </ERPSelect>
            </ERPField>
            <ERPField label="Assign Driver">
              <ERPSelect
                value={form.driver_id}
                onChange={(e) => setForm((f) => ({ ...f, driver_id: e.target.value }))}
              >
                <option value="">— None —</option>
                {drivers
                  .filter((d) => d.status === "ACTIVE" || d.id === editing?.driver_id)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} ({d.driver_id})
                    </option>
                  ))}
              </ERPSelect>
            </ERPField>
            <ERPField label="Start Date">
              <ERPInput
                type="date"
                value={form.start_date}
                onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
              />
            </ERPField>
            <ERPField label="End Date">
              <ERPInput
                type="date"
                value={form.end_date}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Distance (km)">
              <ERPInput
                type="number"
                placeholder="0"
                value={form.distance_km}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    distance_km: Math.round((parseFloat(e.target.value) || 0) * 100) / 100,
                  }))
                }
              />
            </ERPField>
            <ERPField label="Status">
              <ERPSelect
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as ERPTripStatus }))
                }
              >
                {["PLANNED", "RUNNING", "COMPLETED", "SETTLED"].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </ERPSelect>
            </ERPField>
            <ERPField label="Estimated Cost (₹)">
              <ERPInput
                type="number"
                placeholder="0"
                value={form.estimated_cost}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    estimated_cost: Math.round((parseFloat(e.target.value) || 0) * 100) / 100,
                  }))
                }
              />
            </ERPField>
            <ERPField label="Actual Cost (₹)">
              <ERPInput
                type="number"
                placeholder="0"
                value={form.actual_cost}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    actual_cost: Math.round((parseFloat(e.target.value) || 0) * 100) / 100,
                  }))
                }
              />
            </ERPField>
            <div className="col-span-2">
              <ERPField label="Notes">
                <ERPTextarea
                  placeholder="Trip notes…"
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
              {saving ? "Saving…" : editing ? "Update Trip" : "Create Trip"}
            </ERPButton>
          </div>
        </ERPModal>
      )}
    </div>
  );
}
