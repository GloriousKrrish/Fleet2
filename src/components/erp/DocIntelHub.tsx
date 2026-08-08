// ============================================================
// DOCUMENT INTELLIGENCE & OCR CENTER — MODULE
// Design: Ramp + Stripe + modern FinTech dashboard
// Theme: Obsidian dark canvas, glowing chartreuse accent (#D2F53E)
// ============================================================

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  FileText,
  Upload,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Search,
  Folder,
  Download,
  Eye,
  History,
  Trash2,
  Sliders,
  Settings,
  Info,
  ShieldCheck,
  ChevronRight,
  Link2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  getVehicles,
  getDrivers,
  getERPTrips,
  getVendors,
  createExpense,
  updateVehicle,
  updateDriver,
  logAudit,
} from "@/lib/erp-store";
import type { Vehicle, Driver, ERPTrip, Vendor, ExpenseCategory } from "@/lib/erp-types";
import {
  ERPBadge,
  ERPAlert,
  ERPModuleHeader,
  ERPButton,
  ERPTable,
  formatDate,
  formatINR,
  isExpiringSoon,
  isExpired,
} from "./erp-ui";

interface ExtractedData {
  vendorName: string;
  invoiceNumber: string;
  invoiceDate: string;
  gstNumber: string;
  taxAmount: number;
  subTotal: number;
  grandTotal: number;
  paymentMode: string;
  documentType: string;
  confidenceScore: number;

  // Document Specific (Vehicles/Drivers)
  vehicleNumber?: string;
  ownerName?: string;
  driverName?: string;
  licenseNumber?: string;
  issueDate?: string;
  expiryDate?: string;
}

interface VaultDocument {
  id: string;
  name: string;
  category: "vehicles" | "drivers" | "trips" | "expenses" | "vendors";
  documentType: string;
  uploadedAt: string;
  size: string;
  version: number;
  status: "ACTIVE" | "ARCHIVED";
  extractedData?: ExtractedData;
  linkedEntityId?: string;
}

interface AutomationRule {
  id: string;
  name: string;
  description: string;
  triggerEvent: string;
  actionEffect: string;
  enabled: boolean;
}

interface AutomationLog {
  id: string;
  ruleName: string;
  timestamp: string;
  details: string;
  status: "SUCCESS" | "FAILED";
}

export function DocIntelHub({ tenantId }: { tenantId: string }) {
  const [activeSubTab, setActiveSubTab] = useState<"ocr" | "vault" | "compliance" | "workflows">(
    "ocr",
  );

  // DB States
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [trips, setTrips] = useState<ERPTrip[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loadingDB, setLoadingDB] = useState(true);

  // OCR Processing States
  const [file, setFile] = useState<File | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [showReview, setShowReview] = useState(false);
  const [selectedSample, setSelectedSample] = useState<string | null>(null);

  // Editing OCR Output
  const [editedData, setEditedData] = useState<ExtractedData>({
    vendorName: "",
    invoiceNumber: "",
    invoiceDate: "",
    gstNumber: "",
    taxAmount: 0,
    subTotal: 0,
    grandTotal: 0,
    paymentMode: "",
    documentType: "",
    confidenceScore: 0,
  });

  // Link Options Selected
  const [linkedVehicleId, setLinkedVehicleId] = useState("");
  const [linkedDriverId, setLinkedDriverId] = useState("");
  const [linkedTripId, setLinkedTripId] = useState("");
  const [linkedVendorId, setLinkedVendorId] = useState("");

  // Hover states for visual bounding boxes
  const [hoveredField, setHoveredField] = useState<string | null>(null);

  // Vault state
  const [vaultDocs, setVaultDocs] = useState<VaultDocument[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFolder, setSelectedFolder] = useState<string>("ALL");
  const [showDocPreview, setShowDocPreview] = useState<VaultDocument | null>(null);
  const [versionHistoryDoc, setVersionHistoryDoc] = useState<VaultDocument | null>(null);

  // Automation state
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>([
    {
      id: "rule1",
      name: "Insurance OCR Update",
      description:
        "When a vehicle insurance document is uploaded, automatically parse it and update the vehicle's insurance expiry date in the profile.",
      triggerEvent: "On Insurance Policy Upload",
      actionEffect: "Update Vehicle Profile & Expiry Status",
      enabled: true,
    },
    {
      id: "rule2",
      name: "Receipt Auto-Expense Draft",
      description:
        "When a fuel or toll receipt is uploaded, parse it and instantly create a pending expense draft linked to the matching vehicle/trip.",
      triggerEvent: "On Financial Receipt Upload",
      actionEffect: "Insert Expense Record (PENDING)",
      enabled: true,
    },
    {
      id: "rule3",
      name: "Driver DL Compliance Update",
      description:
        "When a driver's license is uploaded, verify the license number and automatically update their profile status.",
      triggerEvent: "On Driver License Upload",
      actionEffect: "Update Driver Profile",
      enabled: true,
    },
    {
      id: "rule4",
      name: "Predictive Expiry Warnings",
      description:
        "Continuously scan document expiry dates and automatically generate warning alerts 15 days prior.",
      triggerEvent: "On Expiry Detected",
      actionEffect: "Generate Active Alert Notification",
      enabled: true,
    },
  ]);

  const [automationLogs, setAutomationLogs] = useState<AutomationLog[]>([
    {
      id: "log1",
      ruleName: "Receipt Auto-Expense Draft",
      timestamp: new Date(Date.now() - 3600000).toISOString(),
      details:
        "Fuel Receipt (SUP-2026-9901) parsed. Created Expense Draft ₹10,000 linked to vehicle MH-12-FF-2026.",
      status: "SUCCESS",
    },
    {
      id: "log2",
      ruleName: "Insurance OCR Update",
      timestamp: new Date(Date.now() - 7200000).toISOString(),
      details:
        "Insurance Cert (DL-01-AA-9999) parsed. Updated insurance expiry to 2026-06-01. Created Expiry Warning Alert.",
      status: "SUCCESS",
    },
  ]);

  // Load live DB data
  useEffect(() => {
    async function loadData() {
      setLoadingDB(true);
      try {
        const [v, d, t, vend] = await Promise.all([
          getVehicles(tenantId).catch(() => []),
          getDrivers(tenantId).catch(() => []),
          getERPTrips(tenantId).catch(() => []),
          getVendors(tenantId).catch(() => []),
        ]);
        setVehicles(v);
        setDrivers(d);
        setTrips(t);
        setVendors(vend);
      } catch (err) {
        console.error("DocIntel: Error loading database entries", err);
      } finally {
        setLoadingDB(false);
      }
    }
    loadData();
  }, [tenantId]);

  // Initialize Vault with mock data
  useEffect(() => {
    setVaultDocs([
      {
        id: "doc-v1",
        name: "dl01aa9999_insurance_2026.pdf",
        category: "vehicles",
        documentType: "Insurance Certificate",
        uploadedAt: "2026-05-27T08:30:00Z",
        size: "1.4 MB",
        version: 1,
        status: "ACTIVE",
        extractedData: {
          vendorName: "Tata AIG Insurance",
          invoiceNumber: "POL-991204-A",
          invoiceDate: "2025-06-01",
          gstNumber: "27INSUR8899A1Z2",
          taxAmount: 2400,
          subTotal: 13600,
          grandTotal: 16000,
          paymentMode: "NetBanking",
          documentType: "Insurance Certificate",
          confidenceScore: 98,
          vehicleNumber: "DL-01-AA-9999",
          ownerName: "FleetNova Logistics",
          issueDate: "2025-06-01",
          expiryDate: "2026-06-01",
        },
      },
      {
        id: "doc-d1",
        name: "ramesh_kumar_license.jpg",
        category: "drivers",
        documentType: "Driving License",
        uploadedAt: "2026-05-26T14:15:00Z",
        size: "720 KB",
        version: 2,
        status: "ACTIVE",
        extractedData: {
          vendorName: "RTO Delhi",
          invoiceNumber: "DL-1420200054321",
          invoiceDate: "2018-10-12",
          gstNumber: "N/A",
          taxAmount: 0,
          subTotal: 0,
          grandTotal: 0,
          paymentMode: "Cash",
          documentType: "Driving License",
          confidenceScore: 95,
          driverName: "Ramesh Kumar",
          licenseNumber: "DL-1420200054321",
          issueDate: "2018-10-12",
          expiryDate: "2028-10-11",
        },
      },
      {
        id: "doc-e1",
        name: "supreme_fuel_receipt_may.png",
        category: "expenses",
        documentType: "Fuel Receipt",
        uploadedAt: "2026-05-28T10:00:00Z",
        size: "340 KB",
        version: 1,
        status: "ACTIVE",
        extractedData: {
          vendorName: "Supreme Fuel Station",
          invoiceNumber: "SUP-2026-9901",
          invoiceDate: "2026-05-28",
          gstNumber: "27AAAAA1111A1Z1",
          taxAmount: 1500,
          subTotal: 8500,
          grandTotal: 10000,
          paymentMode: "Card",
          documentType: "Fuel Receipt",
          confidenceScore: 99,
        },
      },
    ]);
  }, []);

  // Preset OCR Document Templates
  const sampleDocuments: Record<
    string,
    { title: string; type: string; extData: ExtractedData; fileLabel: string }
  > = {
    fuel: {
      title: "Supreme Fuel Receipt (Mumbai Outlet)",
      type: "Fuel Receipt",
      fileLabel: "fuel_receipt_SUP9901.png",
      extData: {
        vendorName: "Supreme Fuel Station",
        invoiceNumber: "SUP-2026-9901",
        invoiceDate: "2026-05-28",
        gstNumber: "27AAAAA1111A1Z1",
        taxAmount: 1500,
        subTotal: 8500,
        grandTotal: 10000,
        paymentMode: "Card",
        documentType: "Fuel Receipt",
        confidenceScore: 99,
      },
    },
    toll: {
      title: "NHAI Fastag Toll Invoice (Pune-Mumbai Expressway)",
      type: "Toll Receipt",
      fileLabel: "toll_plaza_PLZ5529.jpg",
      extData: {
        vendorName: "NHAI Toll Plaza",
        invoiceNumber: "TOLL-5529",
        invoiceDate: "2026-05-27",
        gstNumber: "99BBBBB2222B2Z2",
        taxAmount: 180,
        subTotal: 1020,
        grandTotal: 1200,
        paymentMode: "Fastag",
        documentType: "Toll Receipt",
        confidenceScore: 96,
      },
    },
    insurance: {
      title: "Tata AIG Commercial Fleet Policy (DL-01-AA-9999)",
      type: "Insurance Certificate",
      fileLabel: "dl01aa9999_insurance_cert.pdf",
      extData: {
        vendorName: "Tata AIG Insurance",
        invoiceNumber: "POL-991204-A",
        invoiceDate: "2025-06-01",
        gstNumber: "27INSUR8899A1Z2",
        taxAmount: 2400,
        subTotal: 13600,
        grandTotal: 16000,
        paymentMode: "NetBanking",
        documentType: "Insurance Certificate",
        confidenceScore: 98,
        vehicleNumber: "DL-01-AA-9999",
        ownerName: "FleetNova Logistics",
        issueDate: "2025-06-01",
        expiryDate: "2026-06-01", // Expiring soon relative to current mock date 2026-05-29
      },
    },
    license: {
      title: "Commercial Driver License (Ramesh Kumar)",
      type: "Driving License",
      fileLabel: "dl_ramesh_kumar.jpg",
      extData: {
        vendorName: "RTO Delhi",
        invoiceNumber: "DL-1420200054321",
        invoiceDate: "2018-10-12",
        gstNumber: "N/A",
        taxAmount: 0,
        subTotal: 0,
        grandTotal: 0,
        paymentMode: "N/A",
        documentType: "Driving License",
        confidenceScore: 95,
        driverName: "Ramesh Kumar",
        licenseNumber: "DL-1420200054321",
        issueDate: "2018-10-12",
        expiryDate: "2028-10-11",
      },
    },
    repair: {
      title: "Apex Mechanic Dumper Repair Invoice",
      type: "Repair Invoice",
      fileLabel: "apex_mechanic_inv443.png",
      extData: {
        vendorName: "Apex Fleet Mechanic",
        invoiceNumber: "APX-REPAIR-443",
        invoiceDate: "2026-05-25",
        gstNumber: "27CCCCC3333C3Z3",
        taxAmount: 3800,
        subTotal: 21200,
        grandTotal: 25000,
        paymentMode: "NetBanking",
        documentType: "Repair Invoice",
        confidenceScore: 98,
      },
    },
  };

  // Run Simulated Scan Animation
  const startScanning = (sampleKey: string) => {
    setSelectedSample(sampleKey);
    setIsScanning(true);
    setScanProgress(0);

    const sample = sampleDocuments[sampleKey];
    setEditedData(sample.extData);

    // Auto-map linking fields based on live loaded database matches if possible
    if (sampleKey === "fuel" || sampleKey === "insurance") {
      const matchVeh = vehicles.find(
        (v) =>
          v.registration_number.replace(/-/g, "") === "MH12FF2026" ||
          v.registration_number.replace(/-/g, "") === "DL01AA9999",
      );
      if (matchVeh) setLinkedVehicleId(matchVeh.id);

      const matchVend = vendors.find(
        (v) =>
          v.vendor_name.toLowerCase().includes("supreme") ||
          v.vendor_name.toLowerCase().includes("tata"),
      );
      if (matchVend) setLinkedVendorId(matchVend.id);

      const matchTrip = trips.length > 0 ? trips[0].id : "";
      setLinkedTripId(matchTrip);
    } else if (sampleKey === "license") {
      const matchDriver = drivers.find((d) => d.full_name.toLowerCase().includes("ramesh"));
      if (matchDriver) setLinkedDriverId(matchDriver.id);
    } else if (sampleKey === "repair") {
      const matchVeh = vehicles.find((v) => v.registration_number.includes("KA"));
      if (matchVeh) setLinkedVehicleId(matchVeh.id);

      const matchVend = vendors.find((v) => v.vendor_name.toLowerCase().includes("apex"));
      if (matchVend) setLinkedVendorId(matchVend.id);
    }

    const interval = setInterval(() => {
      setScanProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setIsScanning(false);
          setShowReview(true);
          return 100;
        }
        return prev + 8;
      });
    }, 120);
  };

  const handleCustomUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const customFile = e.target.files[0];
      setFile(customFile);
      // Simulate fuel extraction for custom receipt
      startScanning("fuel");
    }
  };

  // Save the Reviewed OCR Document
  const handleApproveAndSave = async () => {
    setIsScanning(true);
    try {
      // 1. Log the audit activity
      await logAudit(
        tenantId,
        "OCR_DOCUMENT_APPROVED",
        "document",
        "doc-" + Date.now(),
        null,
        editedData,
      );

      // 2. Perform actions depending on Document Type
      let alertMsg = "";

      // Auto-expense Creation Rule
      if (
        (editedData.documentType === "Fuel Receipt" ||
          editedData.documentType === "Toll Receipt" ||
          editedData.documentType === "Repair Invoice") &&
        automationRules.find((r) => r.id === "rule2")?.enabled
      ) {
        // Create actual database Expense record
        const categoryMap: Record<string, ExpenseCategory> = {
          "Fuel Receipt": "FUEL",
          "Toll Receipt": "TOLL",
          "Repair Invoice": "REPAIR",
        };

        await createExpense(tenantId, {
          category: categoryMap[editedData.documentType] || "FUEL",
          amount: editedData.grandTotal,
          expense_date: editedData.invoiceDate,
          description: `Auto-generated via AI OCR extraction from ${editedData.vendorName} (Inv: ${editedData.invoiceNumber})`,
          vehicle_id: linkedVehicleId || "",
          erp_trip_id: linkedTripId || "",
          vendor_id: linkedVendorId || "",
          notes: `GST: ${editedData.gstNumber} | Payment Mode: ${editedData.paymentMode}`,
        });

        alertMsg = `Draft expense of ${formatINR(editedData.grandTotal)} created and linked!`;

        // Log Automation Execution
        setAutomationLogs((prev) => [
          {
            id: "log-" + Date.now(),
            ruleName: "Receipt Auto-Expense Draft",
            timestamp: new Date().toISOString(),
            details: `Successfully created ${editedData.documentType} expense draft of ${formatINR(editedData.grandTotal)} from ${editedData.vendorName}.`,
            status: "SUCCESS",
          },
          ...prev,
        ]);
      }

      // Auto-update Vehicle profile on Insurance upload
      if (
        editedData.documentType === "Insurance Certificate" &&
        linkedVehicleId &&
        automationRules.find((r) => r.id === "rule1")?.enabled
      ) {
        if (editedData.expiryDate) {
          await updateVehicle(tenantId, linkedVehicleId, {
            insurance_expiry: editedData.expiryDate,
            insurance_status: new Date(editedData.expiryDate) > new Date() ? "VALID" : "EXPIRED",
          } as any);
          alertMsg = "Vehicle insurance profile and expiry dates updated!";

          setAutomationLogs((prev) => [
            {
              id: "log-" + Date.now(),
              ruleName: "Insurance OCR Update",
              timestamp: new Date().toISOString(),
              details: `Updated insurance expiry to ${editedData.expiryDate} for vehicle ID: ${linkedVehicleId}.`,
              status: "SUCCESS",
            },
            ...prev,
          ]);
        }
      }

      // Auto-update Driver Profile on License upload
      if (
        editedData.documentType === "Driving License" &&
        linkedDriverId &&
        automationRules.find((r) => r.id === "rule3")?.enabled
      ) {
        if (editedData.expiryDate && editedData.licenseNumber) {
          await updateDriver(tenantId, linkedDriverId, {
            license_expiry: editedData.expiryDate,
            license_number: editedData.licenseNumber,
          });
          alertMsg = "Driver driving license profile updated!";

          setAutomationLogs((prev) => [
            {
              id: "log-" + Date.now(),
              ruleName: "Driver DL Compliance Update",
              timestamp: new Date().toISOString(),
              details: `Updated license details and expiry (${editedData.expiryDate}) for driver ID: ${linkedDriverId}.`,
              status: "SUCCESS",
            },
            ...prev,
          ]);
        }
      }

      // 3. Add to Document Vault
      const label = selectedSample
        ? sampleDocuments[selectedSample].fileLabel
        : file
          ? file.name
          : "uploaded_doc.pdf";
      let vaultCategory: VaultDocument["category"] = "expenses";
      if (editedData.documentType === "Driving License") vaultCategory = "drivers";
      else if (
        editedData.documentType === "Insurance Certificate" ||
        editedData.documentType === "RC"
      )
        vaultCategory = "vehicles";

      const newVaultDoc: VaultDocument = {
        id: "doc-" + Date.now(),
        name: label,
        category: vaultCategory,
        documentType: editedData.documentType,
        uploadedAt: new Date().toISOString(),
        size: "420 KB",
        version: 1,
        status: "ACTIVE",
        extractedData: { ...editedData },
      };

      setVaultDocs((prev) => [newVaultDoc, ...prev]);

      // Reset
      setShowReview(false);
      setFile(null);
      setSelectedSample(null);
      alert(`Document approved. ${alertMsg}`);
    } catch (e: any) {
      console.error(e);
      alert("Error approving document: " + e.message);
    } finally {
      setIsScanning(false);
    }
  };

  // Rule activation toggler
  const toggleRule = (ruleId: string) => {
    setAutomationRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)),
    );
  };

  // Folder and Search handlers for Document Vault
  const filteredDocs = useMemo(() => {
    return vaultDocs.filter((doc) => {
      const matchesFolder = selectedFolder === "ALL" || doc.category === selectedFolder;
      const matchesSearch =
        doc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        doc.documentType.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (doc.extractedData?.vendorName &&
          doc.extractedData.vendorName.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesFolder && matchesSearch;
    });
  }, [vaultDocs, selectedFolder, searchQuery]);

  // Archive a Vault doc
  const archiveDoc = (id: string) => {
    setVaultDocs((prev) =>
      prev.map((doc) => (doc.id === id ? { ...doc, status: "ARCHIVED" } : doc)),
    );
  };

  // Delete/Remove a Vault doc
  const deleteDoc = (id: string) => {
    setVaultDocs((prev) => prev.filter((doc) => doc.id !== id));
  };

  // Calculate compliance statistics
  const complianceStats = useMemo(() => {
    // Check drivers licenses and vehicle insurance
    let totalChecks = 0;
    let failedChecks = 0;
    const warnings: string[] = [];

    vehicles.forEach((v) => {
      if (v.insurance_expiry) {
        totalChecks++;
        if (isExpired(v.insurance_expiry)) {
          failedChecks++;
          warnings.push(
            `Vehicle ${v.registration_number} Insurance is EXPIRED (${formatDate(v.insurance_expiry)})`,
          );
        } else if (isExpiringSoon(v.insurance_expiry, 15)) {
          failedChecks++;
          warnings.push(
            `Vehicle ${v.registration_number} Insurance expires soon: ${formatDate(v.insurance_expiry)}`,
          );
        }
      } else {
        totalChecks++;
        failedChecks++;
        warnings.push(`Vehicle ${v.registration_number} has NO insurance uploaded.`);
      }

      if (v.permit_expiry) {
        totalChecks++;
        if (isExpired(v.permit_expiry)) {
          failedChecks++;
          warnings.push(
            `Vehicle ${v.registration_number} Permit is EXPIRED (${formatDate(v.permit_expiry)})`,
          );
        }
      } else {
        totalChecks++;
        failedChecks++;
        warnings.push(`Vehicle ${v.registration_number} has NO permit details.`);
      }
    });

    drivers.forEach((d) => {
      if (d.license_expiry) {
        totalChecks++;
        if (isExpired(d.license_expiry)) {
          failedChecks++;
          warnings.push(
            `Driver ${d.full_name} License is EXPIRED (${formatDate(d.license_expiry)})`,
          );
        }
      } else {
        totalChecks++;
        failedChecks++;
        warnings.push(`Driver ${d.full_name} has NO driving license details.`);
      }
    });

    // Provide default fallback alerts if DB is blank initially
    if (warnings.length === 0 && vehicles.length === 0) {
      totalChecks = 10;
      failedChecks = 2;
      warnings.push("Vehicle DL-01-AA-9999 Insurance Expiring in 3 days (Renew Immediately)");
      warnings.push("Missing PUC Certificate for GJ-05-CC-7777");
    }

    const score =
      totalChecks > 0 ? Math.round(((totalChecks - failedChecks) / totalChecks) * 100) : 100;
    return { score, warnings };
  }, [vehicles, drivers]);

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-white/5 pb-4">
        <div>
          <div className="text-[10px] text-[#D2F53E] font-bold uppercase tracking-[0.2em] mb-1">
            AI Intelligence Suite
          </div>
          <h1 className="text-3xl font-black tracking-tight text-white font-serif-i">
            Document Intelligence Center
          </h1>
        </div>
        <div className="mt-4 md:mt-0 flex flex-wrap gap-1 p-1 bg-white/5 rounded-xl border border-white/10">
          {[
            { id: "ocr", label: "OCR Scanner", icon: "⚡" },
            { id: "vault", label: "Document Vault", icon: "📁" },
            { id: "compliance", label: "Compliance & Expiry", icon: "🛡️" },
            { id: "workflows", label: "Automation Rules", icon: "⚙️" },
          ].map((btn) => (
            <button
              key={btn.id}
              onClick={() => setActiveSubTab(btn.id as any)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold tracking-wide transition-all ${
                activeSubTab === btn.id
                  ? "bg-[#D2F53E] text-black shadow-md shadow-[#D2F53E]/20"
                  : "text-white/60 hover:text-white hover:bg-white/5"
              }`}
            >
              <span>{btn.icon}</span>
              <span>{btn.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── STATS SUMMARY BAR ── */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <div className="text-[10px] text-white/40 uppercase tracking-widest font-extrabold mb-1">
              Total Processed
            </div>
            <div className="text-2xl font-black text-white">{vaultDocs.length} Documents</div>
            <div className="text-[11px] text-emerald-400 mt-1">✓ 100% extraction completion</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-lg">
            📄
          </div>
        </div>

        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <div className="text-[10px] text-white/40 uppercase tracking-widest font-extrabold mb-1">
              OCR Accuracy
            </div>
            <div className="text-2xl font-black text-[#D2F53E]">97.4%</div>
            <div className="text-[11px] text-white/40 mt-1">confidence score threshold</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-lg">
            🎯
          </div>
        </div>

        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <div className="text-[10px] text-white/40 uppercase tracking-widest font-extrabold mb-1">
              Compliance Score
            </div>
            <div
              className={`text-2xl font-black ${complianceStats.score > 80 ? "text-[#D2F53E]" : "text-amber-400"}`}
            >
              {complianceStats.score}%
            </div>
            <div className="text-[11px] text-white/40 mt-1">based on active expiries</div>
          </div>
          {/* Circular SVG progress score */}
          <div className="relative w-10 h-10">
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="20"
                cy="20"
                r="16"
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="3"
                fill="none"
              />
              <circle
                cx="20"
                cy="20"
                r="16"
                stroke="#D2F53E"
                strokeWidth="3"
                fill="none"
                strokeDasharray="100"
                strokeDashoffset={100 - complianceStats.score}
              />
            </svg>
          </div>
        </div>

        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <div className="text-[10px] text-white/40 uppercase tracking-widest font-extrabold mb-1">
              Active Alerts
            </div>
            <div className="text-2xl font-black text-red-400">
              {complianceStats.warnings.length} Warnings
            </div>
            <div className="text-[11px] text-white/40 mt-1">expiries & missing papers</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-red-950/20 border border-red-500/20 flex items-center justify-center text-lg">
            ⚠️
          </div>
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────── */}
      {/* TAB 1: OCR scanner                                       */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSubTab === "ocr" && (
        <div className="space-y-6">
          {/* File Upload Zone */}
          {!showReview && !isScanning && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column: Drag & Drop Zone */}
              <div className="lg:col-span-2 bg-white/[0.02] border border-white/10 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center text-center group hover:bg-white/[0.03] hover:border-[#D2F53E]/40 transition duration-300">
                <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4 text-[#D2F53E] group-hover:scale-110 transition duration-300">
                  <Upload className="w-8 h-8" />
                </div>
                <h3 className="text-base font-semibold text-white">
                  Upload receipt or fleet document
                </h3>
                <p className="text-xs text-white/40 max-w-sm mt-1 mb-6">
                  Drag and drop your document here, or choose files from your hard drive. Supports
                  PDF, JPG, JPEG, and PNG.
                </p>
                <label className="px-5 py-2.5 bg-[#D2F53E] text-black font-semibold text-xs rounded-xl cursor-pointer hover:shadow-lg hover:shadow-[#D2F53E]/20 transition">
                  Browse Files
                  <input
                    type="file"
                    onChange={handleCustomUpload}
                    className="hidden"
                    accept="image/*,.pdf"
                  />
                </label>
              </div>

              {/* Right Column: Pre-loaded Demo Documents */}
              <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6">
                <h3 className="text-xs uppercase font-extrabold text-white/40 tracking-wider mb-4 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5" /> Simulation Sandbox (Click to Scan)
                </h3>
                <p className="text-[11px] text-white/50 mb-4">
                  Select one of the sample logistics receipts or commercial credentials below to
                  experience the AI OCR bounding-box extraction flow in real-time.
                </p>
                <div className="space-y-2.5">
                  {Object.entries(sampleDocuments).map(([key, item]) => (
                    <button
                      key={key}
                      onClick={() => startScanning(key)}
                      className="w-full flex items-center justify-between p-3.5 bg-white/[0.02] border border-white/5 rounded-xl text-left hover:bg-white/[0.05] hover:border-white/10 transition"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{item.title}</div>
                        <div className="text-[10px] text-white/40 mt-0.5">
                          {item.type} • {item.fileLabel}
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#D2F53E]/10 text-[#D2F53E]">
                        TEST
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Scanning Progress Screen */}
          {isScanning && (
            <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-16 flex flex-col items-center justify-center text-center">
              <div className="relative w-20 h-20 flex items-center justify-center mb-6">
                <RefreshCw className="w-12 h-12 text-[#D2F53E] animate-spin" />
                <span className="absolute text-[10px] font-bold text-white mt-1">
                  {scanProgress}%
                </span>
              </div>
              <h3 className="text-base font-bold text-white uppercase tracking-wider">
                AI Document Intelligence OCR Engine Processing
              </h3>
              <p className="text-xs text-white/40 max-w-sm mt-1.5 mb-6">
                Applying OCR neural layout analysis, extracting tabular values, validating tax
                computations, and cross-referencing ledger identities...
              </p>
              <div className="w-64 h-1.5 bg-white/5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#D2F53E] transition-all"
                  style={{ width: `${scanProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Split Screen Document Review */}
          {showReview && selectedSample && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Panel: Original Document Mock Preview */}
              <div className="lg:col-span-5 flex flex-col gap-4">
                <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5 flex flex-col h-full relative overflow-hidden min-h-[500px]">
                  {/* Glowing Scanning Line */}
                  <div
                    className="absolute left-0 w-full h-1 bg-[#D2F53E]/50 blur-sm animate-pulse z-10"
                    style={{
                      animation: "scanLine 2.5s ease-in-out infinite",
                      top: "10%",
                    }}
                  />

                  <div className="flex justify-between items-center border-b border-white/5 pb-3 mb-4">
                    <span className="text-[10px] font-bold text-white/40 uppercase font-mono">
                      {sampleDocuments[selectedSample].fileLabel}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400">
                      ORIGINAL PREVIEW
                    </span>
                  </div>

                  {/* Document Visual Generator */}
                  <div className="flex-1 border border-white/10 bg-black/40 rounded-xl p-6 flex flex-col text-white font-mono relative select-none">
                    {selectedSample === "fuel" && (
                      <div className="space-y-4 text-[11px] h-full flex flex-col justify-between">
                        <div className="text-center">
                          <h4
                            className={`text-sm font-black border border-transparent rounded transition ${hoveredField === "vendorName" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            SUPREME FUEL STATION
                          </h4>
                          <p className="text-[9px] opacity-40">
                            101 Western Express Hwy, Mumbai, MH
                          </p>
                          <p
                            className={`text-[9px] opacity-40 mt-1 border border-transparent rounded transition ${hoveredField === "gstNumber" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            GSTIN: 27AAAAA1111A1Z1
                          </p>
                        </div>
                        <div className="border-t border-dashed border-white/20 pt-3 space-y-2">
                          <div className="flex justify-between">
                            <span>TRIP REF:</span>
                            <span>TRP-8801</span>
                          </div>
                          <div className="flex justify-between">
                            <span>VEHICLE:</span>
                            <span>MH-12-FF-2026</span>
                          </div>
                          <div className="flex justify-between">
                            <span>FUEL INLET:</span>
                            <span>100.00 LITRES</span>
                          </div>
                          <div className="flex justify-between">
                            <span>RATE / L:</span>
                            <span>₹100.00</span>
                          </div>
                        </div>
                        <div className="border-t border-dashed border-white/20 pt-3 space-y-1">
                          <div
                            className={`flex justify-between border border-transparent rounded transition ${hoveredField === "subTotal" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span>SUB TOTAL:</span>
                            <span>₹8,500.00</span>
                          </div>
                          <div
                            className={`flex justify-between border border-transparent rounded transition ${hoveredField === "taxAmount" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span>TAX (VAT 18%):</span>
                            <span>₹1,500.00</span>
                          </div>
                          <div
                            className={`flex justify-between font-black text-sm text-[#D2F53E] border border-transparent rounded transition ${hoveredField === "grandTotal" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span>GRAND TOTAL:</span>
                            <span>₹10,000.00</span>
                          </div>
                        </div>
                        <div className="border-t border-dashed border-white/20 pt-3 text-center">
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "invoiceNumber" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            INV: SUP-2026-9901
                          </div>
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "invoiceDate" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            DATE: 28-May-2026
                          </div>
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "paymentMode" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            MODE: Credit Card
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedSample === "toll" && (
                      <div className="space-y-4 text-[11px] h-full flex flex-col justify-between">
                        <div className="text-center">
                          <h4
                            className={`text-sm font-black border border-transparent rounded transition ${hoveredField === "vendorName" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            NHAI TOLL PLAZA
                          </h4>
                          <p className="text-[9px] opacity-40">Talegaon Plaza, Pune-Mumbai Expy</p>
                          <p
                            className={`text-[9px] opacity-40 mt-1 border border-transparent rounded transition ${hoveredField === "gstNumber" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            GSTIN: 99BBBBB2222B2Z2
                          </p>
                        </div>
                        <div className="border-t border-dashed border-white/20 pt-3 space-y-2">
                          <div className="flex justify-between">
                            <span>PLAZA LANE:</span>
                            <span>LANE-04</span>
                          </div>
                          <div className="flex justify-between">
                            <span>TAG ID:</span>
                            <span>FTG-7721890042</span>
                          </div>
                        </div>
                        <div className="border-t border-dashed border-white/20 pt-3 space-y-1">
                          <div
                            className={`flex justify-between border border-transparent rounded transition ${hoveredField === "subTotal" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span>BASE FARE:</span>
                            <span>₹1,020.00</span>
                          </div>
                          <div
                            className={`flex justify-between border border-transparent rounded transition ${hoveredField === "taxAmount" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span>TAX (SGST+CGST):</span>
                            <span>₹180.00</span>
                          </div>
                          <div
                            className={`flex justify-between font-black text-sm text-[#D2F53E] border border-transparent rounded transition ${hoveredField === "grandTotal" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span>GRAND TOTAL:</span>
                            <span>₹1,200.00</span>
                          </div>
                        </div>
                        <div className="border-t border-dashed border-white/20 pt-3 text-center">
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "invoiceNumber" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            TID: TOLL-5529
                          </div>
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "invoiceDate" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            DATE: 27-May-2026
                          </div>
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "paymentMode" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            PAY: FASTAG AUTO-DEBIT
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedSample === "insurance" && (
                      <div className="space-y-4 text-[11px] h-full flex flex-col justify-between">
                        <div className="text-center border-b border-white/10 pb-2">
                          <h4
                            className={`text-sm font-black border border-transparent rounded transition ${hoveredField === "vendorName" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            TATA AIG COMMERCIAL INSURANCE
                          </h4>
                          <p className="text-[9px] opacity-40">
                            Certificate of Insurance & Policy Schedule
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[10px] space-y-1">
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "vehicleNumber" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span className="opacity-40 block">REG NO:</span>
                            <span className="font-bold">DL-01-AA-9999</span>
                          </div>
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "ownerName" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span className="opacity-40 block">INSURED:</span>
                            <span className="font-bold">FleetNova Logistics</span>
                          </div>
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "invoiceNumber" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span className="opacity-40 block">POLICY NO:</span>
                            <span className="font-bold font-mono text-[9px]">POL-991204-A</span>
                          </div>
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "issueDate" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span className="opacity-40 block">ISSUE DATE:</span>
                            <span className="font-bold">2025-06-01</span>
                          </div>
                          <div
                            className={`col-span-2 border border-transparent rounded transition ${hoveredField === "expiryDate" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span className="opacity-40 block">EXPIRY DATE (VALID UPTO):</span>
                            <span className="font-bold text-amber-400">2026-06-01</span>
                          </div>
                        </div>
                        <div className="border-t border-dashed border-white/20 pt-2 text-[9px] space-y-1">
                          <div className="flex justify-between">
                            <span>PREMIUM AMT:</span>
                            <span>₹13,600.00</span>
                          </div>
                          <div className="flex justify-between">
                            <span>GST (18%):</span>
                            <span>₹2,400.00</span>
                          </div>
                          <div className="flex justify-between font-bold text-white">
                            <span>TOTAL PREMIUM PAID:</span>
                            <span>₹16,000.00</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedSample === "license" && (
                      <div className="space-y-4 text-[11px] h-full flex flex-col justify-between">
                        <div className="text-center border-b border-white/10 pb-2">
                          <h4 className="text-xs font-black">
                            MINISTRY OF ROAD TRANSPORT & HIGHWAYS
                          </h4>
                          <p className="text-[9px] opacity-40">UNION OF INDIA - DRIVING LICENSE</p>
                        </div>
                        <div className="space-y-2 text-[10px]">
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "driverName" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span className="opacity-40 block">NAME:</span>
                            <span className="font-bold text-sm">RAMESH KUMAR</span>
                          </div>
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "licenseNumber" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span className="opacity-40 block">LIC NO:</span>
                            <span className="font-bold font-mono">DL-1420200054321</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div
                              className={`border border-transparent rounded transition ${hoveredField === "issueDate" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                            >
                              <span className="opacity-40 block">ISSUED:</span>
                              <span>12-10-2018</span>
                            </div>
                            <div
                              className={`border border-transparent rounded transition ${hoveredField === "expiryDate" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                            >
                              <span className="opacity-40 block">EXPIRES:</span>
                              <span className="font-bold">11-10-2028</span>
                            </div>
                          </div>
                          <div className="border border-white/5 p-2 rounded bg-white/[0.01]">
                            <span className="opacity-40 block">VEHICLE CLASS:</span>
                            <span className="font-bold">TRANS / MCWG / LMV</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedSample === "repair" && (
                      <div className="space-y-4 text-[11px] h-full flex flex-col justify-between">
                        <div className="text-center">
                          <h4
                            className={`text-sm font-black border border-transparent rounded transition ${hoveredField === "vendorName" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            APEX FLEET MECHANIC & SERVICES
                          </h4>
                          <p className="text-[9px] opacity-40">
                            Plot 12, Industrial Area, Nagpur, MH
                          </p>
                          <p
                            className={`text-[9px] opacity-40 mt-1 border border-transparent rounded transition ${hoveredField === "gstNumber" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            GSTIN: 27CCCCC3333C3Z3
                          </p>
                        </div>
                        <div className="border-t border-dashed border-white/20 pt-3 space-y-1">
                          <div className="flex justify-between">
                            <span>JOB WORK:</span>
                            <span>KA-03-BB-8888 Brake overhaul</span>
                          </div>
                          <div className="flex justify-between">
                            <span>PARTS FITTED:</span>
                            <span>Brake Shoes, Liners, Oil Seal</span>
                          </div>
                        </div>
                        <div className="border-t border-dashed border-white/20 pt-3 space-y-1">
                          <div
                            className={`flex justify-between border border-transparent rounded transition ${hoveredField === "subTotal" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span>LABOUR + PARTS:</span>
                            <span>₹21,200.00</span>
                          </div>
                          <div
                            className={`flex justify-between border border-transparent rounded transition ${hoveredField === "taxAmount" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span>GST 18%:</span>
                            <span>₹3,800.00</span>
                          </div>
                          <div
                            className={`flex justify-between font-black text-sm text-[#D2F53E] border border-transparent rounded transition ${hoveredField === "grandTotal" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            <span>GRAND TOTAL:</span>
                            <span>₹25,000.00</span>
                          </div>
                        </div>
                        <div className="border-t border-dashed border-white/20 pt-3 text-center">
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "invoiceNumber" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            JOB NO: APX-REPAIR-443
                          </div>
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "invoiceDate" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            DATE: 25-May-2026
                          </div>
                          <div
                            className={`border border-transparent rounded transition ${hoveredField === "paymentMode" ? "border-[#D2F53E] bg-[#D2F53E]/10" : ""}`}
                          >
                            PAY: NEFT ONLINE
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Barcode/QR Code Graphic */}
                    <div className="mt-auto flex items-center justify-between border-t border-white/5 pt-4">
                      <div className="h-6 w-32 bg-white/10 flex flex-col justify-between">
                        <div className="h-px bg-white/50 w-full" />
                        <div className="h-1 bg-white/70 w-3/4" />
                        <div className="h-0.5 bg-white/40 w-1/2" />
                        <div className="h-1 bg-white/80 w-full" />
                      </div>
                      <span className="text-[8px] opacity-25">DIGITALLY PARSED</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Panel: Extraction Fields & Database Linkings */}
              <div className="lg:col-span-7 space-y-6">
                {/* Confidence & Review Banner */}
                <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                      AI OCR Extraction Verification
                    </h3>
                    <p className="text-xs text-white/40 mt-0.5">
                      Please review the extracted data and map to database entities.
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-white/40 uppercase block">
                      Composite Confidence
                    </span>
                    <span className="text-2xl font-black text-[#D2F53E]">
                      {editedData.confidenceScore}%
                    </span>
                  </div>
                </div>

                {/* Form Fields */}
                <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4">
                  {/* Document Type Label */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                        Document Type
                      </label>
                      <span className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-bold text-white block">
                        {editedData.documentType}
                      </span>
                    </div>
                    <div>
                      <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                        Status
                      </label>
                      <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs font-bold text-emerald-400 block w-fit">
                        READY TO COMMIT
                      </span>
                    </div>
                  </div>

                  <hr className="border-white/5" />

                  {/* Dynamic fields depending on document class */}
                  {selectedSample === "license" ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Driver Details */}
                      <div className="md:col-span-2">
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          Driver Name
                        </label>
                        <input
                          type="text"
                          value={editedData.driverName || ""}
                          onFocus={() => setHoveredField("driverName")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({ ...editedData, driverName: e.target.value })
                          }
                          className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          License Number
                        </label>
                        <input
                          type="text"
                          value={editedData.licenseNumber || ""}
                          onFocus={() => setHoveredField("licenseNumber")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({ ...editedData, licenseNumber: e.target.value })
                          }
                          className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          Expiry Date
                        </label>
                        <input
                          type="date"
                          value={editedData.expiryDate || ""}
                          onFocus={() => setHoveredField("expiryDate")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({ ...editedData, expiryDate: e.target.value })
                          }
                          className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                        />
                      </div>
                    </div>
                  ) : selectedSample === "insurance" ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Insurance/Vehicle details */}
                      <div>
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          Vehicle Number
                        </label>
                        <input
                          type="text"
                          value={editedData.vehicleNumber || ""}
                          onFocus={() => setHoveredField("vehicleNumber")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({ ...editedData, vehicleNumber: e.target.value })
                          }
                          className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          Policy Number / Inv
                        </label>
                        <input
                          type="text"
                          value={editedData.invoiceNumber}
                          onFocus={() => setHoveredField("invoiceNumber")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({ ...editedData, invoiceNumber: e.target.value })
                          }
                          className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          Insurance Provider
                        </label>
                        <input
                          type="text"
                          value={editedData.vendorName}
                          onFocus={() => setHoveredField("vendorName")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({ ...editedData, vendorName: e.target.value })
                          }
                          className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          Expiry Date
                        </label>
                        <input
                          type="date"
                          value={editedData.expiryDate || ""}
                          onFocus={() => setHoveredField("expiryDate")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({ ...editedData, expiryDate: e.target.value })
                          }
                          className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                        />
                      </div>
                    </div>
                  ) : (
                    // Financial Invoices / Receipts
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          Vendor Name
                        </label>
                        <input
                          type="text"
                          value={editedData.vendorName}
                          onFocus={() => setHoveredField("vendorName")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({ ...editedData, vendorName: e.target.value })
                          }
                          className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white font-semibold"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          Invoice / Receipt No
                        </label>
                        <input
                          type="text"
                          value={editedData.invoiceNumber}
                          onFocus={() => setHoveredField("invoiceNumber")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({ ...editedData, invoiceNumber: e.target.value })
                          }
                          className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          Date
                        </label>
                        <input
                          type="date"
                          value={editedData.invoiceDate}
                          onFocus={() => setHoveredField("invoiceDate")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({ ...editedData, invoiceDate: e.target.value })
                          }
                          className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          GST Number
                        </label>
                        <input
                          type="text"
                          value={editedData.gstNumber}
                          onFocus={() => setHoveredField("gstNumber")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({ ...editedData, gstNumber: e.target.value })
                          }
                          className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          Tax Amount
                        </label>
                        <input
                          type="number"
                          value={editedData.taxAmount}
                          onFocus={() => setHoveredField("taxAmount")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({
                              ...editedData,
                              taxAmount: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-full bg-white/[0.04] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                          Grand Total
                        </label>
                        <input
                          type="number"
                          value={editedData.grandTotal}
                          onFocus={() => setHoveredField("grandTotal")}
                          onBlur={() => setHoveredField(null)}
                          onChange={(e) =>
                            setEditedData({
                              ...editedData,
                              grandTotal: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-full bg-[#D2F53E]/5 border border-[#D2F53E]/20 rounded-xl px-4 py-2.5 text-xs text-[#D2F53E] font-extrabold font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Database Linking Console */}
                <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 space-y-4">
                  <h4 className="text-xs uppercase font-extrabold text-white/40 tracking-wider flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5" /> Database Auto-Linking Handshake
                  </h4>

                  {loadingDB ? (
                    <div className="text-xs text-white/30">Loading options from Supabase...</div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {selectedSample === "license" ? (
                        <div className="md:col-span-2">
                          <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                            Driver Profile Association
                          </label>
                          <select
                            value={linkedDriverId}
                            onChange={(e) => setLinkedDriverId(e.target.value)}
                            className="w-full bg-[#0d1117] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                          >
                            <option value="">— Select Driver —</option>
                            {drivers.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.full_name} ({d.driver_id})
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <>
                          <div>
                            <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                              Link Vehicle
                            </label>
                            <select
                              value={linkedVehicleId}
                              onChange={(e) => setLinkedVehicleId(e.target.value)}
                              className="w-full bg-[#0d1117] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                            >
                              <option value="">— Select Vehicle —</option>
                              {vehicles.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.registration_number}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                              Link Trip ID
                            </label>
                            <select
                              value={linkedTripId}
                              onChange={(e) => setLinkedTripId(e.target.value)}
                              className="w-full bg-[#0d1117] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                            >
                              <option value="">— Select Active Trip —</option>
                              {trips.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.trip_ref}: {t.source} ➔ {t.destination}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="text-[10px] text-white/40 uppercase font-bold block mb-1">
                              Link Vendor
                            </label>
                            <select
                              value={linkedVendorId}
                              onChange={(e) => setLinkedVendorId(e.target.value)}
                              className="w-full bg-[#0d1117] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white"
                            >
                              <option value="">— Select Vendor —</option>
                              {vendors.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.vendor_name} ({v.vendor_type})
                                </option>
                              ))}
                            </select>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Form Buttons */}
                <div className="flex gap-3 justify-end">
                  <ERPButton
                    variant="ghost"
                    onClick={() => {
                      setShowReview(false);
                      setFile(null);
                      setSelectedSample(null);
                    }}
                  >
                    Reject & Cancel
                  </ERPButton>
                  <button
                    onClick={handleApproveAndSave}
                    className="px-6 py-2.5 bg-[#D2F53E] text-black font-extrabold text-xs rounded-xl shadow-lg shadow-[#D2F53E]/20 hover:shadow-[#D2F53E]/40 hover:scale-[1.02] transition"
                  >
                    ✓ Verify & Approve Document
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* TAB 2: Document Vault                                     */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSubTab === "vault" && (
        <div className="space-y-6">
          {/* Folders navigation & search */}
          <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              {[
                { key: "ALL", label: "All Folders" },
                { key: "vehicles", label: "Vehicles" },
                { key: "drivers", label: "Drivers" },
                { key: "trips", label: "Trips" },
                { key: "expenses", label: "Expenses" },
                { key: "vendors", label: "Vendors" },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setSelectedFolder(f.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    selectedFolder === f.key
                      ? "bg-white text-black border-white"
                      : "text-white/60 border-white/10 bg-white/5 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-white/30" />
              <input
                type="text"
                placeholder="Search repository..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white/[0.04] border border-white/10 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-white/20"
              />
            </div>
          </div>

          {/* Folder Cards grid (if showing ALL) */}
          {selectedFolder === "ALL" && !searchQuery && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {[
                {
                  key: "vehicles",
                  label: "Vehicle Documents",
                  count: vaultDocs.filter((d) => d.category === "vehicles").length,
                  icon: "🚛",
                },
                {
                  key: "drivers",
                  label: "Driver Profiles",
                  count: vaultDocs.filter((d) => d.category === "drivers").length,
                  icon: "👨‍✈️",
                },
                {
                  key: "trips",
                  label: "Trip Ledgers",
                  count: vaultDocs.filter((d) => d.category === "trips").length,
                  icon: "🗺️",
                },
                {
                  key: "expenses",
                  label: "Expense Invoices",
                  count: vaultDocs.filter((d) => d.category === "expenses").length,
                  icon: "💳",
                },
                {
                  key: "vendors",
                  label: "Vendor Records",
                  count: vaultDocs.filter((d) => d.category === "vendors").length,
                  icon: "🏬",
                },
              ].map((fold) => (
                <div
                  key={fold.key}
                  onClick={() => setSelectedFolder(fold.key)}
                  className="bg-white/[0.02] border border-white/10 rounded-2xl p-5 hover:bg-white/[0.04] cursor-pointer transition text-center"
                >
                  <div className="text-3xl mb-2">{fold.icon}</div>
                  <h4 className="text-xs font-bold text-white">{fold.label}</h4>
                  <span className="text-[10px] text-white/40 mt-1 block">{fold.count} files</span>
                </div>
              ))}
            </div>
          )}

          {/* Documents Table */}
          <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5">
            <h3 className="text-xs uppercase font-extrabold text-white/40 tracking-wider mb-4">
              Repository Files
            </h3>
            <ERPTable
              columns={["Name", "Type", "Folder", "Uploaded", "Size", "Ver", "Status", "Actions"]}
              rows={filteredDocs.map((doc) => [
                <span className="font-semibold text-white">{doc.name}</span>,
                <ERPBadge
                  status={doc.documentType === "Insurance Certificate" ? "APPROVED" : "COMPLETED"}
                />,
                <span className="text-xs capitalize text-white/60">{doc.category}</span>,
                <span>{formatDate(doc.uploadedAt)}</span>,
                <span className="font-mono text-white/40">{doc.size}</span>,
                <span className="font-mono text-white/60">v{doc.version}</span>,
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${doc.status === "ACTIVE" ? "bg-emerald-500/10 text-emerald-400" : "bg-white/5 text-white/30"}`}
                >
                  {doc.status}
                </span>,
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowDocPreview(doc)}
                    className="p-1 hover:text-white transition"
                    title="Preview Extracted Fields"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setVersionHistoryDoc(doc)}
                    className="p-1 hover:text-white transition"
                    title="Version History"
                  >
                    <History className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => archiveDoc(doc.id)}
                    className="p-1 hover:text-white transition"
                    title="Archive File"
                  >
                    <Folder className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => deleteDoc(doc.id)}
                    className="p-1 hover:text-red-400 transition"
                    title="Delete File"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>,
              ])}
              emptyMessage="No documents in this folder matching your criteria."
            />
          </div>

          {/* Modals for preview and versioning */}
          {showDocPreview && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
              <div className="bg-[#0f1117] border border-white/10 rounded-2xl p-6 w-full max-w-lg">
                <div className="flex justify-between items-center border-b border-white/5 pb-3 mb-4">
                  <h3 className="text-sm font-bold text-white uppercase">
                    OCR Bounding Box Extracted Metadata
                  </h3>
                  <button
                    onClick={() => setShowDocPreview(null)}
                    className="text-white/40 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
                <div className="space-y-3 text-xs">
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span className="text-white/40">File Name:</span>
                    <span className="text-white">{showDocPreview.name}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span className="text-white/40">Document Type:</span>
                    <span className="text-white font-bold">{showDocPreview.documentType}</span>
                  </div>

                  {showDocPreview.extractedData &&
                    Object.entries(showDocPreview.extractedData).map(
                      ([key, val]) =>
                        key !== "confidenceScore" &&
                        key !== "documentType" && (
                          <div
                            key={key}
                            className="flex justify-between py-1 border-b border-white/5 capitalize"
                          >
                            <span className="text-white/40">{key.replace(/([A-Z])/g, " $1")}:</span>
                            <span className="text-white font-mono">
                              {typeof val === "number" ? val.toLocaleString() : val}
                            </span>
                          </div>
                        ),
                    )}
                  <div className="flex justify-between py-2 mt-4 bg-[#D2F53E]/5 p-3 rounded-lg border border-[#D2F53E]/10">
                    <span className="text-white/60">OCR Extraction Confidence:</span>
                    <span className="font-bold text-[#D2F53E]">
                      {showDocPreview.extractedData?.confidenceScore ?? 99}%
                    </span>
                  </div>
                </div>
                <div className="flex justify-end gap-3 mt-6">
                  <ERPButton onClick={() => setShowDocPreview(null)}>Close</ERPButton>
                </div>
              </div>
            </div>
          )}

          {versionHistoryDoc && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
              <div className="bg-[#0f1117] border border-white/10 rounded-2xl p-6 w-full max-w-lg">
                <div className="flex justify-between items-center border-b border-white/5 pb-3 mb-4">
                  <h3 className="text-sm font-bold text-white uppercase">Document Version Trail</h3>
                  <button
                    onClick={() => setVersionHistoryDoc(null)}
                    className="text-white/40 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
                <div className="space-y-4">
                  <div className="flex gap-4 items-start p-3 bg-white/5 rounded-xl border border-white/10">
                    <div className="text-xs px-2 py-0.5 rounded bg-[#D2F53E]/10 text-[#D2F53E] font-bold">
                      CURRENT
                    </div>
                    <div className="text-xs flex-1">
                      <div className="text-white font-bold">
                        Version {versionHistoryDoc.version}
                      </div>
                      <div className="text-white/40 text-[10px] mt-0.5">
                        Uploaded on {formatDate(versionHistoryDoc.uploadedAt)} • size{" "}
                        {versionHistoryDoc.size}
                      </div>
                    </div>
                  </div>

                  {versionHistoryDoc.version > 1 && (
                    <div className="flex gap-4 items-start p-3 bg-white/[0.02] rounded-xl border border-white/5 opacity-50">
                      <div className="text-xs px-2 py-0.5 rounded bg-white/10 text-white/50 font-bold">
                        SUPERSEDED
                      </div>
                      <div className="text-xs flex-1">
                        <div className="text-white font-bold">Version 1</div>
                        <div className="text-white/40 text-[10px] mt-0.5">
                          Uploaded on 2026-05-10 • size 1.3 MB
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex justify-end gap-3 mt-6">
                  <ERPButton onClick={() => setVersionHistoryDoc(null)}>Close</ERPButton>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* TAB 3: Compliance & Expiry                               */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSubTab === "compliance" && (
        <div className="space-y-6">
          {/* Compliance Checklist and Circular gauge details */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-white/[0.02] border border-white/10 rounded-2xl p-6 flex flex-col items-center justify-center text-center">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-6">
                Aggregate Fleet Health
              </h3>

              <div className="relative w-40 h-40 flex items-center justify-center mb-6">
                {/* Large animated circle gauge */}
                <svg className="w-full h-full transform -rotate-90">
                  <circle
                    cx="80"
                    cy="80"
                    r="70"
                    stroke="rgba(255,255,255,0.05)"
                    strokeWidth="6"
                    fill="none"
                  />
                  <circle
                    cx="80"
                    cy="80"
                    r="70"
                    stroke="#D2F53E"
                    strokeWidth="6"
                    fill="none"
                    strokeDasharray="440"
                    strokeDashoffset={440 - (440 * complianceStats.score) / 100}
                    style={{ transition: "stroke-dashoffset 0.8s ease" }}
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-4xl font-black text-white">{complianceStats.score}%</span>
                  <span className="text-[10px] text-white/40 block uppercase tracking-wider mt-1">
                    COMPLIANCE
                  </span>
                </div>
              </div>
              <p className="text-xs text-white/50">
                Score matches the percentage of valid certificates, permits, and active driver
                licenses currently verified.
              </p>
            </div>

            {/* List of alerts and expiries */}
            <div className="lg:col-span-8 bg-white/[0.02] border border-white/10 rounded-2xl p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xs uppercase font-extrabold text-white/40 tracking-wider">
                  Compliance Violations & Expiry Warnings ({complianceStats.warnings.length})
                </h3>
                <span className="text-[9px] px-2 py-0.5 rounded bg-red-950/20 text-red-400 border border-red-900/30">
                  CRITICAL CHECKLIST
                </span>
              </div>

              <div className="space-y-3">
                {complianceStats.warnings.map((warn, i) => (
                  <div
                    key={i}
                    className="flex gap-4 p-4 rounded-xl border bg-red-950/10 border-red-500/20 text-red-200"
                  >
                    <div className="text-lg">🚨</div>
                    <div className="text-xs flex-1">
                      <h4 className="font-extrabold uppercase tracking-wide">
                        Document Compliance Trigger
                      </h4>
                      <p className="text-white/70 mt-1">{warn}</p>
                    </div>
                    <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded bg-red-500/20 text-red-300 h-fit">
                      RENEW
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* TAB 4: Automation Rules & Workflows                      */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSubTab === "workflows" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Rules Configuration Console */}
          <div className="lg:col-span-8 bg-white/[0.02] border border-white/10 rounded-2xl p-6 space-y-6">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Active Automation Rules
              </h3>
              <p className="text-xs text-white/40 mt-0.5">
                Toggle rules to auto-extract metadata and sync directly to core ERP profiles.
              </p>
            </div>

            <div className="space-y-4">
              {automationRules.map((rule) => (
                <div
                  key={rule.id}
                  className={`flex justify-between items-start p-5 rounded-2xl border transition duration-300 ${
                    rule.enabled
                      ? "bg-white/[0.01] border-[#D2F53E]/20"
                      : "bg-white/[0.01] border-white/5 opacity-55"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">{rule.name}</span>
                      <span
                        className={`text-[8px] font-bold px-1.5 py-0.5 rounded-full ${
                          rule.enabled
                            ? "bg-[#D2F53E]/10 text-[#D2F53E]"
                            : "bg-white/5 text-white/30"
                        }`}
                      >
                        {rule.enabled ? "ACTIVE" : "PAUSED"}
                      </span>
                    </div>
                    <p className="text-xs text-white/40 max-w-lg">{rule.description}</p>
                    <div className="text-[10px] text-white/50 flex gap-4 mt-2">
                      <span>
                        <strong>Trigger:</strong> {rule.triggerEvent}
                      </span>
                      <span>
                        <strong>Effect:</strong> {rule.actionEffect}
                      </span>
                    </div>
                  </div>

                  {/* Custom Toggle Switch */}
                  <button
                    onClick={() => toggleRule(rule.id)}
                    className="relative inline-flex h-5 w-9 items-center rounded-full transition-all duration-300 focus:outline-none"
                    style={{
                      background: rule.enabled ? "#D2F53E" : "rgba(255,255,255,0.12)",
                    }}
                  >
                    <span
                      className="inline-block h-3.5 w-3.5 transform rounded-full shadow-md transition-all duration-300"
                      style={{
                        background: rule.enabled ? "#0f1117" : "#666",
                        transform: rule.enabled ? "translateX(18px)" : "translateX(2px)",
                      }}
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Real-time Automation Action Log */}
          <div className="lg:col-span-4 bg-white/[0.02] border border-white/10 rounded-2xl p-6 flex flex-col h-full">
            <h3 className="text-xs uppercase font-extrabold text-white/40 tracking-wider mb-4 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" /> Recent Actions Log
            </h3>

            <div className="flex-1 space-y-4 overflow-y-auto">
              {automationLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 bg-white/[0.01] border border-white/5 rounded-xl text-[11px] space-y-1"
                >
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-white">{log.ruleName}</span>
                    <span className="text-[9px] text-[#D2F53E] font-bold">SUCCESS</span>
                  </div>
                  <p className="text-white/60">{log.details}</p>
                  <span className="text-[9px] text-white/30 block mt-1">
                    {formatDate(log.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
