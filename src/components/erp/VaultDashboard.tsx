// ============================================================
// VAULT DASHBOARD — Premium Fleet Command Center Overview
// Design: Dark obsidian sidebar + clean white workspace
// Accent: Chartreuse #D2F53E (Vault brand color)
// ============================================================

import { useState, useEffect, useCallback } from "react";
import type { Vehicle, Driver, ERPTrip, Expense } from "@/lib/erp-types";
import { getVehicles, getDrivers, getERPTrips, getExpenses } from "@/lib/erp-store";

// ─── Mini Ring Chart ─────────────────────────────────────────
function RingChart({ pct, color, size = 80 }: { pct: number; color: string; size?: number }) {
  const r = (size - 12) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e5e7eb" strokeWidth={8} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={8}
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: "stroke-dasharray 0.6s ease" }}
      />
      <text
        x={size / 2}
        y={size / 2 + 5}
        textAnchor="middle"
        fill="#111"
        fontSize={14}
        fontWeight={700}
      >
        {pct}%
      </text>
    </svg>
  );
}

// ─── Mini Spark Line ──────────────────────────────────────────
function SparkLine({ data, color }: { data: number[]; color: string }) {
  if (data.length < 2) return null;
  const max = Math.max(...data, 1);
  const w = 160;
  const h = 50;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - (v / max) * (h - 8);
    return `${x},${y}`;
  });
  const area = `M0,${h} L${pts.join(" L")} L${w},${h} Z`;
  const line = `M${pts.join(" L")}`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.2" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#sg)" />
      <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </svg>
  );
}

// ─── Metric Card ─────────────────────────────────────────────
function MetricCard({
  label,
  value,
  sub,
  trend,
  spark,
}: {
  label: string;
  value: string | number;
  sub?: string;
  trend?: string;
  spark?: number[];
}) {
  const up = trend?.startsWith("+");
  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex flex-col justify-between min-h-[120px] hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[11px] text-gray-400 uppercase tracking-widest mb-1">{label}</div>
          <div className="text-2xl font-bold text-gray-900">{value}</div>
        </div>
        {spark && <SparkLine data={spark} color="#D2F53E" />}
      </div>
      <div className="flex items-center gap-2 mt-3">
        {trend && (
          <span
            className={`text-xs font-semibold px-1.5 py-0.5 rounded ${up ? "text-emerald-700 bg-emerald-50" : "text-red-600 bg-red-50"}`}
          >
            {up ? "▲" : "▼"} {trend}
          </span>
        )}
        {sub && <span className="text-[11px] text-gray-400">{sub}</span>}
      </div>
    </div>
  );
}

// ─── Fleet Status Bar ─────────────────────────────────────────
function FleetStatusBar({ vehicles }: { vehicles: Vehicle[] }) {
  const counts = {
    ACTIVE: vehicles.filter((v) => v.status === "ACTIVE").length,
    IN_TRIP: vehicles.filter((v) => v.status === "IN_TRIP").length,
    SERVICE: vehicles.filter((v) => v.status === "SERVICE").length,
    BLOCKED: vehicles.filter((v) => v.status === "BLOCKED").length,
  };
  const rows = [
    { label: "Available", count: counts.ACTIVE, dot: "#D2F53E" },
    { label: "On Trip", count: counts.IN_TRIP, dot: "#3B82F6" },
    { label: "In Service", count: counts.SERVICE, dot: "#F59E0B" },
    { label: "Blocked", count: counts.BLOCKED, dot: "#EF4444" },
  ];
  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
      <div className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-4">
        Fleet on Road
      </div>
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full" style={{ background: r.dot }} />
              <span className="text-sm text-gray-600">{r.label}</span>
            </div>
            <span className="text-sm font-bold text-gray-900">{r.count}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex gap-1 h-2 rounded-full overflow-hidden bg-gray-100">
        {rows
          .filter((r) => r.count > 0)
          .map((r) => (
            <div
              key={r.label}
              style={{ background: r.dot, flex: r.count }}
              className="transition-all"
            />
          ))}
      </div>
    </div>
  );
}

// ─── Activity Table ───────────────────────────────────────────
function ActivityTable({ trips }: { trips: ERPTrip[] }) {
  const statusStyle: Record<string, string> = {
    COMPLETED: "bg-emerald-50 text-emerald-700",
    RUNNING: "bg-blue-50 text-blue-700",
    PLANNED: "bg-gray-100 text-gray-600",
    SETTLED: "bg-purple-50 text-purple-700",
  };
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-5 py-4 flex items-center justify-between border-b border-gray-50">
        <div className="text-xs font-semibold text-gray-400 uppercase tracking-widest">
          Trip Activities
        </div>
        <div className="text-[11px] text-gray-300">Recent</div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50">
              {["Trip Ref", "Route", "Customer", "Status"].map((h) => (
                <th
                  key={h}
                  className="px-4 py-2.5 text-left text-[10px] font-semibold text-gray-400 uppercase tracking-widest"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trips.slice(0, 6).map((t) => (
              <tr
                key={t.id}
                className="border-t border-gray-50 hover:bg-gray-50/50 transition-colors"
              >
                <td className="px-4 py-3 font-mono text-xs text-gray-600">{t.trip_ref}</td>
                <td className="px-4 py-3 text-gray-700">
                  {t.source} → {t.destination}
                </td>
                <td className="px-4 py-3 text-gray-500 text-xs">{t.customer || "—"}</td>
                <td className="px-4 py-3">
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${statusStyle[t.status] ?? "bg-gray-100 text-gray-500"}`}
                  >
                    {t.status}
                  </span>
                </td>
              </tr>
            ))}
            {trips.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-gray-300">
                  No trips recorded yet. Activate the Trips module to begin.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Expense Breakdown ────────────────────────────────────────
function ExpenseBreakdown({ expenses }: { expenses: Expense[] }) {
  const cats: Record<string, number> = {};
  expenses.forEach((e) => {
    cats[e.category] = (cats[e.category] ?? 0) + e.amount;
  });
  const sorted = Object.entries(cats)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const maxVal = sorted[0]?.[1] ?? 1;
  const icons: Record<string, string> = {
    FUEL: "⛽",
    REPAIR: "🔧",
    FOOD: "🍱",
    HOTEL: "🏨",
    DRIVER_ADVANCE: "💰",
    TOLL: "🛣️",
    PARKING: "🅿️",
    EMERGENCY: "🚨",
  };
  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
      <div className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-4">
        Expense Breakdown
      </div>
      {sorted.length === 0 ? (
        <div className="text-center text-sm text-gray-300 py-4">No expenses recorded</div>
      ) : (
        <div className="space-y-3">
          {sorted.map(([cat, amount]) => (
            <div key={cat}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-gray-600">
                  {icons[cat] ?? "•"} {cat.replace(/_/g, " ")}
                </span>
                <span className="text-xs font-bold text-gray-800">
                  ₹{amount.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${(amount / maxVal) * 100}%`, background: "#D2F53E" }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Main VaultDashboard ──────────────────────────────────────
export function VaultDashboard({ tenantId }: { tenantId: string }) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [trips, setTrips] = useState<ERPTrip[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [v, d, t, e] = await Promise.all([
      getVehicles(tenantId).catch(() => []),
      getDrivers(tenantId).catch(() => []),
      getERPTrips(tenantId).catch(() => []),
      getExpenses(tenantId).catch(() => []),
    ]);
    setVehicles(v);
    setDrivers(d);
    setTrips(t);
    setExpenses(e);
    setLoading(false);
  }, [tenantId]);

  useEffect(() => {
    load();
  }, [load]);

  const activeVehicles = vehicles.filter((v) => v.status === "ACTIVE").length;
  const activeDrivers = drivers.filter((d) => d.status === "ACTIVE").length;
  const activeTrips = trips.filter((t) => t.status === "RUNNING").length;
  const totalExpense = expenses.reduce((s, e) => s + e.amount, 0);
  const pendingExp = expenses.filter((e) => e.approval_status === "PENDING").length;

  // Spark data placeholders (last 7 months simulated from real count)
  const spark = [0.3, 0.5, 0.4, 0.7, 0.6, 0.9, 1].map((f) =>
    Math.round(f * vehicles.length || f * 5),
  );

  const fleetUtil = vehicles.length
    ? Math.round(((vehicles.length - activeVehicles) / vehicles.length) * 100)
    : 0;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex items-center gap-3 text-gray-400 text-sm">
          <span className="animate-spin text-xl" style={{ color: "#D2F53E" }}>
            ◎
          </span>
          Loading fleet data…
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Page heading */}
      <div className="flex items-center justify-between mb-2">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Fleet Command</h1>
          <p className="text-xs text-gray-400 mt-0.5">Operational overview — live data</p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-500 hover:bg-gray-50 transition"
        >
          ↺ Refresh
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          label="Total Vehicles"
          value={vehicles.length}
          sub="registered"
          trend={vehicles.length > 0 ? `+${vehicles.length}` : undefined}
          spark={spark}
        />
        <MetricCard
          label="Active Drivers"
          value={activeDrivers}
          sub="available now"
          trend={activeDrivers > 0 ? `+${activeDrivers}` : undefined}
        />
        <MetricCard
          label="Trips Running"
          value={activeTrips}
          sub="in progress"
          trend={activeTrips > 0 ? `+${activeTrips}` : undefined}
        />
        <MetricCard
          label="Total Expenses"
          value={`₹${(totalExpense / 1000).toFixed(0)}K`}
          sub={`${pendingExp} pending`}
          trend={pendingExp > 0 ? `-${pendingExp}` : undefined}
        />
      </div>

      {/* Middle row */}
      <div className="grid grid-cols-12 gap-3">
        {/* Fleet Status */}
        <div className="col-span-12 lg:col-span-3">
          <FleetStatusBar vehicles={vehicles} />
        </div>

        {/* Ring charts */}
        <div className="col-span-12 lg:col-span-3 space-y-3">
          <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm text-center">
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-3">
              Fleet Utilization
            </div>
            <div className="flex justify-center">
              <RingChart pct={fleetUtil} color="#D2F53E" size={90} />
            </div>
            <div className="text-xs text-gray-400 mt-2">Vehicles in use</div>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm text-center">
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-3">
              Approval Rate
            </div>
            <div className="flex justify-center">
              <RingChart
                pct={
                  expenses.length
                    ? Math.round(
                        (expenses.filter((e) => e.approval_status === "APPROVED").length /
                          expenses.length) *
                          100,
                      )
                    : 0
                }
                color="#3B82F6"
                size={90}
              />
            </div>
            <div className="text-xs text-gray-400 mt-2">Expenses approved</div>
          </div>
        </div>

        {/* Expense breakdown */}
        <div className="col-span-12 lg:col-span-6">
          <ExpenseBreakdown expenses={expenses} />
        </div>
      </div>

      {/* Activity Table */}
      <ActivityTable trips={trips} />
    </div>
  );
}
