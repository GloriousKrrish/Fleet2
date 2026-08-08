// ============================================================
// VAULT ERP HUB — Full Command Center Shell
// ISOLATION MODE: Zero-network local state machine for flags.
// All toggles persist in localStorage only — no DB calls for flags.
// Module workspaces render on dark canvas matching erp-ui primitives.
// ============================================================

import { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ERP_FLAGS, type ERPFlagKey } from "@/lib/erp-types";

import { VaultDashboard } from "./VaultDashboard";
import { VehicleManagement } from "./VehicleManagement";
import { DriverManagement } from "./DriverManagement";
import { TripManagement } from "./TripManagement";
import { ExpenseEngine } from "./ExpenseEngine";
import { VendorManagement } from "./VendorManagement";
import { AuditLogs, NotificationCenter } from "./AuditAndNotifications";
import { FinancialIntelligence } from "./FinancialIntelligence";
import { DocIntelHub } from "./DocIntelHub";
import { FleetControlTower } from "./FleetControlTower";
import { AICopilotHub } from "./AICopilotHub";
import { SaaSCommandHub } from "./SaaSCommandHub";
import { EnterpriseExpansionHub } from "./EnterpriseExpansionHub";
import { InvoiceVault } from "./InvoiceVault";
import { ENABLE_INVOICE_VAULT } from "@/lib/document-vault-store";
import { AIAssistantWidget } from "./AIAssistantWidget";

// ─── Module registry ─────────────────────────────────────────
export const DISABLE_ADVANCED_FEATURES = false; // All advanced modules re-enabled

const ALL_MODULES = [
  { id: "overview", label: "Dashboard", flag: null, emoji: "▦" },
  { id: "financials", label: "Financials", flag: null, emoji: "📊" },
  { id: "invoice_vault", label: "Invoice Vault", flag: null, emoji: "🔒" },
  { id: "docintel", label: "Doc Intel", flag: null, emoji: "📄" },
  { id: "controltower", label: "Control Tower", flag: null, emoji: "🛰️" },
  { id: "copilot", label: "AI Copilot", flag: null, emoji: "🧠" },
  { id: "saas", label: "SaaS Command", flag: null, emoji: "☁️" },
  { id: "enterprise", label: "Enterprise", flag: null, emoji: "🔌" },
  { id: "vehicles", label: "Vehicles", flag: ERP_FLAGS.VEHICLE_MANAGEMENT, emoji: "⬡" },
  { id: "drivers", label: "Drivers", flag: ERP_FLAGS.DRIVER_MANAGEMENT, emoji: "◉" },
  { id: "trips", label: "Trips", flag: ERP_FLAGS.TRIP_MANAGEMENT, emoji: "◎" },
  { id: "expenses", label: "Expenses", flag: ERP_FLAGS.EXPENSE_ENGINE, emoji: "◇" },
  { id: "vendors", label: "Vendors", flag: ERP_FLAGS.VENDOR_MANAGEMENT, emoji: "◈" },
  { id: "audit", label: "Audit", flag: ERP_FLAGS.AUDIT_LOGS, emoji: "◫" },
  { id: "notifications", label: "Alerts", flag: ERP_FLAGS.NOTIFICATIONS, emoji: "◎" },
  { id: "health", label: "Health", flag: null, emoji: "🩺" },
  { id: "settings", label: "Settings", flag: null, emoji: "⊕" },
] as const;

const ADVANCED_IDS: readonly string[] = [
  "financials",
  "invoice_vault",
  "docintel",
  "controltower",
  "copilot",
  "saas",
  "enterprise",
];

const MODULES = ALL_MODULES.filter((m) => {
  if (m.id === "invoice_vault" && !ENABLE_INVOICE_VAULT) return false;
  return !(DISABLE_ADVANCED_FEATURES && ADVANCED_IDS.includes(m.id));
});

type ModuleId = (typeof ALL_MODULES)[number]["id"];

// ─── Local Storage Key ───────────────────────────────────────
const STORAGE_KEY = "fleetflux_erp_flags";

function loadLocalFlags(): Record<ERPFlagKey, boolean> {
  const defaults: Record<ERPFlagKey, boolean> = {
    [ERP_FLAGS.VEHICLE_MANAGEMENT]: false,
    [ERP_FLAGS.DRIVER_MANAGEMENT]: false,
    [ERP_FLAGS.TRIP_MANAGEMENT]: false,
    [ERP_FLAGS.EXPENSE_ENGINE]: false,
    [ERP_FLAGS.VENDOR_MANAGEMENT]: false,
    [ERP_FLAGS.AUDIT_LOGS]: false,
    [ERP_FLAGS.NOTIFICATIONS]: false,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...defaults, ...parsed };
    }
  } catch {
    /* fallback to defaults */
  }
  return defaults;
}

function saveLocalFlags(flags: Record<ERPFlagKey, boolean>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(flags));
  } catch {
    /* storage full — ignore */
  }
}

// ─── Toggle Switch ────────────────────────────────────────────
function Toggle({
  on,
  loading,
  onChange,
}: {
  on: boolean;
  loading: boolean;
  onChange: () => void;
}) {
  return (
    <button
      disabled={loading}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      className="relative inline-flex h-6 w-11 items-center rounded-full transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#0f1117] disabled:opacity-40 cursor-pointer"
      style={{
        background: on ? "#D2F53E" : "rgba(255,255,255,0.12)",
        boxShadow: on ? "0 0 12px rgba(210,245,62,0.3)" : "none",
      }}
    >
      <span
        className="inline-block h-4 w-4 transform rounded-full shadow-md transition-all duration-300"
        style={{
          background: on ? "#1a1d23" : "#666",
          transform: on ? "translateX(24px)" : "translateX(3px)",
        }}
      />
    </button>
  );
}

// ─── Main ERPHub ─────────────────────────────────────────────
export function ERPHub({ tenantId }: { tenantId: string }) {
  const [active, setActive] = useState<ModuleId>("overview");
  const [flags, setFlags] = useState<Record<ERPFlagKey, boolean>>(loadLocalFlags);
  const [toggling, setToggling] = useState<string | null>(null);

  // Persist flags to localStorage whenever they change
  useEffect(() => {
    saveLocalFlags(flags);
  }, [flags]);

  // ── Toggle Flag (purely local — zero network) ─────────────
  const toggleFlag = useCallback(
    (key: ERPFlagKey) => {
      const nextVal = !flags[key];

      // Optimistic instant update
      setFlags((prev) => ({ ...prev, [key]: nextVal }));

      // Auto-navigate to the enabled module workspace
      if (nextVal) {
        const mod = MODULES.find((m) => m.flag === key);
        if (mod) setActive(mod.id);
      }

      // Brief visual feedback
      setToggling(key);
      setTimeout(() => setToggling(null), 300);
    },
    [flags],
  );

  // ── Helpers ────────────────────────────────────────────────
  const isEnabled = useCallback(
    (mod: (typeof ALL_MODULES)[number]) => {
      return mod.flag === null || flags[mod.flag as ERPFlagKey] === true;
    },
    [flags],
  );

  const enabledCount = useMemo(() => Object.values(flags).filter(Boolean).length, [flags]);

  const navigate = useCallback(
    (id: ModuleId) => {
      const mod = MODULES.find((m) => m.id === id)!;
      if (!isEnabled(mod)) {
        setActive("settings");
        return;
      }
      setActive(id);
    },
    [isEnabled],
  );

  // ── Determine if workspace should be dark ──────────────────
  const isDarkWorkspace = active !== "health" && active !== "settings" && active !== "overview";

  // ── Vault Shell ────────────────────────────────────────────
  return (
    <div className="flex h-[calc(100vh-49px)]" style={{ background: "#f5f6f8" }}>
      {/* ── Obsidian Sidebar ── */}
      <aside
        className="w-52 flex-shrink-0 flex flex-col py-5 px-3"
        style={{ background: "#0f1117", borderRight: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="px-2 mb-7">
          <div className="flex items-center gap-2 mb-1">
            <div
              className="w-6 h-6 rounded flex items-center justify-center text-xs font-bold"
              style={{ background: "#D2F53E", color: "#0f1117" }}
            >
              F
            </div>
            <span className="text-sm font-bold text-white">FleetNova</span>
          </div>
          <div
            className="text-[10px] tracking-widest uppercase"
            style={{ color: "rgba(255,255,255,0.2)" }}
          >
            ERP Command Center
          </div>
          <div
            className="mt-2.5 flex items-center gap-1.5 px-2 py-1 rounded text-[9px] font-extrabold w-fit tracking-wider"
            style={{
              background: enabledCount > 0 ? "rgba(16,185,129,0.1)" : "rgba(255,255,255,0.04)",
              color: enabledCount > 0 ? "#34D399" : "rgba(255,255,255,0.3)",
              border:
                enabledCount > 0
                  ? "1px solid rgba(16,185,129,0.2)"
                  : "1px solid rgba(255,255,255,0.06)",
            }}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${enabledCount > 0 ? "bg-emerald-400 animate-pulse" : "bg-white/20"}`}
            />
            <span>{enabledCount}/7 MODULES ONLINE</span>
          </div>
        </div>

        <div
          className="text-[9px] uppercase tracking-widest px-2 mb-2"
          style={{ color: "rgba(255,255,255,0.2)" }}
        >
          Menu
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto pr-1">
          {MODULES.map((mod) => {
            const enabled = isEnabled(mod);
            const isActive = active === mod.id;
            return (
              <button
                key={mod.id}
                onClick={() => navigate(mod.id)}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left text-xs transition-all duration-200 group"
                style={{
                  background: isActive ? "rgba(210,245,62,0.12)" : "transparent",
                  color: isActive
                    ? "#D2F53E"
                    : enabled
                      ? "rgba(255,255,255,0.6)"
                      : "rgba(255,255,255,0.2)",
                  boxShadow: isActive ? "inset 0 0 0 1px rgba(210,245,62,0.15)" : "none",
                }}
              >
                <span className="text-sm font-mono w-4 text-center">{mod.emoji}</span>
                <span className="font-medium">{mod.label}</span>
                {!enabled && mod.flag && (
                  <span
                    className="ml-auto text-[8px] px-1.5 py-0.5 rounded"
                    style={{
                      background: "rgba(255,255,255,0.05)",
                      color: "rgba(255,255,255,0.15)",
                    }}
                  >
                    OFF
                  </span>
                )}
                {isActive && (
                  <span
                    className="ml-auto w-1.5 h-1.5 rounded-full"
                    style={{ background: "#D2F53E", boxShadow: "0 0 6px rgba(210,245,62,0.5)" }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div
          className="mt-4 mx-2 p-3 rounded-xl"
          style={{ background: "rgba(210,245,62,0.06)", border: "1px solid rgba(210,245,62,0.12)" }}
        >
          <div className="flex items-center justify-between mb-1">
            <div className="text-[10px] font-semibold" style={{ color: "#D2F53E" }}>
              Phase 1 Core
            </div>
            <div
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: "#D2F53E", boxShadow: "0 0 5px #D2F53E" }}
            />
          </div>
          <div className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>
            {enabledCount} / {MODULES.filter((m) => m.flag).length} modules online
          </div>
          <div className="mt-2 h-1 rounded-full" style={{ background: "rgba(255,255,255,0.08)" }}>
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                background: "#D2F53E",
                width: `${(enabledCount / MODULES.filter((m) => m.flag).length) * 100}%`,
              }}
            />
          </div>
        </div>
      </aside>

      {/* ── Main Workspace ── */}
      <main
        className="flex-1 overflow-y-auto relative"
        style={{ background: isDarkWorkspace ? "#0a0e14" : "#f5f6f8" }}
      >
        {/* Connection chip */}
        <div
          className={`absolute top-4 right-6 flex items-center gap-2 z-10 backdrop-blur rounded-full px-3 py-1.5 pointer-events-none ${isDarkWorkspace ? "bg-white/10 border border-white/10" : "bg-white/80 border border-gray-200 shadow-sm"}`}
        >
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.5)] animate-pulse" />
          <span
            className={`text-[10px] font-bold tracking-wider ${isDarkWorkspace ? "text-white/50" : "text-gray-500"}`}
          >
            LOCAL MODE • ISOLATED
          </span>
        </div>

        <div className={`p-6 pt-14 ${isDarkWorkspace ? "text-white" : ""}`}>
          <AnimatePresence mode="wait">
            <motion.div
              key={active}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              {active === "overview" && <VaultDashboard tenantId={tenantId} />}
              {active === "financials" && <FinancialIntelligence tenantId={tenantId} />}
              {active === "invoice_vault" && <InvoiceVault tenantId={tenantId} />}
              {active === "docintel" && <DocIntelHub tenantId={tenantId} />}
              {active === "controltower" && <FleetControlTower tenantId={tenantId} />}
              {active === "copilot" && <AICopilotHub tenantId={tenantId} />}
              {active === "saas" && <SaaSCommandHub tenantId={tenantId} />}
              {active === "enterprise" && <EnterpriseExpansionHub tenantId={tenantId} />}
              {active === "vehicles" && flags[ERP_FLAGS.VEHICLE_MANAGEMENT] && (
                <VehicleManagement tenantId={tenantId} />
              )}
              {active === "drivers" && flags[ERP_FLAGS.DRIVER_MANAGEMENT] && (
                <DriverManagement tenantId={tenantId} />
              )}
              {active === "trips" && flags[ERP_FLAGS.TRIP_MANAGEMENT] && (
                <TripManagement tenantId={tenantId} />
              )}
              {active === "expenses" && flags[ERP_FLAGS.EXPENSE_ENGINE] && (
                <ExpenseEngine tenantId={tenantId} />
              )}
              {active === "vendors" && flags[ERP_FLAGS.VENDOR_MANAGEMENT] && (
                <VendorManagement tenantId={tenantId} />
              )}
              {active === "audit" && flags[ERP_FLAGS.AUDIT_LOGS] && (
                <AuditLogs tenantId={tenantId} />
              )}
              {active === "notifications" && flags[ERP_FLAGS.NOTIFICATIONS] && (
                <NotificationCenter tenantId={tenantId} />
              )}

              {active === "health" && (
                <div>
                  <div className="mb-6 flex justify-between items-center">
                    <div>
                      <h1
                        className="text-2xl font-bold text-gray-900"
                        style={{
                          fontFamily: "Barlow, sans-serif",
                          fontStyle: "normal",
                          letterSpacing: "-0.5px",
                          lineHeight: "1.3",
                        }}
                      >
                        ERP Health Dashboard
                      </h1>
                      <p className="text-sm text-gray-500 mt-1">
                        System diagnostics and module health
                      </p>
                    </div>
                  </div>

                  {/* Premium Telemetry Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                    <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm flex items-center justify-between transition hover:shadow-md">
                      <div>
                        <div className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider">
                          Active Workspace Modules
                        </div>
                        <div className="text-3xl font-black text-gray-900 mt-1">
                          {enabledCount}{" "}
                          <span className="text-xs text-gray-400 font-normal">/ 7 active</span>
                        </div>
                      </div>
                      <div className="w-12 h-12 rounded-xl flex items-center justify-center text-lg font-mono bg-emerald-50 text-emerald-600">
                        ⚡
                      </div>
                    </div>
                    <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm flex items-center justify-between transition hover:shadow-md">
                      <div>
                        <div className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider">
                          Execution Mode
                        </div>
                        <div className="text-sm font-black text-amber-600 mt-2.5 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                          LOCAL ISOLATED
                        </div>
                      </div>
                      <div className="w-12 h-12 rounded-xl flex items-center justify-center text-lg font-mono bg-amber-50 text-amber-600">
                        🛡️
                      </div>
                    </div>
                    <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm flex items-center justify-between transition hover:shadow-md">
                      <div>
                        <div className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider">
                          Flag Storage
                        </div>
                        <div className="text-sm font-black text-gray-900 mt-2.5 flex items-center gap-1.5">
                          💾 localStorage
                        </div>
                      </div>
                      <div className="w-12 h-12 rounded-xl flex items-center justify-center text-lg font-mono bg-purple-50 text-purple-600">
                        🔒
                      </div>
                    </div>
                  </div>

                  {/* Module Status Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                    {MODULES.filter((m) => m.flag).map((mod) => {
                      const on = flags[mod.flag as ERPFlagKey];
                      return (
                        <div
                          key={mod.id}
                          className="bg-white rounded-2xl p-4 border border-gray-200 shadow-sm flex flex-col justify-between"
                        >
                          <span className="text-[11px] uppercase font-bold text-gray-500 mb-2">
                            {mod.label}
                          </span>
                          <div className="flex items-center gap-2">
                            <div
                              className={`w-2 h-2 rounded-full ${on ? "bg-emerald-500" : "bg-gray-300"}`}
                            />
                            <span
                              className={`text-sm font-bold ${on ? "text-emerald-600" : "text-gray-400"}`}
                            >
                              {on ? "ONLINE" : "OFFLINE"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    <div className="bg-white rounded-2xl p-4 border border-gray-200 shadow-sm flex flex-col justify-between">
                      <span className="text-[11px] uppercase font-bold text-gray-500 mb-2">
                        Network
                      </span>
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-amber-500" />
                        <span className="text-sm font-bold text-amber-600">ISOLATED</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {active === "settings" && (
                <div>
                  <div className="mb-6">
                    <h1
                      className="text-2xl font-bold text-gray-900"
                      style={{
                        fontFamily: "Barlow, sans-serif",
                        fontStyle: "normal",
                        letterSpacing: "-0.5px",
                        lineHeight: "1.3",
                      }}
                    >
                      Workspace Settings
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">
                      Configure active extensions for this Fleet command center
                    </p>
                  </div>

                  <div className="bg-amber-50 border border-amber-100 rounded-2xl px-5 py-4 mb-5 text-sm text-amber-700 shadow-sm">
                    <strong>🛡️ Isolation Mode:</strong> All ERP extensions operate in local-only
                    mode. Toggle state is saved to your browser. No database calls are made for
                    feature flags.
                  </div>

                  <div className="bg-blue-50 border border-blue-100 rounded-2xl px-5 py-4 mb-5 text-sm text-blue-700 shadow-sm">
                    <strong>Note:</strong> All ERP extensions operate independently. The legacy
                    Invoice and PDF export systems remain fully intact and cannot be overridden from
                    this panel.
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {MODULES.filter((m) => m.flag !== null).map((mod) => {
                      const key = mod.flag as ERPFlagKey;
                      const on = flags[key] ?? false;
                      const busy = toggling === key;
                      return (
                        <div
                          key={mod.id}
                          className="flex items-center justify-between px-5 py-4 rounded-2xl border bg-white transition-all duration-300 hover:shadow-md cursor-pointer"
                          style={{
                            borderColor: on ? "rgba(210,245,62,0.8)" : "#e5e7eb",
                            boxShadow: on ? "0 0 15px rgba(210,245,62,0.1)" : "none",
                          }}
                          onClick={() => toggleFlag(key)}
                        >
                          <div className="flex items-center gap-4">
                            <div
                              className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-mono shadow-sm transition-all duration-300"
                              style={{
                                background: on ? "rgba(210,245,62,0.2)" : "#f3f4f6",
                                color: on ? "#4a7c00" : "#9ca3af",
                              }}
                            >
                              {mod.emoji}
                            </div>
                            <div>
                              <div className="text-sm font-bold text-gray-800">{mod.label}</div>
                              <div className="text-xs text-gray-500 mt-0.5">
                                {on ? "✓ Extension active — click to open" : "Extension disabled"}
                              </div>
                            </div>
                          </div>
                          <Toggle on={on} loading={busy} onChange={() => toggleFlag(key)} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Locked Module Display */}
              {active !== "overview" &&
                active !== "settings" &&
                active !== "health" &&
                !isEnabled(ALL_MODULES.find((m) => m.id === active)!) && (
                  <div className="flex flex-col items-center justify-center h-72 text-center gap-4">
                    <div className="w-20 h-20 rounded-3xl bg-white shadow-sm border border-gray-100 flex items-center justify-center text-4xl text-gray-300">
                      ⊘
                    </div>
                    <div>
                      <div className="text-lg font-bold text-gray-800">
                        Extension Currently Offline
                      </div>
                      <div className="text-sm text-gray-500 mt-1 max-w-xs mx-auto">
                        This module is part of the ERP layer but hasn't been enabled in your
                        workspace yet.
                      </div>
                    </div>
                    <button
                      onClick={() => setActive("settings")}
                      className="mt-2 px-6 py-3 rounded-xl text-sm font-semibold transition hover:shadow-md"
                      style={{ background: "#D2F53E", color: "#1a1d23" }}
                    >
                      Open Workspace Settings
                    </button>
                  </div>
                )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
      <AIAssistantWidget tenantId={tenantId} />
    </div>
  );
}
