// ============================================================
// VENDOR MANAGEMENT MODULE
// ============================================================

import { useState, useEffect, useCallback } from "react";
import type { Vendor, VendorFormData, VendorType } from "@/lib/erp-types";
import { getVendors, createVendor, updateVendor, deleteVendor } from "@/lib/erp-store";
import {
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
  formatINR,
} from "./erp-ui";

const VENDOR_TYPES: VendorType[] = [
  "MECHANIC",
  "FUEL_STATION",
  "TYRE_VENDOR",
  "REPAIR_SHOP",
  "PARTS_SUPPLIER",
];

const TYPE_ICONS: Record<VendorType, string> = {
  MECHANIC: "🔧",
  FUEL_STATION: "⛽",
  TYRE_VENDOR: "🔄",
  REPAIR_SHOP: "🏭",
  PARTS_SUPPLIER: "📦",
};

const emptyForm = (): VendorFormData => ({
  vendor_name: "",
  vendor_type: "MECHANIC",
  contact_name: "",
  phone: "",
  email: "",
  address: "",
  rating: 3,
  notes: "",
});

function StarRating({ rating }: { rating: number }) {
  return (
    <span className="text-amber-400 text-xs">
      {"★".repeat(Math.min(5, Math.round(rating)))}
      {"☆".repeat(Math.max(0, 5 - Math.round(rating)))}
    </span>
  );
}

export function VendorManagement({ tenantId }: { tenantId: string }) {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Vendor | null>(null);
  const [form, setForm] = useState<VendorFormData>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [filterType, setFilterType] = useState<VendorType | "ALL">("ALL");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setVendors(await getVendors(tenantId));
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
  const openEdit = (v: Vendor) => {
    setEditing(v);
    setForm({
      vendor_name: v.vendor_name,
      vendor_type: v.vendor_type,
      contact_name: v.contact_name ?? "",
      phone: v.phone ?? "",
      email: v.email ?? "",
      address: v.address ?? "",
      rating: v.rating,
      notes: v.notes ?? "",
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.vendor_name) {
      setError("Vendor Name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await updateVendor(tenantId, editing.id, form, editing);
      } else {
        await createVendor(tenantId, form);
      }
      setShowModal(false);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (v: Vendor) => {
    if (!confirm(`Delete vendor ${v.vendor_name}?`)) return;
    try {
      await deleteVendor(tenantId, v.id);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const filtered =
    filterType === "ALL" ? vendors : vendors.filter((v) => v.vendor_type === filterType);
  const totalSpend = vendors.reduce((s, v) => s + v.total_spend, 0);

  return (
    <div>
      <ERPModuleHeader
        title="🏢 Vendor Management"
        subtitle={`${vendors.length} vendors • Total spend: ${formatINR(totalSpend)}`}
        actions={
          <div className="flex items-center gap-2">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as any)}
              className="bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white"
              style={{ background: "#0d1117" }}
            >
              <option value="ALL">All Types</option>
              {VENDOR_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_ICONS[t]} {t.replace(/_/g, " ")}
                </option>
              ))}
            </select>
            <ERPButton onClick={openAdd}>+ Add Vendor</ERPButton>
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
          icon="🏢"
          title="No vendors found"
          subtitle="Add service providers to track spend."
          action={<ERPButton onClick={openAdd}>+ Add Vendor</ERPButton>}
        />
      ) : (
        <ERPTable
          columns={[
            "Vendor",
            "Type",
            "Contact",
            "Phone",
            "Rating",
            "Total Spend",
            "Invoices",
            "Actions",
          ]}
          rows={filtered.map((v) => [
            <span className="font-medium">{v.vendor_name}</span>,
            <span>
              {TYPE_ICONS[v.vendor_type]} {v.vendor_type.replace(/_/g, " ")}
            </span>,
            v.contact_name ?? "—",
            v.phone ?? "—",
            <StarRating rating={v.rating} />,
            <span className="font-semibold text-white">{formatINR(v.total_spend)}</span>,
            v.invoice_count,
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
          title={editing ? "Edit Vendor" : "Add Vendor"}
          onClose={() => setShowModal(false)}
          width="max-w-xl"
        >
          <div className="grid grid-cols-2 gap-4">
            <ERPField label="Vendor Name" required>
              <ERPInput
                placeholder="Sharma Motors"
                value={form.vendor_name}
                onChange={(e) => setForm((f) => ({ ...f, vendor_name: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Type">
              <ERPSelect
                value={form.vendor_type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, vendor_type: e.target.value as VendorType }))
                }
              >
                {VENDOR_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_ICONS[t]} {t.replace(/_/g, " ")}
                  </option>
                ))}
              </ERPSelect>
            </ERPField>
            <ERPField label="Contact Person">
              <ERPInput
                placeholder="Name"
                value={form.contact_name}
                onChange={(e) => setForm((f) => ({ ...f, contact_name: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Phone">
              <ERPInput
                placeholder="+91 99999 00000"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Email">
              <ERPInput
                type="email"
                placeholder="vendor@email.com"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </ERPField>
            <ERPField label="Rating (1–5)">
              <ERPInput
                type="number"
                min={1}
                max={5}
                placeholder="3"
                value={form.rating}
                onChange={(e) =>
                  setForm((f) => ({ ...f, rating: parseFloat(e.target.value) || 3 }))
                }
              />
            </ERPField>
            <div className="col-span-2">
              <ERPField label="Address">
                <ERPTextarea
                  placeholder="Vendor address"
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
              {saving ? "Saving…" : editing ? "Update Vendor" : "Add Vendor"}
            </ERPButton>
          </div>
        </ERPModal>
      )}
    </div>
  );
}
