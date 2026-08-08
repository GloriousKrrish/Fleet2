// ============================================================
// FLEET COMMAND CONTROL TOWER — GPS, TELEMATICS & GIS CENTER
// Theme: Mission Control UI, neon chartreuse accent (#D2F53E)
// Zero external network dependencies, high-fidelity SVG GIS vector mapping.
// ============================================================

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Map,
  Navigation,
  Compass,
  AlertTriangle,
  Activity,
  Gauge,
  ShieldAlert,
  Award,
  Play,
  Pause,
  Layers,
  Clock,
  AlertCircle,
  Info,
  TrendingUp,
  Sliders,
  RefreshCw,
  MapPin,
  Eye,
  Zap,
  Search,
  HelpCircle,
  Droplet,
} from "lucide-react";
import { getVehicles, getDrivers, getERPTrips, logAudit } from "@/lib/erp-store";
import type { Vehicle, Driver, ERPTrip } from "@/lib/erp-types";
import {
  ERPBadge,
  ERPAlert,
  ERPModuleHeader,
  ERPButton,
  ERPTable,
  formatDate,
  formatINR,
} from "./erp-ui";

// ─── TYPES ──────────────────────────────────────────────────
interface GPSCoordinates {
  lat: number;
  lng: number;
  x: number; // Map SVG Canvas coordinate X (0-800)
  y: number; // Map SVG Canvas coordinate Y (0-400)
}

interface TelemetryState {
  vehicleId: string;
  regNo: string;
  lat: number;
  lng: number;
  x: number;
  y: number;
  speed: number;
  heading: number;
  ignition: "ON" | "OFF";
  fuelLevel: number; // Percentage
  fuelTemp: number; // Celsius
  odometer: number;
  lastUpdate: string;
  status: "MOVING" | "STOPPED" | "IDLE" | "OFFLINE";
  routeProgress: number; // Percentage (0-100)
  deviationDetected: boolean;
  unauthorizedStop: boolean;
  fuelAnomalyDetected: boolean;
  tollPaid: number;
  driverScore: number;
  harshBrakes: number;
  overspeeds: number;
  idles: number;
  etaMinutes: number;
  distanceRemainingKm: number;
}

interface GeofenceZone {
  id: string;
  name: string;
  type: "WAREHOUSE" | "CUSTOMER" | "DEPOT" | "RESTRICTED";
  x: number; // Map SVG coordinate
  y: number;
  radius: number;
  status: "NORMAL" | "VIOLATED";
}

interface ControlTowerAlert {
  id: string;
  timestamp: string;
  vehicleReg: string;
  type:
    | "OFFLINE"
    | "DEVIATION"
    | "UNAUTHORIZED_STOP"
    | "OVERSPEED"
    | "DELAY"
    | "GEOFENCE_VIOLATION"
    | "FUEL_ANOMALY"
    | "SAFETY";
  severity: "CRITICAL" | "WARNING" | "INFO";
  message: string;
}

// Map Hub Coordinates mapping to Cities
const CITY_COORDS: Record<string, { x: number; y: number; name: string }> = {
  DELHI: { x: 380, y: 80, name: "Delhi Hub" },
  MUMBAI: { x: 230, y: 260, name: "Mumbai Port Depot" },
  PUNE: { x: 260, y: 290, name: "Pune Logistics park" },
  NAGPUR: { x: 420, y: 220, name: "Nagpur Center Cross" },
  BENGALURU: { x: 300, y: 350, name: "Bengaluru Warehouse" },
  CHENNAI: { x: 370, y: 360, name: "Chennai Customer Site" },
};

export function FleetControlTower({ tenantId }: { tenantId: string }) {
  const [activeSubTab, setActiveSubTab] = useState<
    "map" | "trips" | "safety" | "fuel" | "geofences" | "analytics"
  >("map");
  const [mapMode, setMapMode] = useState<"satellite" | "road" | "terrain" | "dark">("dark");
  const [showGeofences, setShowGeofences] = useState(true);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);

  // Real-time Sim States
  const [isSimActive, setIsSimActive] = useState(true);
  const [simSpeed, setSimSpeed] = useState<number>(1); // 1x, 2x, 5x

  // DB States
  const [dbVehicles, setDbVehicles] = useState<Vehicle[]>([]);
  const [dbDrivers, setDbDrivers] = useState<Driver[]>([]);
  const [dbTrips, setDbTrips] = useState<ERPTrip[]>([]);
  const [loading, setLoading] = useState(true);

  // Control Tower Master Telemetry state
  const [telemetry, setTelemetry] = useState<Record<string, TelemetryState>>({});
  const [alerts, setAlerts] = useState<ControlTowerAlert[]>([]);

  // Geofence definitions
  const [geofences, setGeofences] = useState<GeofenceZone[]>([
    {
      id: "gf1",
      name: "Delhi NH-8 Hub Warehouse",
      type: "WAREHOUSE",
      x: 380,
      y: 80,
      radius: 25,
      status: "NORMAL",
    },
    {
      id: "gf2",
      name: "Mumbai Port Container Depot",
      type: "DEPOT",
      x: 230,
      y: 260,
      radius: 30,
      status: "NORMAL",
    },
    {
      id: "gf3",
      name: "Pune Chakan Assembly Center",
      type: "WAREHOUSE",
      x: 260,
      y: 290,
      radius: 20,
      status: "NORMAL",
    },
    {
      id: "gf4",
      name: "Chennai Port Customer Terminal",
      type: "CUSTOMER",
      x: 370,
      y: 360,
      radius: 25,
      status: "NORMAL",
    },
    {
      id: "gf5",
      name: "NH-4 Restricted Bypass Zone",
      type: "RESTRICTED",
      x: 320,
      y: 180,
      radius: 18,
      status: "VIOLATED",
    },
  ]);

  // Load backend data
  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [v, d, t] = await Promise.all([
          getVehicles(tenantId).catch(() => []),
          getDrivers(tenantId).catch(() => []),
          getERPTrips(tenantId).catch(() => []),
        ]);
        setDbVehicles(v);
        setDbDrivers(d);
        setDbTrips(t);
      } catch (err) {
        console.error("ControlTower: Load database failed", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [tenantId]);

  // Sync DB Vehicles with Telemetry States
  useEffect(() => {
    if (dbVehicles.length === 0) return;

    setTelemetry((prev) => {
      const next: Record<string, TelemetryState> = { ...prev };

      dbVehicles.forEach((v, idx) => {
        if (next[v.id]) return; // Maintain existing sim state

        // Determine starting points based on index
        const cities = Object.keys(CITY_COORDS);
        const cityKey = cities[idx % cities.length];
        const coord = CITY_COORDS[cityKey];

        // Seed initial telemetry
        next[v.id] = {
          vehicleId: v.id,
          regNo: v.registration_number,
          lat: 19.076 + idx * 0.2,
          lng: 72.877 + idx * 0.3,
          x: coord.x + idx * 15 - 30,
          y: coord.y + idx * 15 - 30,
          speed: v.status === "IN_TRIP" ? 68 : 0,
          heading: 45 * idx,
          ignition: v.status === "IN_TRIP" ? "ON" : "OFF",
          fuelLevel: 85 - idx * 5,
          fuelTemp: 32 + idx,
          odometer: 12500 + idx * 2450,
          lastUpdate: new Date().toISOString(),
          status: v.status === "IN_TRIP" ? "MOVING" : "STOPPED",
          routeProgress: v.status === "IN_TRIP" ? 35 : 0,
          deviationDetected: false,
          unauthorizedStop: false,
          fuelAnomalyDetected: false,
          tollPaid: 450 + idx * 180,
          driverScore: 92 - idx * 3,
          harshBrakes: idx % 2 === 0 ? 1 : 0,
          overspeeds: idx % 3 === 0 ? 2 : 0,
          idles: idx % 2 === 1 ? 4 : 1,
          etaMinutes: v.status === "IN_TRIP" ? 180 - idx * 20 : 0,
          distanceRemainingKm: v.status === "IN_TRIP" ? 220 - idx * 25 : 0,
        };
      });

      return next;
    });
  }, [dbVehicles]);

  // Main Simulation Loop (Simulating continuous GPS movements on vector map)
  useEffect(() => {
    if (!isSimActive) return;

    const interval = setInterval(() => {
      setTelemetry((prev) => {
        const updated = { ...prev };

        Object.keys(updated).forEach((id) => {
          const v = updated[id];
          if (v.status === "OFFLINE" || v.status === "STOPPED") return;

          // Incrementally move towards destinations/next node coordinates
          // Target coordinate paths (simulating high-speed corridor trips)
          let targetX = 300;
          let targetY = 350; // Default Bengaluru

          if (v.regNo.startsWith("MH")) {
            targetX = 370;
            targetY = 360;
          } // Mumbai/Pune to Chennai
          else if (v.regNo.startsWith("DL")) {
            targetX = 230;
            targetY = 260;
          } // Delhi to Mumbai
          else if (v.regNo.startsWith("KA")) {
            targetX = 380;
            targetY = 80;
          } // Bangalore to Delhi
          else {
            targetX = 420;
            targetY = 220;
          } // Others to Nagpur

          const step = 0.5 * simSpeed;
          const dx = targetX - v.x;
          const dy = targetY - v.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          let newX = v.x;
          let newY = v.y;
          let newProgress = v.routeProgress;
          let newStatus: "MOVING" | "STOPPED" | "IDLE" | "OFFLINE" = v.status;
          let newSpeed = v.speed;
          const newFuel = Math.max(0, v.fuelLevel - 0.02 * simSpeed);

          if (dist > 3) {
            newX += (dx / dist) * step;
            newY += (dy / dist) * step;
            newProgress = Math.min(99, v.routeProgress + 0.15 * simSpeed);
            newStatus = "MOVING";
            // Random fluctuations in speed
            newSpeed = Math.max(50, Math.min(95, v.speed + (Math.random() - 0.5) * 4));
          } else {
            // Reached destination, park vehicle
            newProgress = 100;
            newStatus = "STOPPED";
            newSpeed = 0;
            v.ignition = "OFF";
          }

          // Trigger occasional alerts / checks dynamically during simulation
          let addAlert: ControlTowerAlert | null = null;

          // Fuel drop threshold detection
          if (newFuel < 10 && v.fuelLevel >= 10) {
            v.fuelAnomalyDetected = true;
            addAlert = {
              id: "sim-fuel-" + Date.now(),
              timestamp: new Date().toISOString(),
              vehicleReg: v.regNo,
              type: "FUEL_ANOMALY",
              severity: "CRITICAL",
              message: `Critical Fuel Low anomaly: ${newFuel.toFixed(1)}% remaining.`,
            };
          }

          // Geofence overlap checks
          geofences.forEach((gf) => {
            const gDist = Math.sqrt((newX - gf.x) ** 2 + (newY - gf.y) ** 2);
            if (gDist < gf.radius) {
              if (gf.type === "RESTRICTED" && gf.status !== "VIOLATED") {
                gf.status = "VIOLATED";
                addAlert = {
                  id: "sim-gf-" + Date.now(),
                  timestamp: new Date().toISOString(),
                  vehicleReg: v.regNo,
                  type: "GEOFENCE_VIOLATION",
                  severity: "CRITICAL",
                  message: `Geofence violation: Vehicle entered Restricted Zone: ${gf.name}`,
                };
              }
            }
          });

          if (addAlert) {
            setAlerts((prevA) => [addAlert!, ...prevA]);
          }

          updated[id] = {
            ...v,
            x: newX,
            y: newY,
            speed: newSpeed,
            fuelLevel: newFuel,
            routeProgress: newProgress,
            status: newStatus,
            distanceRemainingKm: Math.max(0, v.distanceRemainingKm - 0.2 * simSpeed),
            etaMinutes: Math.max(0, v.etaMinutes - 0.2 * simSpeed),
            lastUpdate: new Date().toISOString(),
          };
        });

        return updated;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isSimActive, simSpeed, geofences]);

  // Simulation controls to manually trigger events (Modules 11 & 13)
  const triggerSimulationEvent = (
    type: "OVERSPEED" | "DEVIATION" | "FUEL_ANOMALY" | "HARSH_BRAKE" | "OFFLINE",
    vehicleId: string,
  ) => {
    setTelemetry((prev) => {
      const next = { ...prev };
      const v = next[vehicleId];
      if (!v) return prev;

      let alertMsg = "";
      let severity: "CRITICAL" | "WARNING" | "INFO" = "WARNING";

      if (type === "OVERSPEED") {
        v.speed = 128;
        v.overspeeds += 1;
        v.driverScore = Math.max(50, v.driverScore - 8);
        alertMsg = "Overspeed detected: Running at 128 km/h (Limit: 80 km/h).";
        severity = "CRITICAL";
      } else if (type === "DEVIATION") {
        v.deviationDetected = true;
        // Deviate coordinate off visual road corridor
        v.x += 45;
        v.y -= 25;
        v.driverScore = Math.max(50, v.driverScore - 5);
        alertMsg = "Route deviation detected: Left planned National Corridor Corridor.";
        severity = "CRITICAL";
      } else if (type === "FUEL_ANOMALY") {
        v.fuelAnomalyDetected = true;
        v.fuelLevel = Math.max(0, v.fuelLevel - 28);
        alertMsg = "Unexpected fuel drop alert: Major level drop (28% loss detected).";
        severity = "CRITICAL";
      } else if (type === "HARSH_BRAKE") {
        v.harshBrakes += 1;
        v.driverScore = Math.max(50, v.driverScore - 6);
        alertMsg = "Harsh braking event recorded: -2.8G decelerating force.";
        severity = "WARNING";
      } else if (type === "OFFLINE") {
        v.status = "OFFLINE";
        v.speed = 0;
        alertMsg = "Telematic connection severed: Vehicle is OFFLINE.";
        severity = "CRITICAL";
      }

      const newAlert: ControlTowerAlert = {
        id: "trig-" + Date.now(),
        timestamp: new Date().toISOString(),
        vehicleReg: v.regNo,
        type: type === "HARSH_BRAKE" ? "SAFETY" : type,
        severity,
        message: alertMsg,
      };

      setAlerts((prevA) => [newAlert, ...prevA]);

      // Log to audit log
      logAudit(tenantId, `TELEMETRY_ALERT_${type}`, "vehicle", vehicleId, null, v).catch(() => {});

      return next;
    });
  };

  // Re-connect / heal telematic state
  const resetTelemetry = (vehicleId: string) => {
    setTelemetry((prev) => {
      const next = { ...prev };
      const v = next[vehicleId];
      if (v) {
        v.status = "MOVING";
        v.speed = 68;
        v.fuelAnomalyDetected = false;
        v.deviationDetected = false;
        v.unauthorizedStop = false;
        v.fuelLevel = 80;
        v.ignition = "ON";
      }
      return next;
    });
  };

  // Computed stats for Operations Center (Module 10)
  const stats = useMemo(() => {
    const list = Object.values(telemetry);
    const live = list.length;
    const moving = list.filter((v) => v.status === "MOVING").length;
    const idle = list.filter((v) => v.status === "IDLE").length;
    const stopped = list.filter((v) => v.status === "STOPPED").length;
    const offline = list.filter((v) => v.status === "OFFLINE").length;

    const activeTrips = list.filter((v) => v.status === "MOVING" && v.routeProgress < 100).length;
    const delayedTrips = list.filter((v) => v.deviationDetected || v.etaMinutes > 200).length;

    // Average driver performance safety score
    const avgSafety =
      list.length > 0
        ? Math.round(list.reduce((sum, v) => sum + v.driverScore, 0) / list.length)
        : 95;

    // Total fuel spent & efficiency
    const totalOdo = list.reduce((sum, v) => sum + v.odometer, 0);
    const avgFuelEfficiency = 4.2; // 4.2 km / litre

    return {
      live,
      moving,
      idle,
      stopped,
      offline,
      activeTrips,
      delayedTrips,
      avgSafety,
      totalOdo,
      avgFuelEfficiency,
    };
  }, [telemetry]);

  const activeTelemetry = selectedVehicleId ? telemetry[selectedVehicleId] : null;

  return (
    <div className="space-y-6">
      {/* ── HEADER PANEL ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-white/5 pb-4">
        <div>
          <div className="text-[10px] text-[#D2F53E] font-bold uppercase tracking-[0.2em] mb-1">
            Global Fleet Control Tower
          </div>
          <h1 className="text-3xl font-black tracking-tight text-white font-serif-i">
            Telematic & Route Intelligence
          </h1>
        </div>

        {/* Tab Selection */}
        <div className="mt-4 md:mt-0 flex flex-wrap gap-1 p-1 bg-white/5 rounded-xl border border-white/10">
          {[
            { id: "map", label: "Live Command Map", icon: "🛰️" },
            { id: "trips", label: "Trip Tracking Center", icon: "🗺️" },
            { id: "safety", label: "Driver Behavior", icon: "🏆" },
            { id: "fuel", label: "Fuel Intelligence", icon: "⛽" },
            { id: "geofences", label: "Geofencing Console", icon: "🛡️" },
            { id: "analytics", label: "Control Tower KPI", icon: "📊" },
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

      {/* ── OPERATIONS METRIC BAR ── */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
          <div className="text-[10px] text-white/40 uppercase tracking-widest font-extrabold mb-1">
            Live Fleet
          </div>
          <div className="text-xl font-black text-white">{stats.live} Vehicles</div>
          <div className="text-[10px] text-emerald-400 mt-1">● {stats.moving} Moving Corridor</div>
        </div>

        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
          <div className="text-[10px] text-white/40 uppercase tracking-widest font-extrabold mb-1">
            Active Trips
          </div>
          <div className="text-xl font-black text-[#D2F53E]">{stats.activeTrips} Running</div>
          <div className="text-[10px] text-white/40 mt-1">
            {stats.delayedTrips} Delayed/Deviated
          </div>
        </div>

        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
          <div className="text-[10px] text-white/40 uppercase tracking-widest font-extrabold mb-1">
            Fleet Safety
          </div>
          <div className="text-xl font-black text-white">{stats.avgSafety}% Score</div>
          <div className="text-[10px] text-[#D2F53E] mt-1">★ Tier 1 Operations</div>
        </div>

        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
          <div className="text-[10px] text-white/40 uppercase tracking-widest font-extrabold mb-1">
            Telemetry Status
          </div>
          <div className="flex gap-2 items-center text-sm font-bold text-white mt-1">
            <span className="text-emerald-400">● {stats.moving}</span>
            <span className="text-amber-400">● {stats.idle}</span>
            <span className="text-gray-500">● {stats.stopped}</span>
            <span className="text-red-500">● {stats.offline}</span>
          </div>
          <div className="text-[9px] text-white/30 uppercase tracking-wider mt-1">
            Move | Idle | Stop | Off
          </div>
        </div>

        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4">
          <div className="text-[10px] text-white/40 uppercase tracking-widest font-extrabold mb-1">
            Fuel Economy
          </div>
          <div className="text-xl font-black text-white">{stats.avgFuelEfficiency} km/L</div>
          <div className="text-[10px] text-emerald-400 mt-1">Standard fleet baseline</div>
        </div>

        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4 flex flex-col justify-between">
          <div className="text-[10px] text-white/40 uppercase tracking-widest font-extrabold">
            Sim Engine
          </div>
          <div className="flex items-center gap-1.5 mt-1">
            <button
              onClick={() => setIsSimActive(!isSimActive)}
              className={`px-2 py-0.5 rounded text-[10px] font-bold ${isSimActive ? "bg-[#D2F53E]/20 text-[#D2F53E]" : "bg-white/10 text-white"}`}
            >
              {isSimActive ? "RUNNING" : "PAUSED"}
            </button>
            <select
              value={simSpeed}
              onChange={(e) => setSimSpeed(parseInt(e.target.value))}
              className="bg-black/50 border border-white/10 rounded text-[9px] text-[#D2F53E] px-1 py-0.5"
            >
              <option value="1">1x Speed</option>
              <option value="2">2x Speed</option>
              <option value="5">5x Speed</option>
            </select>
          </div>
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────── */}
      {/* SUB-TAB 1: LIVE COMMAND MAP PANEL                         */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSubTab === "map" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main Visual Map (Satellite, Road, Terrain, Dark) */}
          <div className="lg:col-span-8 bg-white/[0.02] border border-white/10 rounded-3xl p-5 flex flex-col relative overflow-hidden min-h-[500px]">
            {/* Map Header Overlay Controls */}
            <div className="absolute top-8 left-8 z-10 flex gap-2 p-1 bg-black/60 backdrop-blur-md rounded-xl border border-white/10">
              {[
                { id: "dark", label: "Dark Grid" },
                { id: "satellite", label: "Satellite" },
                { id: "road", label: "Road Grid" },
                { id: "terrain", label: "Terrain Contour" },
              ].map((mode) => (
                <button
                  key={mode.id}
                  onClick={() => setMapMode(mode.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-bold tracking-wide transition-all ${
                    mapMode === mode.id
                      ? "bg-[#D2F53E] text-black"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            <div className="absolute top-8 right-8 z-10 flex items-center gap-4 bg-black/60 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/10">
              <label className="flex items-center gap-1.5 text-[10px] font-bold text-white cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showGeofences}
                  onChange={(e) => setShowGeofences(e.target.checked)}
                  className="rounded bg-black border-white/20 text-[#D2F53E] focus:ring-0"
                />
                Show Geofence Zones
              </label>
            </div>

            {/* HIGH-TECH GIS SVG VECTOR CANVAS */}
            <div
              className={`flex-1 rounded-2xl border border-white/5 relative overflow-hidden transition-all duration-500 ${
                mapMode === "satellite"
                  ? "bg-[#050B14]"
                  : mapMode === "road"
                    ? "bg-[#0b0f19]"
                    : mapMode === "terrain"
                      ? "bg-[#111713]"
                      : "bg-[#07090e]"
              }`}
            >
              {/* Animated HUD Grid Lines for Cybernetic Look */}
              <div className="absolute inset-0 bg-grid-pattern opacity-10 pointer-events-none" />

              {/* Map background grids and overlays */}
              <svg
                width="100%"
                height="100%"
                viewBox="0 0 800 450"
                className="w-full h-full select-none cursor-crosshair"
              >
                <defs>
                  {/* Glowing Marker Filters */}
                  <filter id="glow-lime" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                  <filter id="glow-red" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                  <radialGradient id="satellite-mesh" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#1a365d" stopOpacity="0.2" />
                    <stop offset="100%" stopColor="#050B14" stopOpacity="0.8" />
                  </radialGradient>
                </defs>

                {/* SATELLITE RADAR SWEEP EFFECT */}
                {mapMode === "satellite" && (
                  <circle
                    cx="400"
                    cy="225"
                    r="300"
                    fill="url(#satellite-mesh)"
                    stroke="rgba(210,245,62,0.04)"
                    strokeWidth="1"
                  />
                )}

                {/* HIGHWAY VECTOR PATHS (LOGISTIC CORRIDORS) */}
                <g
                  stroke={mapMode === "road" ? "rgba(34,211,238,0.25)" : "rgba(255,255,255,0.06)"}
                  strokeWidth="2.5"
                  fill="none"
                  strokeLinecap="round"
                >
                  {/* NH-8 Corridor: Delhi -> Ahmedabad -> Mumbai */}
                  <path
                    d="M 380,80 Q 280,180 230,260"
                    strokeDasharray={mapMode === "road" ? "4,4" : undefined}
                  />
                  {/* Pune Highway Corridor */}
                  <path d="M 230,260 L 260,290" />
                  {/* NH-4 Corridor: Pune -> Bangalore -> Chennai */}
                  <path d="M 260,290 Q 280,320 300,350 L 370,360" />
                  {/* Central Corridor: Delhi -> Nagpur -> Chennai */}
                  <path d="M 380,80 L 420,220 L 370,360" />
                </g>

                {/* TERRAIN WAVE CONTOURS */}
                {mapMode === "terrain" && (
                  <g stroke="rgba(16,185,129,0.06)" strokeWidth="1" fill="none">
                    <path d="M 100,50 Q 200,80 300,40 T 500,80 T 700,50" />
                    <path d="M 120,100 Q 220,130 320,90 T 520,130 T 720,100" />
                    <path d="M 90,150 Q 190,180 290,140 T 490,180 T 690,150" />
                    <path d="M 110,200 Q 210,230 310,190 T 510,230 T 710,200" />
                    <path d="M 80,300 Q 180,330 280,290 T 480,330 T 680,300" />
                  </g>
                )}

                {/* CITY HUBS AND DEPOTS */}
                {Object.entries(CITY_COORDS).map(([key, c]) => (
                  <g key={key} transform={`translate(${c.x}, ${c.y})`}>
                    <circle r="6" fill="#D2F53E" opacity="0.3" className="animate-ping" />
                    <circle r="4" fill="#D2F53E" />
                    <text
                      y="-10"
                      textAnchor="middle"
                      fill="white"
                      className="text-[9px] font-mono tracking-wider font-bold opacity-60"
                    >
                      {key}
                    </text>
                  </g>
                ))}

                {/* GEOFENCE LAYERS (Module 4) */}
                {showGeofences &&
                  geofences.map((gf) => {
                    const strokeColor =
                      gf.type === "RESTRICTED"
                        ? "rgba(239,68,68,0.5)"
                        : gf.type === "WAREHOUSE"
                          ? "rgba(210,245,62,0.4)"
                          : "rgba(59,130,246,0.4)";
                    const fillColor =
                      gf.type === "RESTRICTED"
                        ? "rgba(239,68,68,0.03)"
                        : gf.type === "WAREHOUSE"
                          ? "rgba(210,245,62,0.02)"
                          : "rgba(59,130,246,0.02)";
                    return (
                      <g key={gf.id}>
                        <circle
                          cx={gf.x}
                          cy={gf.y}
                          r={gf.radius}
                          fill={fillColor}
                          stroke={strokeColor}
                          strokeWidth="1.5"
                          strokeDasharray="3,3"
                        />
                        <text
                          x={gf.x}
                          y={gf.y + gf.radius + 12}
                          textAnchor="middle"
                          fill="rgba(255,255,255,0.4)"
                          className="text-[8px] font-mono font-bold"
                        >
                          {gf.name}
                        </text>
                      </g>
                    );
                  })}

                {/* LIVE VEHICLE TELEMETRY POINTERS (Module 2) */}
                {Object.values(telemetry).map((v) => {
                  const isSelected = selectedVehicleId === v.vehicleId;
                  const isWarning = v.deviationDetected || v.fuelAnomalyDetected;

                  let pointerColor = "#D2F53E"; // Moving/Normal
                  if (v.status === "OFFLINE") pointerColor = "#6b7280";
                  else if (v.status === "STOPPED") pointerColor = "#3b82f6";
                  else if (v.status === "IDLE") pointerColor = "#f59e0b";
                  else if (isWarning) pointerColor = "#ef4444";

                  return (
                    <g
                      key={v.vehicleId}
                      transform={`translate(${v.x}, ${v.y})`}
                      className="cursor-pointer"
                      onClick={() => setSelectedVehicleId(v.vehicleId)}
                    >
                      {/* Pulse Ring */}
                      {v.status === "MOVING" && (
                        <circle
                          r="12"
                          fill="none"
                          stroke={pointerColor}
                          strokeWidth="1"
                          opacity="0.3"
                          className="animate-ping"
                        />
                      )}

                      {/* Anchor Outline */}
                      <circle
                        r={isSelected ? "8" : "5"}
                        fill={pointerColor}
                        stroke="black"
                        strokeWidth="1.5"
                        filter={pointerColor === "#ef4444" ? "url(#glow-red)" : "url(#glow-lime)"}
                      />

                      {/* Heading Arrow indicator */}
                      <polygon
                        points="0,-8 -3,-3 3,-3"
                        fill={pointerColor}
                        transform={`rotate(${v.heading})`}
                        opacity={v.status === "MOVING" ? 1 : 0}
                      />

                      {/* Floating Vehicle Label */}
                      <text
                        y={isSelected ? "-16" : "-10"}
                        textAnchor="middle"
                        fill={isSelected ? "#D2F53E" : "white"}
                        className="text-[9px] font-mono font-bold tracking-tight bg-black px-1 rounded border border-white/10"
                      >
                        {v.regNo}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Side Panel: Selected Vehicle Telemetry / Action Controls */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            {/* Mission Telemetry Card (Module 2 & 5) */}
            <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5">
              {activeTelemetry ? (
                <div className="space-y-4">
                  <div className="flex justify-between items-start border-b border-white/5 pb-3">
                    <div>
                      <div className="text-[10px] text-white/40 uppercase tracking-widest font-extrabold">
                        Selected Telecast
                      </div>
                      <h2 className="text-xl font-black text-white">{activeTelemetry.regNo}</h2>
                    </div>
                    <div className="flex flex-col items-end">
                      <ERPBadge
                        status={
                          activeTelemetry.status === "MOVING"
                            ? "RUNNING"
                            : activeTelemetry.status === "STOPPED"
                              ? "COMPLETED"
                              : "SETTLED"
                        }
                      />
                      <span className="text-[9px] text-white/40 mt-1 font-mono">
                        Last seen: {new Date(activeTelemetry.lastUpdate).toLocaleTimeString()}
                      </span>
                    </div>
                  </div>

                  {/* Telemetry Core Grid */}
                  <div className="grid grid-cols-2 gap-3.5">
                    <div className="bg-black/30 p-2.5 rounded-xl border border-white/5">
                      <div className="text-[9px] text-white/30 font-extrabold uppercase">
                        GPS Coordinates
                      </div>
                      <div className="text-[11px] font-mono text-white/90 mt-0.5">
                        {activeTelemetry.lat.toFixed(4)}N, {activeTelemetry.lng.toFixed(4)}E
                      </div>
                    </div>

                    <div className="bg-black/30 p-2.5 rounded-xl border border-white/5">
                      <div className="text-[9px] text-white/30 font-extrabold uppercase">
                        Current Speed
                      </div>
                      <div className="text-base font-black text-[#D2F53E] mt-0.5">
                        {activeTelemetry.speed}{" "}
                        <span className="text-[10px] font-normal text-white/40">km/h</span>
                      </div>
                    </div>

                    <div className="bg-black/30 p-2.5 rounded-xl border border-white/5">
                      <div className="text-[9px] text-white/30 font-extrabold uppercase">
                        Fuel Reservoir
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${activeTelemetry.fuelLevel < 20 ? "bg-red-500 animate-pulse" : "bg-[#D2F53E]"}`}
                            style={{ width: `${activeTelemetry.fuelLevel}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono font-bold text-white">
                          {Math.round(activeTelemetry.fuelLevel)}%
                        </span>
                      </div>
                    </div>

                    <div className="bg-black/30 p-2.5 rounded-xl border border-white/5">
                      <div className="text-[9px] text-white/30 font-extrabold uppercase">
                        Odometer
                      </div>
                      <div className="text-sm font-black text-white mt-0.5">
                        {activeTelemetry.odometer.toLocaleString()} km
                      </div>
                    </div>
                  </div>

                  {/* System Flag indicators */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs p-2 bg-white/[0.01] border border-white/5 rounded-lg">
                      <span className="text-white/50">Ignition Status</span>
                      <span
                        className={`font-bold ${activeTelemetry.ignition === "ON" ? "text-emerald-400" : "text-gray-500"}`}
                      >
                        {activeTelemetry.ignition}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs p-2 bg-white/[0.01] border border-white/5 rounded-lg">
                      <span className="text-white/50">Route Deviation Check</span>
                      <span
                        className={`font-bold ${activeTelemetry.deviationDetected ? "text-red-400" : "text-emerald-400"}`}
                      >
                        {activeTelemetry.deviationDetected ? "⚠ CRITICAL DEVIATION" : "✓ ON ROUTE"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs p-2 bg-white/[0.01] border border-white/5 rounded-lg">
                      <span className="text-white/50">Fuel Leak Anomalies</span>
                      <span
                        className={`font-bold ${activeTelemetry.fuelAnomalyDetected ? "text-red-400 animate-pulse" : "text-emerald-400"}`}
                      >
                        {activeTelemetry.fuelAnomalyDetected ? "⚠ EXTREME DROP" : "✓ NORMAL SPEND"}
                      </span>
                    </div>
                  </div>

                  {/* SIMULATION TROUBLESHOOTING ACTIONS (Modules 10, 11) */}
                  <div className="border-t border-white/5 pt-3.5">
                    <h3 className="text-[10px] text-white/40 font-extrabold uppercase tracking-widest mb-2">
                      Simulate Telematics Scenarios
                    </h3>

                    {activeTelemetry.status === "OFFLINE" ? (
                      <button
                        onClick={() => resetTelemetry(activeTelemetry.vehicleId)}
                        className="w-full flex items-center justify-center gap-1.5 px-4 py-2 bg-[#D2F53E] text-black font-extrabold text-xs rounded-xl hover:shadow-lg transition"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Re-Connect Telematics GPS Link
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() =>
                            triggerSimulationEvent("OVERSPEED", activeTelemetry.vehicleId)
                          }
                          className="px-2 py-1.5 bg-red-950/20 border border-red-500/20 text-red-300 rounded-lg text-[10px] font-bold hover:bg-red-950/30 transition text-left"
                        >
                          ⚡ Overspeeding Limit
                        </button>
                        <button
                          onClick={() =>
                            triggerSimulationEvent("DEVIATION", activeTelemetry.vehicleId)
                          }
                          className="px-2 py-1.5 bg-red-950/20 border border-red-500/20 text-red-300 rounded-lg text-[10px] font-bold hover:bg-red-950/30 transition text-left"
                        >
                          🗺 Route Deviation
                        </button>
                        <button
                          onClick={() =>
                            triggerSimulationEvent("FUEL_ANOMALY", activeTelemetry.vehicleId)
                          }
                          className="px-2 py-1.5 bg-red-950/20 border border-red-500/20 text-red-300 rounded-lg text-[10px] font-bold hover:bg-red-950/30 transition text-left"
                        >
                          ⛽ Drop/Leak Anomaly
                        </button>
                        <button
                          onClick={() =>
                            triggerSimulationEvent("HARSH_BRAKE", activeTelemetry.vehicleId)
                          }
                          className="px-2 py-1.5 bg-amber-950/20 border border-amber-500/20 text-amber-300 rounded-lg text-[10px] font-bold hover:bg-amber-950/30 transition text-left"
                        >
                          🛑 Harsh Brake (-2.8G)
                        </button>
                        <button
                          onClick={() =>
                            triggerSimulationEvent("OFFLINE", activeTelemetry.vehicleId)
                          }
                          className="col-span-2 px-2 py-1.5 bg-gray-900 border border-gray-700 text-gray-400 rounded-lg text-[10px] font-bold hover:bg-gray-800 transition text-center"
                        >
                          🔌 Kill Telemetry Power
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center text-white/30 flex flex-col items-center justify-center gap-2">
                  <Navigation className="w-8 h-8 opacity-40 animate-pulse" />
                  <p className="text-xs">No telematic link selected.</p>
                  <p className="text-[10px] text-white/20">
                    Click any pulsing vehicle locator node on the map corridor to establish live
                    tracking.
                  </p>
                </div>
              )}
            </div>

            {/* Live Executive Alert Stream (Module 11) */}
            <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 flex-1 flex flex-col min-h-[220px]">
              <h3 className="text-xs uppercase font-extrabold text-white/40 tracking-wider mb-3 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-[#D2F53E]" /> Critical Alert Feed
              </h3>

              <div className="space-y-2 overflow-y-auto max-h-[200px] flex-1">
                {alerts.length === 0 ? (
                  <div className="text-center py-8 text-white/20 text-xs">
                    No active telematic warnings reported.
                  </div>
                ) : (
                  alerts.map((a) => (
                    <div
                      key={a.id}
                      className={`p-3 rounded-xl border text-xs flex gap-2.5 transition duration-150 ${
                        a.severity === "CRITICAL"
                          ? "bg-red-950/20 border-red-500/20 text-red-200"
                          : a.severity === "WARNING"
                            ? "bg-amber-950/20 border-amber-500/20 text-amber-200"
                            : "bg-white/[0.02] border-white/10 text-white/80"
                      }`}
                    >
                      <span className="text-base select-none">
                        {a.type === "OVERSPEED"
                          ? "⚡"
                          : a.type === "GEOFENCE_VIOLATION"
                            ? "🛡️"
                            : a.type === "FUEL_ANOMALY"
                              ? "⛽"
                              : "⚠"}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-[#D2F53E]">
                            {a.vehicleReg}
                          </span>
                          <span className="text-[9px] opacity-40 font-mono">
                            {new Date(a.timestamp).toLocaleTimeString()}
                          </span>
                        </div>
                        <p className="mt-0.5 text-white/70 leading-relaxed text-[11px]">
                          {a.message}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* SUB-TAB 2: TRIP TRACKING CENTER                          */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSubTab === "trips" && (
        <div className="space-y-6">
          <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-5">
            <h2 className="text-base font-bold text-white mb-4">Route Intelligence & ETA Log</h2>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/5 text-white/40 uppercase text-[10px] tracking-widest font-extrabold">
                    <th className="py-3 px-4">Vehicle/Ref</th>
                    <th className="py-3 px-4">Planned Corridor</th>
                    <th className="py-3 px-4">Distance Metric</th>
                    <th className="py-3 px-4">Estimated Toll Cost</th>
                    <th className="py-3 px-4">Route Deviation Check</th>
                    <th className="py-3 px-4">ETA Status</th>
                    <th className="py-3 px-4">Compliance Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-white/90">
                  {Object.values(telemetry).map((v) => {
                    const deviation = v.deviationDetected;
                    let etaBadge = (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950/30 text-emerald-400">
                        ON TIME
                      </span>
                    );
                    if (v.status === "OFFLINE") {
                      etaBadge = (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-900 text-gray-500">
                          OFFLINE
                        </span>
                      );
                    } else if (deviation || v.etaMinutes > 150) {
                      etaBadge = (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-950/30 text-red-400">
                          DELAYED
                        </span>
                      );
                    } else if (v.etaMinutes > 60) {
                      etaBadge = (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-950/30 text-amber-400">
                          AT RISK
                        </span>
                      );
                    }

                    return (
                      <tr key={v.vehicleId} className="hover:bg-white/[0.02] transition">
                        <td className="py-4 px-4">
                          <div className="font-black text-white">{v.regNo}</div>
                          <div className="text-[10px] text-white/40 mt-0.5 font-mono">
                            TRP-SIM-{v.regNo.substring(0, 3)}
                          </div>
                        </td>
                        <td className="py-4 px-4">
                          <div className="font-semibold text-white/80">
                            Mumbai Corridor Hub → Delhi Express
                          </div>
                          <div className="w-32 h-1 bg-white/5 rounded-full overflow-hidden mt-1.5">
                            <div
                              className="h-full bg-[#D2F53E]"
                              style={{ width: `${v.routeProgress}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-4 px-4">
                          <div className="font-bold text-white">
                            {Math.round(v.distanceRemainingKm)} km remaining
                          </div>
                          <div className="text-[10px] text-white/40 mt-0.5">
                            Speed: {v.speed} km/h
                          </div>
                        </td>
                        <td className="py-4 px-4">
                          <div className="font-bold text-white">{formatINR(v.tollPaid)}</div>
                          <div className="text-[10px] text-white/40 mt-0.5">
                            FASTag Auto-Debit ready
                          </div>
                        </td>
                        <td className="py-4 px-4">
                          {deviation ? (
                            <span className="text-red-400 font-bold">⚠ ROUTE DEVIATION</span>
                          ) : (
                            <span className="text-emerald-400 font-bold">✓ ON ROUTE CORRIDOR</span>
                          )}
                        </td>
                        <td className="py-4 px-4">
                          {etaBadge}
                          {v.etaMinutes > 0 && (
                            <div className="text-[10px] text-white/40 mt-1 font-mono">
                              ~{Math.round(v.etaMinutes)} mins arrival
                            </div>
                          )}
                        </td>
                        <td className="py-4 px-4">
                          <span
                            className={`font-mono font-bold ${v.driverScore > 85 ? "text-emerald-400" : "text-amber-400"}`}
                          >
                            {v.driverScore}% score
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* SUB-TAB 3: DRIVER BEHAVIOR ANALYTICS                     */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSubTab === "safety" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-white/[0.02] border border-white/10 rounded-2xl p-5">
            <h2 className="text-base font-bold text-white mb-4">Driving Analytics Monitor</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/5 text-white/40 uppercase text-[10px] tracking-widest font-extrabold">
                    <th className="py-3 px-4">Driver Profile</th>
                    <th className="py-3 px-4 text-center">Harsh Braking Events</th>
                    <th className="py-3 px-4 text-center">Overspeed Detections</th>
                    <th className="py-3 px-4 text-center">Idles Count</th>
                    <th className="py-3 px-4 text-right">Agg safety Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {Object.values(telemetry).map((v, idx) => (
                    <tr key={v.vehicleId} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4">
                        <div className="font-bold text-white">Driver Partner #{1000 + idx}</div>
                        <div className="text-[10px] text-white/45 font-mono">
                          {v.regNo} (Lic: DL-14202026)
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center text-amber-400 font-bold">
                        {v.harshBrakes}
                      </td>
                      <td className="py-3 px-4 text-center text-red-400 font-bold">
                        {v.overspeeds}
                      </td>
                      <td className="py-3 px-4 text-center text-white/60">{v.idles}</td>
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`font-black ${v.driverScore > 88 ? "text-[#D2F53E]" : v.driverScore > 75 ? "text-amber-400" : "text-red-400"}`}
                        >
                          {v.driverScore} / 100
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-white mb-3">Safety Leaderboard</h3>
            <p className="text-xs text-white/50 mb-4">
              Rankings based on telemetry harsh maneuvers, overspeed compliance, and fuel idling
              optimization.
            </p>

            <div className="space-y-3">
              {Object.values(telemetry)
                .sort((a, b) => b.driverScore - a.driverScore)
                .map((v, idx) => (
                  <div
                    key={v.vehicleId}
                    className="flex items-center justify-between p-3 bg-black/40 border border-white/5 rounded-xl"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-5 h-5 rounded-full bg-white/5 flex items-center justify-center text-[10px] font-bold text-[#D2F53E]">
                        #{idx + 1}
                      </span>
                      <div>
                        <div className="text-xs font-bold text-white">{v.regNo}</div>
                        <div className="text-[10px] text-white/40">Vehicle telematics key</div>
                      </div>
                    </div>
                    <span className="text-xs font-black text-white">{v.driverScore} Score</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* SUB-TAB 4: FUEL INTELLIGENCE                             */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSubTab === "fuel" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 bg-white/[0.02] border border-white/10 rounded-2xl p-5">
              <h2 className="text-base font-bold text-white mb-4">Fuel Usage & Consumption Rate</h2>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-white/5 text-white/40 uppercase text-[10px] tracking-widest font-extrabold">
                      <th className="py-3 px-4">Vehicle</th>
                      <th className="py-3 px-4">Fuel Level %</th>
                      <th className="py-3 px-4">Fuel Temp</th>
                      <th className="py-3 px-4">Average Mileage</th>
                      <th className="py-3 px-4">Anomalies Detected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {Object.values(telemetry).map((v) => (
                      <tr key={v.vehicleId} className="hover:bg-white/[0.02]">
                        <td className="py-4 px-4">
                          <div className="font-bold text-white">{v.regNo}</div>
                          <div className="text-[10px] text-white/45">Corridor Route Telemetry</div>
                        </td>
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white">{Math.round(v.fuelLevel)}%</span>
                            <div className="w-20 h-1.5 bg-white/5 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#D2F53E]"
                                style={{ width: `${v.fuelLevel}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-4 font-mono">{v.fuelTemp}°C</td>
                        <td className="py-4 px-4">4.2 km/L</td>
                        <td className="py-4 px-4">
                          {v.fuelAnomalyDetected ? (
                            <span className="text-red-400 font-bold animate-pulse flex items-center gap-1">
                              <Droplet className="w-3.5 h-3.5 fill-red-400" /> CRITICAL DROP
                              (ANOMALY)
                            </span>
                          ) : (
                            <span className="text-emerald-400 font-bold flex items-center gap-1">
                              ✓ Normal Consumption
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-white">Fuel Intelligence Insights</h3>
              <p className="text-xs text-white/50 leading-relaxed">
                The telematic fuel algorithms analyze continuous fuel levels and flag sudden drops
                during ignition 'OFF' or unexpected spend trends.
              </p>

              <div className="bg-black/50 border border-white/5 p-4 rounded-xl space-y-2">
                <div className="text-[10px] text-white/40 uppercase tracking-wider font-bold">
                  Total Fuel Cost Save (Est.)
                </div>
                <div className="text-2xl font-black text-[#D2F53E]">₹42,800</div>
                <p className="text-[10px] text-emerald-400">
                  ✓ 8% optimization due to low idle alarms
                </p>
              </div>

              <div className="bg-black/50 border border-white/5 p-4 rounded-xl space-y-2">
                <div className="text-[10px] text-white/40 uppercase tracking-wider font-bold">
                  Idle Fuel Waste Rate
                </div>
                <div className="text-2xl font-black text-amber-400">1.4 L/hour</div>
                <p className="text-[10px] text-white/40">Average across the whole active fleet</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* SUB-TAB 5: GEOFENCING CONSOLE                             */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSubTab === "geofences" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-white/[0.02] border border-white/10 rounded-2xl p-5">
            <h2 className="text-base font-bold text-white mb-4">Geofence Monitoring Zones</h2>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/5 text-white/40 uppercase text-[10px] tracking-widest font-extrabold">
                    <th className="py-3 px-4">Zone Name</th>
                    <th className="py-3 px-4">Zone Category</th>
                    <th className="py-3 px-4">Map Coordinates</th>
                    <th className="py-3 px-4">Detection Radius</th>
                    <th className="py-3 px-4">Zone Alert status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {geofences.map((gf) => (
                    <tr key={gf.id} className="hover:bg-white/[0.02]">
                      <td className="py-4 px-4 font-bold text-white">{gf.name}</td>
                      <td className="py-4 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            gf.type === "WAREHOUSE"
                              ? "bg-cyan-950/30 text-cyan-400"
                              : gf.type === "RESTRICTED"
                                ? "bg-red-950/30 text-red-400"
                                : "bg-white/5 text-white"
                          }`}
                        >
                          {gf.type}
                        </span>
                      </td>
                      <td className="py-4 px-4 font-mono">
                        X: {gf.x} px | Y: {gf.y} px
                      </td>
                      <td className="py-4 px-4">{gf.radius} km grid</td>
                      <td className="py-4 px-4">
                        {gf.status === "VIOLATED" ? (
                          <span className="text-red-400 font-bold animate-pulse">
                            ⚠ VIOLATION REPORTED
                          </span>
                        ) : (
                          <span className="text-emerald-400 font-bold">✓ SECURE ZONE</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">Geofence Alarm Logs</h3>
            <p className="text-xs text-white/50 leading-relaxed">
              When a logistics vehicle crosses the outer boundary of depot coordinates or visits
              restricted corridors without clearance.
            </p>

            <div className="space-y-3">
              <div className="p-3 bg-red-950/20 border border-red-500/20 rounded-xl text-xs">
                <div className="flex justify-between text-[10px] font-bold opacity-60">
                  <span>DEPOT BYPASS</span>
                  <span>11:32 AM</span>
                </div>
                <p className="mt-1 text-white/80 font-bold">
                  Vehicle MH-12-FF-2026 entered Restricted Zone: NH-4 Restricted Bypass Zone
                </p>
              </div>

              <div className="p-3 bg-white/[0.02] border border-white/5 rounded-xl text-xs">
                <div className="flex justify-between text-[10px] font-bold opacity-60">
                  <span>DEPOT ARRIVAL</span>
                  <span>10:45 AM</span>
                </div>
                <p className="mt-1 text-white/80">
                  Vehicle DL-01-AA-9999 entered Depot Zone: Mumbai Port Container Depot
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────── */}
      {/* SUB-TAB 6: CONTROL TOWER KPI ANALYTICS                  */}
      {/* ──────────────────────────────────────────────────────── */}
      {activeSubTab === "analytics" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-white/[0.02] border border-white/10 rounded-2xl p-5">
            <h2 className="text-base font-bold text-white mb-4">
              Operations Control Tower Metrics
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-black/30 p-4 rounded-xl border border-white/5 space-y-2">
                <div className="text-[10px] text-white/40 uppercase tracking-wider font-bold">
                  Total Fleet Utilization
                </div>
                <div className="text-3xl font-black text-[#D2F53E]">84.2%</div>
                <p className="text-[10px] text-white/50">
                  Average vehicle uptime over past 30 days
                </p>
              </div>

              <div className="bg-black/30 p-4 rounded-xl border border-white/5 space-y-2">
                <div className="text-[10px] text-white/40 uppercase tracking-wider font-bold">
                  Route Efficiency Score
                </div>
                <div className="text-3xl font-black text-white">92.6%</div>
                <p className="text-[10px] text-emerald-400">
                  ✓ 2% improvement from route optimization
                </p>
              </div>

              <div className="bg-black/30 p-4 rounded-xl border border-white/5 space-y-2">
                <div className="text-[10px] text-white/40 uppercase tracking-wider font-bold">
                  Trip Success Rate
                </div>
                <div className="text-3xl font-black text-white">99.4%</div>
                <p className="text-[10px] text-white/50">
                  Completed trips within target SLA window
                </p>
              </div>

              <div className="bg-black/30 p-4 rounded-xl border border-white/5 space-y-2">
                <div className="text-[10px] text-white/40 uppercase tracking-wider font-bold">
                  Delivery SLA Compliance
                </div>
                <div className="text-3xl font-black text-amber-400">91.8%</div>
                <p className="text-[10px] text-white/40">On-time arrivals at client hubs</p>
              </div>
            </div>
          </div>

          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">Vehicle Performance Rating</h3>

            <div className="space-y-2">
              {[
                {
                  reg: "KA-03-BB-8888",
                  type: "Container (32 Ton)",
                  rating: "Excellent",
                  score: 98,
                },
                { reg: "MH-12-FF-2026", type: "Dumper (35 Ton)", rating: "Excellent", score: 94 },
                { reg: "DL-01-AA-9999", type: "Trailer (40 Ton)", rating: "Good", score: 88 },
                { reg: "GJ-05-CC-7777", type: "Tanker (28 Ton)", rating: "At Risk", score: 72 },
              ].map((item) => (
                <div
                  key={item.reg}
                  className="p-3 bg-black/40 border border-white/5 rounded-xl flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-bold text-white">{item.reg}</div>
                    <div className="text-[9px] text-white/40">{item.type}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold text-white">{item.score}%</div>
                    <div
                      className={`text-[9px] ${item.score > 90 ? "text-[#D2F53E]" : item.score > 80 ? "text-white/60" : "text-red-400"}`}
                    >
                      {item.rating}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
