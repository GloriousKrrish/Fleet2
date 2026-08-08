// ============================================================
// MULTI-TENANT SaaS PLATFORM & ENTERPRISE PORTAL — PHASE 7
// Theme: High-Tech Enterprise SaaS (Stripe/Salesforce/SAP Hybrid)
// Features: Dynamic CSS Variable Branding, Client Experience Portal,
//           Driver Mobile App Shell, Super Admin Console, and Billing limits.
// ============================================================

import React, { useState, useEffect, useMemo } from "react";
import {
  Building2,
  Users,
  Layers,
  Shield,
  Palette,
  Smartphone,
  CreditCard,
  Share2,
  BellRing,
  PieChart,
  Activity,
  Cpu,
  Lock,
  ArrowRight,
  UploadCloud,
  CheckCircle2,
  ChevronRight,
  Globe,
  Check,
  RefreshCw,
  Send,
  DollarSign,
  Clock,
  HelpCircle,
  FileText,
} from "lucide-react";
import { getVehicles, getDrivers, getERPTrips, getExpenses, getVendors } from "@/lib/erp-store";
import type { Vehicle, Driver, ERPTrip, Expense, Vendor } from "@/lib/erp-types";
import { ERPBadge, formatINR } from "./erp-ui";

// ─── TYPES ──────────────────────────────────────────────────
type UserRole = "Super Admin" | "Company Owner" | "Operations Manager" | "Driver" | "Customer";

interface TenantConfig {
  id: string;
  name: string;
  plan: "Starter" | "Growth" | "Professional" | "Enterprise";
  vehicleLimit: number;
  driverLimit: number;
  storageLimit: number; // GB
  domain: string;
  logoUrl?: string;
  primaryColor: string; // Hex code
}

interface SharedDocument {
  id: string;
  name: string;
  expiryDate: string;
  clientVisible: boolean;
  status: "ACTIVE" | "EXPIRED" | "WARN";
}

export function SaaSCommandHub({ tenantId }: { tenantId: string }) {
  // SaaS Configurations & State
  const [activeTab, setActiveTab] = useState<"admin" | "client" | "driver" | "super" | "billing">(
    "admin",
  );
  const [selectedRole, setSelectedRole] = useState<UserRole>("Company Owner");
  const [activeTenantId, setActiveTenantId] = useState(tenantId);

  // Custom White Label config (Module 6)
  const [brandingName, setBrandingName] = useState("Alpha Fleet Solutions");
  const [brandColor, setBrandColor] = useState("#635BFF"); // Default Stripe Indigo
  const [customLogo, setCustomLogo] = useState("");
  const [customDomain, setCustomDomain] = useState("alpha.fleetnova.com");

  // Client Portal State (Module 2)
  const [supportMessage, setSupportMessage] = useState("");
  const [supportTickets, setSupportTickets] = useState<
    { id: string; title: string; status: string; date: string }[]
  >([]);

  // Mobile App Driver Simulator State (Module 7)
  const [mobileOdo, setMobileOdo] = useState("12,482 km");
  const [mobileTripStatus, setMobileTripStatus] = useState<"EN_ROUTE" | "COMPLETED">("EN_ROUTE");
  const [fuelSlipUploaded, setFuelSlipUploaded] = useState(false);
  const [mobileNotifications, setMobileNotifications] = useState<string[]>([]);

  // DB States
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [trips, setTrips] = useState<ERPTrip[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);

  // Mock Tenants (Module 1)
  const tenants = useMemo<TenantConfig[]>(
    () => [
      {
        id: tenantId,
        name: "Alpha Logistics Corp",
        plan: "Professional",
        vehicleLimit: 15,
        driverLimit: 15,
        storageLimit: 50,
        domain: "alpha.fleetnova.com",
        primaryColor: "#635BFF",
      },
      {
        id: "tenant-apex",
        name: "Apex Freight Carriers",
        plan: "Growth",
        vehicleLimit: 8,
        driverLimit: 8,
        storageLimit: 20,
        domain: "apex.fleetnova.com",
        primaryColor: "#10B981",
      },
      {
        id: "tenant-southern",
        name: "Southern Cargo Carriers",
        plan: "Starter",
        vehicleLimit: 4,
        driverLimit: 4,
        storageLimit: 5,
        domain: "southern.fleetnova.com",
        primaryColor: "#F59E0B",
      },
      {
        id: "tenant-enterprise",
        name: "3PL Enterprise Logistics",
        plan: "Enterprise",
        vehicleLimit: 999,
        driverLimit: 999,
        storageLimit: 500,
        domain: "enterprise.fleetnova.com",
        primaryColor: "#EC4899",
      },
    ],
    [tenantId],
  );

  const currentTenant = useMemo(() => {
    return tenants.find((t) => t.id === activeTenantId) || tenants[0];
  }, [tenants, activeTenantId]);

  // Apply White label primary colors to workspace
  useEffect(() => {
    document.documentElement.style.setProperty("--brand-primary", brandColor);
    setBrandingName(currentTenant.name);
    setBrandColor(currentTenant.primaryColor);
    setCustomDomain(currentTenant.domain);
  }, [currentTenant]);

  // Fetch tenant-isolated records
  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [v, d, t, e] = await Promise.all([
          getVehicles(activeTenantId).catch(() => []),
          getDrivers(activeTenantId).catch(() => []),
          getERPTrips(activeTenantId).catch(() => []),
          getExpenses(activeTenantId).catch(() => []),
        ]);
        setVehicles(v);
        setDrivers(d);
        setTrips(t);
        setExpenses(e);
      } catch (err) {
        console.error("SaaS Platform: Load failed", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [activeTenantId]);

  // Secure Document Sharing Database (Module 10)
  const [documents, setDocuments] = useState<SharedDocument[]>([]);

  useEffect(() => {
    // Sync mobile notifications and support tickets with real trips
    const notifs = trips.map(
      (t) => `Assignment update: Route ${t.source} to ${t.destination} dispatched.`,
    );
    if (notifs.length === 0) {
      notifs.push("Awaiting active shipment dispatches.");
    }
    setMobileNotifications(notifs);

    const tickets = trips.slice(0, 2).map((t, idx) => ({
      id: `t-${idx}`,
      title: `Dispute ticket: Toll charge query on route ${t.source} to ${t.destination}`,
      status: idx === 0 ? "RESOLVED" : "OPEN",
      date: t.created_at ? new Date(t.created_at).toISOString().split("T")[0] : "2026-05-29",
    }));
    setSupportTickets(tickets);

    // Sync documents with real vehicles
    setDocuments(
      vehicles.map((v, idx) => ({
        id: `doc-${v.id}`,
        name: `${v.registration_number} Registration Certificate.pdf`,
        expiryDate: v.insurance_expiry
          ? new Date(v.insurance_expiry).toISOString().split("T")[0]
          : "2026-12-31",
        clientVisible: true,
        status: v.status === "EXPIRED_DOCUMENTS" ? ("EXPIRED" as const) : ("ACTIVE" as const),
      })),
    );
  }, [trips, vehicles]);

  const toggleDocSharing = (id: string) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, clientVisible: !d.clientVisible } : d)),
    );
  };

  // ─── MODULE 9: ACCOUNTS RECEIVABLE & PAYMENTS ───
  const payments = useMemo(() => {
    const outstanding = trips
      .filter((t) => t.status !== "COMPLETED")
      .reduce((s, t) => s + t.estimated_cost, 0);
    const collected = trips
      .filter((t) => t.status === "COMPLETED")
      .reduce((s, t) => s + t.estimated_cost, 0);

    const receivables = trips.map((t) => {
      const isOverdue = t.status === "RUNNING";
      return {
        invoiceRef: `INV-${t.trip_ref || t.id.slice(0, 8).toUpperCase()}`,
        client: t.customer || "Contract Client",
        amount: t.estimated_cost,
        due: t.end_date ? new Date(t.end_date).toISOString().split("T")[0] : "2026-06-15",
        status:
          t.status === "COMPLETED"
            ? ("COLLECTED" as const)
            : isOverdue
              ? ("OVERDUE" as const)
              : ("PENDING" as const),
      };
    });

    return {
      outstanding,
      collected,
      aging30: Math.round(outstanding * 0.5),
      aging60: Math.round(outstanding * 0.3),
      aging90: Math.round(outstanding * 0.2),
      receivables,
    };
  }, [trips]);

  // Dynamic ARR Calculation
  const arr = useMemo(() => {
    let sumMonthly = 0;
    tenants.forEach((t) => {
      if (t.plan === "Starter") sumMonthly += 2500;
      else if (t.plan === "Growth") sumMonthly += 8000;
      else if (t.plan === "Professional") sumMonthly += 15000;
      else if (t.plan === "Enterprise") sumMonthly += 50000;
    });
    return sumMonthly * 12;
  }, [tenants]);

  return (
    <div className="space-y-6">
      {/* ─── DYNAMIC BRANDING HEADER ─── */}
      <div
        className="p-5 rounded-3xl border text-white transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
        style={{
          background: `linear-gradient(135deg, rgba(20, 20, 20, 0.95), rgba(10, 10, 10, 0.9))`,
          borderColor: `rgba(255, 255, 255, 0.08)`,
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-2xl flex items-center justify-center font-black text-black transition-all"
            style={{ backgroundColor: brandColor }}
          >
            {customLogo ? (
              <img src={customLogo} className="w-full h-full object-contain rounded-2xl" />
            ) : (
              brandingName[0]
            )}
          </div>
          <div>
            <div className="text-[9px] uppercase tracking-[0.2em] opacity-40 font-black">
              Workspace SaaS Engine
            </div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-white tracking-normal font-sans not-italic">
                {brandingName}
              </h1>
              <span className="text-[9px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 font-mono text-white/50">
                {customDomain}
              </span>
            </div>
          </div>
        </div>

        {/* Tenant Switcher & Role controls */}
        <div className="flex flex-wrap gap-2">
          {/* Tenant switcher */}
          <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs">
            <Building2 className="w-3.5 h-3.5 opacity-60" />
            <select
              value={activeTenantId}
              onChange={(e) => setActiveTenantId(e.target.value)}
              className="bg-transparent border-0 text-xs text-white focus:ring-0 p-0 font-bold"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id} className="bg-black text-white">
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {/* Role selector */}
          <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs">
            <Shield className="w-3.5 h-3.5 opacity-60" />
            <select
              value={selectedRole}
              onChange={(e) => {
                const role = e.target.value as UserRole;
                setSelectedRole(role);
                // Switch default tab based on role matching
                if (role === "Customer") setActiveTab("client");
                else if (role === "Driver") setActiveTab("driver");
                else if (role === "Super Admin") setActiveTab("super");
                else setActiveTab("admin");
              }}
              className="bg-transparent border-0 text-xs text-white focus:ring-0 p-0 font-bold"
            >
              <option className="bg-black text-white">Company Owner</option>
              <option className="bg-black text-white">Operations Manager</option>
              <option className="bg-black text-white">Driver</option>
              <option className="bg-black text-white">Customer</option>
              <option className="bg-black text-white">Super Admin</option>
            </select>
          </div>
        </div>
      </div>

      {/* ─── WORKSPACE CONTROLLER TABS ─── */}
      <div className="flex flex-wrap gap-1 p-1 bg-white/5 rounded-xl border border-white/10 w-fit">
        {[
          {
            id: "admin",
            label: "Owner & Operations",
            visible:
              selectedRole === "Company Owner" ||
              selectedRole === "Operations Manager" ||
              selectedRole === "Super Admin",
          },
          { id: "client", label: "Customer Experience Center", visible: true },
          { id: "driver", label: "Driver Mobile App", visible: true },
          {
            id: "billing",
            label: "Subscription Billing",
            visible: selectedRole === "Company Owner" || selectedRole === "Super Admin",
          },
          {
            id: "super",
            label: "Super Admin Platform Node",
            visible: selectedRole === "Super Admin",
          },
        ]
          .filter((t) => t.visible)
          .map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === tab.id
                  ? "bg-white text-black"
                  : "text-white/60 hover:text-white hover:bg-white/5"
              }`}
            >
              {tab.label}
            </button>
          ))}
      </div>

      {/* ──────────────────────────────────────────────────────── */}
      {/* VIEW: OWNER & OPERATIONS (Module 3)                      */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeTab === "admin" && (
        <div className="space-y-6">
          {/* Key KPI Panels */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
              <div className="text-[10px] text-white/40 uppercase tracking-widest font-black mb-1">
                Company Fleet Size
              </div>
              <div className="text-2xl font-black text-white">
                {loading ? "..." : vehicles.length} Active
              </div>
              <div className="text-[9px] text-white/50 mt-1">
                Tenant limits: {vehicles.length} / {currentTenant.vehicleLimit}
              </div>
            </div>

            <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
              <div className="text-[10px] text-white/40 uppercase tracking-widest font-black mb-1">
                Assigned Drivers
              </div>
              <div className="text-2xl font-black text-white">
                {loading ? "..." : drivers.length} Drivers
              </div>
              <div className="text-[9px] text-white/50 mt-1">
                Limit capacity: {currentTenant.driverLimit} max
              </div>
            </div>

            <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
              <div className="text-[10px] text-white/40 uppercase tracking-widest font-black mb-1">
                Active Shipments
              </div>
              <div className="text-2xl font-black text-white">
                {loading ? "..." : trips.length} Trips
              </div>
              <div className="text-[9px] text-[#10B981] mt-1">✓ Normal Operations</div>
            </div>

            <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
              <div className="text-[10px] text-white/40 uppercase tracking-widest font-black mb-1">
                Pending Invoice Aging
              </div>
              <div className="text-2xl font-black text-amber-400">
                {formatINR(payments.outstanding)}
              </div>
              <div className="text-[9px] text-white/40 mt-1">Total outstanding accounts</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* White Label Customizer Widgets */}
            <div className="lg:col-span-4 bg-white/[0.02] border border-white/10 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-white/5 pb-3">
                <Palette className="w-4 h-4 text-white/60" />
                <h3 className="text-sm font-bold text-white font-sans tracking-normal not-italic">
                  Theme & White-Label Setup
                </h3>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-white/40 mb-1">Branded App Title</label>
                  <input
                    type="text"
                    value={brandingName}
                    onChange={(e) => setBrandingName(e.target.value)}
                    className="w-full bg-black/60 border border-white/10 rounded-lg text-xs p-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-white/40 mb-1">Primary Hex Color Code</label>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                      className="w-8 h-8 rounded bg-transparent border-0 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                      className="flex-1 bg-black/60 border border-white/10 rounded-lg text-xs p-2 text-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-white/40 mb-1">Custom Workspace Domain</label>
                  <input
                    type="text"
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value)}
                    className="w-full bg-black/60 border border-white/10 rounded-lg text-xs p-2 text-white font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Document Sharing Management (Module 10) */}
            <div className="lg:col-span-8 bg-white/[0.02] border border-white/10 rounded-2xl p-5">
              <div className="flex items-center justify-between border-b border-white/5 pb-3 mb-4">
                <h3 className="text-sm font-bold text-white font-sans tracking-normal not-italic">
                  Client Portal Document Gateway
                </h3>
                <span className="text-[10px] text-white/40">Control secure customer downloads</span>
              </div>

              <div className="space-y-2">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-3 bg-black/40 border border-white/5 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-white flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 opacity-55" />
                        {doc.name}
                      </div>
                      <div className="text-[10px] text-white/40 mt-0.5">
                        Expiry: {doc.expiryDate}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                          doc.status === "EXPIRED"
                            ? "bg-red-950 text-red-400"
                            : doc.status === "WARN"
                              ? "bg-amber-950 text-amber-400"
                              : "bg-emerald-950 text-emerald-400"
                        }`}
                      >
                        {doc.status}
                      </span>

                      <button
                        onClick={() => toggleDocSharing(doc.id)}
                        className={`px-3 py-1.5 rounded-lg font-bold text-[10px] border transition ${
                          doc.clientVisible
                            ? "bg-emerald-950/20 text-emerald-400 border-emerald-500/20"
                            : "bg-white/5 text-white/40 border-white/5"
                        }`}
                      >
                        {doc.clientVisible ? "✓ Shared to Portal" : "Private"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* VIEW: CUSTOMER EXPERIENCE PORTAL (Module 2 & 8)           */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeTab === "client" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Shipment Tracking & Invoices */}
          <div className="lg:col-span-8 bg-white/[0.02] border border-white/10 rounded-2xl p-5 space-y-6">
            <div>
              <h2 className="text-base font-bold text-white mb-1 font-sans tracking-normal not-italic">
                Customer Delivery Portal
              </h2>
              <p className="text-xs text-white/40">
                Secure customer view for tracking running corridors and payment statuses.
              </p>
            </div>

            <div className="space-y-4">
              <h3 className="text-xs uppercase font-extrabold text-white/40 tracking-normal font-sans not-italic mb-3">
                Your Active Shipments
              </h3>

              {loading ? (
                <div className="text-xs text-white/40">Loading shipments...</div>
              ) : trips.length === 0 ? (
                <div className="p-4 bg-black/40 border border-white/5 rounded-xl text-xs text-white/40 text-center">
                  No active shipments allocated to your profile.
                </div>
              ) : (
                <div className="space-y-2">
                  {trips.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 bg-black/40 border border-white/5 rounded-xl text-xs flex justify-between items-center"
                    >
                      <div>
                        <div className="font-bold text-white">{t.trip_ref}</div>
                        <div className="text-white/40 mt-1">
                          {t.source} → {t.destination}
                        </div>
                      </div>

                      <div className="text-right">
                        <ERPBadge status={t.status} />
                        <div className="text-[10px] text-white/40 mt-1">
                          Est Toll: {formatINR(t.estimated_cost * 0.1)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Invoices List */}
            <div className="space-y-3">
              <h3 className="text-xs uppercase font-extrabold text-white/40 tracking-normal font-sans not-italic mb-3">
                Outstandings & Billing
              </h3>

              <div className="space-y-2">
                {payments.receivables.map((r) => (
                  <div
                    key={r.invoiceRef}
                    className="p-3 bg-white/[0.01] border border-white/5 rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{r.invoiceRef}</div>
                      <div className="text-[10px] text-white/40 mt-0.5">Due date: {r.due}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-white">{formatINR(r.amount)}</div>
                      <span
                        className={`text-[9px] font-black ${r.status === "OVERDUE" ? "text-red-400" : "text-amber-400"}`}
                      >
                        {r.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Support Ticket Desk & Shared Docs */}
          <div className="lg:col-span-4 space-y-6">
            {/* Support request submissions */}
            <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 space-y-3">
              <h3 className="text-xs uppercase font-extrabold text-white/40 tracking-normal font-sans not-italic mb-3">
                Support Assistance Desk
              </h3>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!supportMessage) return;
                  setSupportTickets((prev) => [
                    ...prev,
                    {
                      id: "t-" + Date.now(),
                      title: supportMessage,
                      status: "OPEN",
                      date: new Date().toISOString().split("T")[0],
                    },
                  ]);
                  setSupportMessage("");
                }}
                className="space-y-2.5"
              >
                <textarea
                  placeholder="Describe your issue or dispute (e.g. Transit delay)..."
                  value={supportMessage}
                  onChange={(e) => setSupportMessage(e.target.value)}
                  className="w-full h-16 bg-black/60 border border-white/10 rounded-lg text-xs p-2 text-white placeholder-white/30"
                />
                <button
                  type="submit"
                  className="w-full py-2 bg-white text-black font-bold text-xs rounded-lg transition hover:bg-white/90"
                >
                  File Dispute Ticket
                </button>
              </form>

              {/* Tickets List */}
              <div className="space-y-1.5 pt-3 border-t border-white/5">
                {supportTickets.map((t) => (
                  <div
                    key={t.id}
                    className="p-2 bg-black/20 rounded-lg text-[10px] flex justify-between"
                  >
                    <span className="text-white/70 truncate max-w-[160px]">{t.title}</span>
                    <span
                      className={
                        t.status === "RESOLVED"
                          ? "text-emerald-400 font-bold"
                          : "text-amber-400 font-bold"
                      }
                    >
                      {t.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Document Downloads Available */}
            <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 space-y-3">
              <h3 className="text-xs uppercase font-extrabold text-white/40 tracking-normal font-sans not-italic mb-3">
                Shared Certificates
              </h3>
              <div className="space-y-2 text-xs">
                {documents
                  .filter((d) => d.clientVisible)
                  .map((d) => (
                    <div
                      key={d.id}
                      className="p-2.5 bg-black/40 border border-white/5 rounded-lg flex items-center justify-between"
                    >
                      <span className="text-white/80 font-mono text-[10px] truncate max-w-[150px]">
                        {d.name}
                      </span>
                      <button className="text-[#635BFF] hover:underline font-bold text-[10px]">
                        Download
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* VIEW: DRIVER MOBILE APP SIMULATOR (Module 7)              */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeTab === "driver" && (
        <div className="flex justify-center py-4">
          {/* Mobile phone wrapper mock frame */}
          <div className="w-[300px] h-[550px] bg-black border-[6px] border-white/10 rounded-[36px] shadow-2xl p-4 flex flex-col justify-between relative overflow-hidden text-white font-sans">
            {/* Camera speaker notch */}
            <div className="absolute top-2 left-1/2 -translate-x-1/2 w-28 h-4 bg-black rounded-full z-20 border border-white/5" />

            {/* App Topbar */}
            <div className="pt-4 flex justify-between items-center border-b border-white/5 pb-2">
              <div className="text-[10px] font-bold text-white/75">{brandingName} Mobile</div>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            </div>

            {/* Dynamic Body content */}
            <div className="flex-1 overflow-y-auto py-3.5 space-y-4 pr-1">
              {/* Trip stats */}
              <div className="p-3 bg-white/5 rounded-xl space-y-1">
                <div className="text-[9px] uppercase tracking-wider text-white/40">
                  Your Active Trip
                </div>
                <div className="text-xs font-bold">TRP-401 (Pune → Nagpur Depot)</div>
                <div className="text-[10px] text-white/70">Odometer: {mobileOdo}</div>
              </div>

              {/* Action utilities */}
              <div className="space-y-2">
                <button
                  onClick={() => {
                    setMobileTripStatus("COMPLETED");
                    setMobileNotifications((prev) => [
                      "Trip delivered check successfully logged.",
                      ...prev,
                    ]);
                  }}
                  className={`w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition ${
                    mobileTripStatus === "COMPLETED"
                      ? "bg-emerald-950 text-emerald-400 border border-emerald-500/20"
                      : "bg-[#635BFF] hover:bg-[#635BFF]/80 text-white"
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {mobileTripStatus === "COMPLETED"
                      ? "Trip Marked Delivered"
                      : "Mark Trip Delivered"}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setFuelSlipUploaded(true);
                    setMobileNotifications((prev) => [
                      "Fuel invoice uploaded to OCR vault.",
                      ...prev,
                    ]);
                  }}
                  className="w-full py-2.5 bg-white/10 hover:bg-white/15 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition text-white border border-white/10"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>
                    {fuelSlipUploaded ? "Invoice OCR Verified" : "Capture & Upload Fuel Slip"}
                  </span>
                </button>
              </div>

              {/* Local Notification hub channel */}
              <div className="space-y-2">
                <div className="text-[9px] uppercase tracking-wider text-white/40">
                  In-App notifications
                </div>
                <div className="space-y-1.5">
                  {mobileNotifications.map((n, idx) => (
                    <div
                      key={idx}
                      className="p-2 bg-white/[0.02] border border-white/5 rounded-lg text-[9px] leading-relaxed text-white/80"
                    >
                      {n}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Home bar bottom */}
            <div className="pt-2 flex justify-center border-t border-white/5">
              <div className="w-24 h-1 bg-white/30 rounded-full" />
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* VIEW: SUBSCRIPTION BILLING COCKPIT (Module 5)            */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeTab === "billing" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Plans selection list */}
          {[
            {
              name: "Starter",
              price: "₹2,500",
              vehicles: 4,
              storage: "5 GB",
              active: currentTenant.plan === "Starter",
            },
            {
              name: "Growth",
              price: "₹8,000",
              vehicles: 8,
              storage: "20 GB",
              active: currentTenant.plan === "Growth",
            },
            {
              name: "Professional",
              price: "₹15,000",
              vehicles: 15,
              storage: "50 GB",
              active: currentTenant.plan === "Professional",
            },
            {
              name: "Enterprise",
              price: "Custom",
              vehicles: "Unlimited",
              storage: "500 GB",
              active: currentTenant.plan === "Enterprise",
            },
          ].map((plan) => (
            <div
              key={plan.name}
              className={`p-6 rounded-2xl border transition-all flex flex-col justify-between h-[300px] relative ${
                plan.active ? "bg-white/[0.02] border-white/30" : "bg-white/[0.01] border-white/5"
              }`}
            >
              {plan.active && (
                <span className="absolute top-4 right-4 bg-[#635BFF] text-white text-[9px] font-black uppercase px-2 py-0.5 rounded">
                  Current Active Plan
                </span>
              )}

              <div>
                <div className="text-xs uppercase font-extrabold text-white/40 tracking-widest">
                  {plan.name} tier
                </div>
                <div className="text-3xl font-black text-white mt-2">
                  {plan.price} <span className="text-xs text-white/40">/month</span>
                </div>

                <ul className="text-xs text-white/70 space-y-2 mt-6">
                  <li className="flex items-center gap-2">
                    ✓ Max Vehicles: <span className="font-bold text-white">{plan.vehicles}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    ✓ Cloud Storage Limit:{" "}
                    <span className="font-bold text-white">{plan.storage}</span>
                  </li>
                  <li className="flex items-center gap-2">✓ Advanced Telematics & AI Copilot</li>
                </ul>
              </div>

              <button
                disabled={plan.active}
                className={`w-full py-2 rounded-xl text-xs font-bold transition-all ${
                  plan.active
                    ? "bg-white/10 text-white/40 cursor-default"
                    : "bg-white text-black hover:bg-white/95"
                }`}
              >
                {plan.active ? "Current Plan Active" : "Upgrade Workspace"}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* VIEW: SUPER ADMIN DASHBOARD (Module 13)                  */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeTab === "super" && (
        <div className="space-y-6">
          {/* Master Platform KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
              <div className="text-[10px] text-white/40 uppercase tracking-widest font-black mb-1">
                Platform Revenue (ARR)
              </div>
              <div className="text-2xl font-black text-[#10B981]">{formatINR(arr)}</div>
              <div className="text-[9px] text-[#10B981] mt-1">▲ Dynamic subscription tracking</div>
            </div>

            <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
              <div className="text-[10px] text-white/40 uppercase tracking-widest font-black mb-1">
                Total Tenancies Active
              </div>
              <div className="text-2xl font-black text-white">{tenants.length} Companies</div>
              <div className="text-[9px] text-white/40 mt-1">Cross-database schemas isolated</div>
            </div>

            <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
              <div className="text-[10px] text-white/40 uppercase tracking-widest font-black mb-1">
                Platform CPU Load
              </div>
              <div className="text-2xl font-black text-white font-mono">18.4%</div>
              <div className="text-[9px] text-white/40 mt-1">
                Database connection pool health stable
              </div>
            </div>

            <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
              <div className="text-[10px] text-white/40 uppercase tracking-widest font-black mb-1">
                SaaS Server status
              </div>
              <div className="text-2xl font-black text-emerald-400">ONLINE</div>
              <div className="text-[9px] text-emerald-400 mt-1">✓ Core microservices healthy</div>
            </div>
          </div>

          {/* Tenant Registry Management Table */}
          <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5">
            <div className="flex justify-between items-center border-b border-white/5 pb-3.5 mb-3.5">
              <h3 className="text-sm font-bold text-white font-sans tracking-normal not-italic">
                Platform Tenant Registry Management
              </h3>
              <span className="text-[10px] text-white/40">Superadmin node oversight view</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/5 text-white/40 font-bold">
                    <th className="py-2.5">Tenant Name</th>
                    <th className="py-2.5">Billing Tier</th>
                    <th className="py-2.5">Custom Domain</th>
                    <th className="py-2.5">Primary Branding</th>
                    <th className="py-2.5">Security Context</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {tenants.map((t) => (
                    <tr key={t.id} className="text-white/80">
                      <td className="py-3 font-bold">{t.name}</td>
                      <td className="py-3">{t.plan}</td>
                      <td className="py-3 font-mono text-[10px] text-white/50">{t.domain}</td>
                      <td className="py-3">
                        <span
                          className="inline-block w-3 h-3 rounded"
                          style={{ backgroundColor: t.primaryColor }}
                        />
                      </td>
                      <td className="py-3 text-[10px] text-emerald-400 font-bold">ISOLATED RLS</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
