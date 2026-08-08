import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { InvoiceEditorModal } from "@/components/billing/InvoiceEditorModal";
import { InvoiceArchive } from "@/components/billing/InvoiceArchive";
import { syncCockpitToERP } from "@/lib/erp-store";
import { ClientRequestsPanel } from "@/components/ClientRequestsPanel";
import { UserManagement } from "@/components/rbac/UserManagement";
import { getCurrentUserRole, type UserRole } from "@/services/rbacService";
import { submitClientRequest, fetchClientRequests, type ClientRequest, type ClientRequestInsert } from "@/services/clientRequestService";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "Operational Cockpit — FleetNova AI" },
      {
        name: "description",
        content:
          "Multi-tenant freight cockpit: AI manifest parser, trip ingestion and real-time auditing ledger.",
      },
    ],
  }),
});

type InvoiceStatus = "PAID" | "PENDING" | "OVERDUE";

interface Trip {
  id: string;
  tenant_id: string;
  client: string;
  truck: string;
  origin: string;
  destination: string;
  material: string;
  tons: number;
  freight: number;
  tax: number;
  total: number;
  status: InvoiceStatus;
  trip_date: string;
}

interface Profile {
  id: string;
  tenant_id: string;
  tenant_name: string;
  operator_name: string;
  work_email: string;
}

const GST_RATE = 0.18;

function parseManifest(raw: string): Partial<Trip> | null {
  if (!raw.trim()) return null;
  const tonsMatch = raw.match(/(\d+(?:\.\d+)?)\s*(?:t|tons?|tn)\b/i);
  const moneyMatch =
    raw.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/i) ||
    raw.match(/\b(\d{4,})\b(?!\s*(?:t|tons?))/i);
  const routeMatch = raw.match(
    /([A-Za-z][A-Za-z .]+?)\s+to\s+([A-Za-z][A-Za-z .]+?)(?=\s+[A-Z]|\s+\d|$)/i,
  );

  let client = "";
  let material = "";
  if (routeMatch) {
    const after = raw.split(/\s+to\s+/i)[1] ?? "";
    const tail = after.replace(routeMatch[2], "").trim();
    const tokens = tail
      .replace(/(\d+(?:\.\d+)?)\s*(?:t|tons?|tn)\b/i, "")
      .replace(/(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d+)?/i, "")
      .replace(/\b\d{4,}\b/, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    client = tokens.slice(0, 2).join(" ");
    material = tokens.slice(2).join(" ") || "General freight";
  }

  const tons = tonsMatch ? Number(tonsMatch[1]) : 0;
  const freight = moneyMatch ? Number(String(moneyMatch[1]).replace(/,/g, "")) : 0;
  const tax = Math.round(freight * GST_RATE);
  return {
    origin: routeMatch?.[1]?.trim() ?? "",
    destination: routeMatch?.[2]?.trim() ?? "",
    client: client || "Unassigned",
    material: material || "General freight",
    tons,
    freight,
    tax,
    total: freight + tax,
  };
}

function Dashboard() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loadingTrips, setLoadingTrips] = useState(true);
  const [role, setRole] = useState<UserRole>("CLIENT");
  const [activeTab, setActiveTab] = useState<"COCKPIT" | "RBAC" | "REQUESTS">("COCKPIT");
  const [clientRequests, setClientRequests] = useState<ClientRequest[]>([]);
  const [loadingClientRequests, setLoadingClientRequests] = useState(false);

  const [manifest, setManifest] = useState("");
  const [preview, setPreview] = useState<Partial<Trip> | null>(null);
  const [filter, setFilter] = useState<"ALL" | InvoiceStatus>("ALL");
  const [invoiceEditorTrip, setInvoiceEditorTrip] = useState<Trip | null>(null);
  const [archiveKey, setArchiveKey] = useState(0);

  const [knownClients, setKnownClients] = useState<string[]>([]);
  const [knownVehicles, setKnownVehicles] = useState<string[]>([]);
  const [knownOrigins, setKnownOrigins] = useState<string[]>([]);
  const [knownDestinations, setKnownDestinations] = useState<string[]>([]);

  const [form, setForm] = useState({
    client: "",
    truck: "",
    origin: "",
    destination: "",
    material: "",
    tons: "",
    freight: "",
  });
  const [formErr, setFormErr] = useState<Record<string, string>>({});
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // Load profile + tenant trips
  // RLS enforces tenant_id at DB level; explicit .eq() is defense-in-depth.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: sess } = await supabase.auth.getSession();
      if (!sess.session) return;
      
      const r = await getCurrentUserRole();
      if (cancelled) return;
      setRole(r);

      const { data: prof } = await supabase
        .from("profiles")
        .select("id, tenant_id, tenant_name, operator_name, work_email")
        .eq("id", sess.session.user.id)
        .maybeSingle();
      if (cancelled) return;
      setProfile(prof as Profile | null);

      // Load client requests if user is a client
      if (r === "CLIENT") {
        setLoadingClientRequests(true);
        const reqResult = await fetchClientRequests();
        if (!cancelled && !reqResult.error) {
          const email = sess.session.user.email || "";
          setClientRequests(reqResult.data.filter((req: ClientRequest) => req.email.toLowerCase() === email.toLowerCase()));
        }
        setLoadingClientRequests(false);
      }

      // Explicit tenant_id filter — belt-and-suspenders with RLS
      const tenantId = (prof as Profile | null)?.tenant_id;
      if (!tenantId) {
        setLoadingTrips(false);
        return;
      }

      const { data: tripRows, error } = await supabase
        .from("trips")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false });
      if (cancelled) return;
      if (error) setBannerErr(error.message);
      else {
        const trs = (tripRows as Trip[]) ?? [];
        setTrips(trs);

        // Extract unique suggestions from past trips
        const clients = Array.from(new Set(trs.map((t) => t.client).filter(Boolean)));
        const origins = Array.from(new Set(trs.map((t) => t.origin).filter(Boolean)));
        const dests = Array.from(new Set(trs.map((t) => t.destination).filter(Boolean)));
        const trucks = Array.from(new Set(trs.map((t) => t.truck).filter((tk) => tk && tk !== "AUTO-ASSIGN")));

        setKnownClients(clients);
        setKnownOrigins(origins);
        setKnownDestinations(dests);
        setKnownVehicles(trucks);
      }

      // Load vehicles from ERP for additional suggestions
      try {
        const { data: vRows } = await (supabase as any)
          .from("erp_vehicles")
          .select("registration_number")
          .eq("tenant_id", tenantId)
          .is("deleted_at", null);
        if (vRows && !cancelled) {
          const erpTrucks = vRows.map((v: any) => v.registration_number).filter(Boolean);
          setKnownVehicles((prev) => Array.from(new Set([...prev, ...erpTrucks])));
        }
      } catch (err) {}

      // Load vendors/clients from ERP for additional suggestions
      try {
        const { data: venRows } = await (supabase as any)
          .from("erp_vendors")
          .select("vendor_name")
          .eq("tenant_id", tenantId)
          .is("deleted_at", null);
        if (venRows && !cancelled) {
          const erpVendors = venRows.map((v: any) => v.vendor_name).filter(Boolean);
          setKnownClients((prev) => Array.from(new Set([...prev, ...erpVendors])));
        }
      } catch (err) {}

      setLoadingTrips(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const insertTrip = async (t: Omit<Trip, "id" | "tenant_id">) => {
    if (!profile) return;
    const { data, error } = await supabase
      .from("trips")
      .insert({
        tenant_id: profile.tenant_id,
        created_by: profile.id,
        client: t.client,
        truck: t.truck,
        origin: t.origin,
        destination: t.destination,
        material: t.material,
        tons: t.tons,
        freight: t.freight,
        tax: t.tax,
        total: t.total,
        status: t.status,
        trip_date: t.trip_date,
      })
      .select()
      .single();
    if (error) {
      setBannerErr(error.message);
      return;
    }
    const newTrip = data as Trip;
    setTrips((prev) => [newTrip, ...prev]);

    // Instantly append to auto-suggest lists
    if (newTrip.client) setKnownClients((prev) => Array.from(new Set([newTrip.client, ...prev])));
    if (newTrip.truck && newTrip.truck !== "AUTO-ASSIGN") setKnownVehicles((prev) => Array.from(new Set([newTrip.truck, ...prev])));
    if (newTrip.origin) setKnownOrigins((prev) => Array.from(new Set([newTrip.origin, ...prev])));
    if (newTrip.destination) setKnownDestinations((prev) => Array.from(new Set([newTrip.destination, ...prev])));

    // Proactively synchronize trip, vehicle and customer records into ERP tables
    await syncCockpitToERP(profile.tenant_id, newTrip);
  };

  const handleParse = () => setPreview(parseManifest(manifest));

  const commitManifest = async () => {
    if (!preview) return;
    await insertTrip({
      client: preview.client ?? "Unassigned",
      truck: "AUTO-ASSIGN",
      origin: preview.origin ?? "",
      destination: preview.destination ?? "",
      material: preview.material ?? "General freight",
      tons: preview.tons ?? 0,
      freight: preview.freight ?? 0,
      tax: preview.tax ?? 0,
      total: preview.total ?? 0,
      status: "PENDING",
      trip_date: new Date().toISOString().slice(0, 10),
    });
    setManifest("");
    setPreview(null);
  };

  const submitForm = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.client.trim()) errs.client = "Required";
    if (!form.truck.trim()) errs.truck = "Required";
    if (!form.origin.trim()) errs.origin = "Required";
    if (!form.destination.trim()) errs.destination = "Required";
    if (!form.tons || Number(form.tons) <= 0) errs.tons = "Must be > 0";
    if (!form.freight || Number(form.freight) <= 0) errs.freight = "Must be > 0";
    setFormErr(errs);
    if (Object.keys(errs).length) return;
    const freight = Number(form.freight);
    const tax = Math.round(freight * GST_RATE);
    await insertTrip({
      client: form.client,
      truck: form.truck,
      origin: form.origin,
      destination: form.destination,
      material: form.material || "General freight",
      tons: Number(form.tons),
      freight,
      tax,
      total: freight + tax,
      status: "PENDING",
      trip_date: new Date().toISOString().slice(0, 10),
    });
    setForm({
      client: "",
      truck: "",
      origin: "",
      destination: "",
      material: "",
      tons: "",
      freight: "",
    });
  };

  const createExpenseFromTrip = async (t: Trip) => {
    if (!profile) return;
    try {
      // Find matching vehicle and trip from ERP
      const { data: erpTrips } = await (supabase as any)
        .from("erp_trips")
        .select("id, vehicle_id")
        .eq("tenant_id", profile.tenant_id)
        .eq("billing_trip_id", t.id)
        .limit(1);

      const erpTripId = erpTrips?.[0]?.id || null;
      const vehicleId = erpTrips?.[0]?.vehicle_id || null;

      const { data, error } = await (supabase as any)
        .from("erp_expenses")
        .insert({
          tenant_id: profile.tenant_id,
          erp_trip_id: erpTripId,
          vehicle_id: vehicleId,
          category: "TOLL",
          amount: Math.round(Number(t.freight) * 0.12) || 1000, // 12% as toll/fuel cost estimation
          description: `Standard trip expense for route ${t.origin} → ${t.destination}`,
          expense_date: new Date().toISOString().slice(0, 10),
          approval_status: "PENDING",
          notes: `Auto-generated from Billing Cockpit trip FN-${t.id.slice(0, 6).toUpperCase()}`,
        })
        .select()
        .single();

      if (error) {
        setBannerErr(`Failed to create expense: ${error.message}`);
      } else {
        setBannerErr(null);
        alert(`Successfully logged ₹${(data as any).amount} Expense (Category: TOLL) for this trip in the ERP system!`);
      }
    } catch (err: any) {
      setBannerErr(`Failed to create expense: ${err.message}`);
    }
  };

  const updateStatus = async (id: string, status: InvoiceStatus) => {
    if (!profile) return;
    const prev = trips;
    const updated = trips.map((t) => (t.id === id ? { ...t, status } : t));
    setTrips(updated);
    const { error } = await supabase
      .from("trips")
      .update({ status })
      .eq("id", id)
      .eq("tenant_id", profile.tenant_id);
    if (error) {
      setBannerErr(error.message);
      setTrips(prev);
    } else {
      const match = updated.find((t) => t.id === id);
      if (match) {
        await syncCockpitToERP(profile.tenant_id, match);
      }
    }
  };
  const removeTrip = async (id: string) => {
    if (!profile) return;
    const prev = trips;
    setTrips(trips.filter((t) => t.id !== id));
    const { error } = await supabase
      .from("trips")
      .delete()
      .eq("id", id)
      .eq("tenant_id", profile.tenant_id);
    if (error) {
      setBannerErr(error.message);
      setTrips(prev);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  };

  const visibleTrips = useMemo(() => {
    if (role !== "CLIENT") return trips;
    return trips.filter(
      (t) => t.client.toLowerCase() === (profile?.tenant_name || "").toLowerCase()
    );
  }, [trips, role, profile]);

  const filtered = useMemo(
    () => (filter === "ALL" ? visibleTrips : visibleTrips.filter((t) => t.status === filter)),
    [visibleTrips, filter],
  );

  const totals = useMemo(() => {
    const paid = visibleTrips.filter((t) => t.status === "PAID").reduce((s, t) => s + Number(t.total), 0);
    const pending = visibleTrips
      .filter((t) => t.status === "PENDING")
      .reduce((s, t) => s + Number(t.total), 0);
    const overdue = visibleTrips
      .filter((t) => t.status === "OVERDUE")
      .reduce((s, t) => s + Number(t.total), 0);
    const gross = visibleTrips.reduce((s, t) => s + Number(t.total), 0);
    return { paid, pending, overdue, gross };
  }, [visibleTrips]);

  if (role === "CLIENT") {
    return (
      <main className="min-h-screen bg-black text-white">
        <header className="no-print sticky top-0 z-40 px-4 pt-4">
          <div className="liquid-glass mx-auto flex max-w-7xl items-center justify-between px-5 py-3">
            <Link to="/" className="flex items-center gap-2">
              <div className="h-6 w-6 rounded-md bg-white/90" />
              <span className="font-serif-i text-xl">FleetNova Client Portal</span>
            </Link>
            <div className="hidden gap-6 text-xs text-white/60 md:flex">
              <span>Company · {profile?.tenant_name ?? "—"}</span>
              <span>Operator · {profile?.operator_name ?? "—"}</span>
              <span className="font-mono text-[10px] text-white/40">
                {profile ? `client_id:${profile.tenant_id.slice(0, 8)}` : ""}
              </span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={signOut}
                className="liquid-glass-strong rounded-md px-4 py-2 text-xs tracking-wide"
              >
                Sign out
              </button>
            </div>
          </div>
        </header>

        <section className="mx-auto max-w-7xl px-4 pt-8 space-y-8">
          <div>
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="text-[clamp(40px,5vw,72px)]"
            >
              Welcome, {profile?.operator_name || "Client"}.
            </motion.h1>
            <p className="mt-4 max-w-xl text-sm text-white/60">
              Submit new shipping requests, view invoices, and track your active transport assignments.
            </p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="liquid-glass p-5">
              <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">Total Requests</div>
              <div className="font-serif-i mt-3 text-4xl">{clientRequests.length}</div>
            </div>
            <div className="liquid-glass p-5">
              <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">Pending Review</div>
              <div className="font-serif-i mt-3 text-4xl">
                {clientRequests.filter((r) => r.status === "Pending").length}
              </div>
            </div>
            <div className="liquid-glass p-5">
              <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">Approved / Dispatched</div>
              <div className="font-serif-i mt-3 text-4xl">
                {clientRequests.filter((r) => r.status === "Approved").length}
              </div>
            </div>
            <div className="liquid-glass p-5">
              <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">Total Outstanding</div>
              <div className="font-serif-i mt-3 text-4xl">
                ₹{totals.pending.toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Booking Form */}
            <div className="lg:col-span-1">
              <ClientBookingForm profile={profile} onSubmitted={async () => {
                const reqResult = await fetchClientRequests();
                if (!reqResult.error && profile) {
                  const email = profile.work_email || "";
                  setClientRequests(reqResult.data.filter((req: ClientRequest) => req.email.toLowerCase() === email.toLowerCase()));
                }
              }} />
            </div>

            {/* Request List */}
            <div className="lg:col-span-2 space-y-6">
              {/* Requests List */}
              <div className="liquid-glass-strong p-6 rounded-xl space-y-4">
                <div className="text-xs uppercase tracking-wider text-white/40 font-semibold">
                  Your Booking Requests
                </div>
                {loadingClientRequests ? (
                  <div className="text-sm text-white/40 py-8 text-center">Loading your requests...</div>
                ) : clientRequests.length === 0 ? (
                  <div className="text-sm text-white/40 py-8 text-center">No requests submitted yet. Use the form to submit.</div>
                ) : (
                  <div className="space-y-3">
                    {clientRequests.map((req) => (
                      <div key={req.id} className="liquid-glass p-4 rounded-lg border border-white/5 space-y-2">
                        <div className="flex justify-between items-start">
                          <div>
                            <span className="font-mono text-[9px] text-white/30 mr-2">
                              REQ-{req.id.slice(0, 6).toUpperCase()}
                            </span>
                            <span className="font-semibold text-white">{req.pickup_location} → {req.drop_location}</span>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[9px] font-extrabold tracking-wider ${
                            req.status === "Pending" ? "bg-amber-500/20 text-amber-400" :
                            req.status === "Approved" ? "bg-emerald-500/20 text-emerald-400" :
                            req.status === "Rejected" ? "bg-red-500/20 text-red-400" :
                            "bg-neutral-800 text-white/60"
                          }`}>
                            {req.status}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-white/60">
                          <div>Vehicle: {req.vehicle_type}</div>
                          <div>Goods: {req.goods_type || "General"}</div>
                          <div>Weight: {req.weight_estimate || "—"}</div>
                          <div>Date: {req.required_date ? new Date(req.required_date).toLocaleDateString("en-IN") : "Flexible"}</div>
                        </div>
                        {req.owner_notes && (
                          <div className="mt-2 bg-white/5 rounded p-2 text-xs text-amber-300 border-l border-amber-500/50">
                            <strong>Note from FleetNova:</strong> {req.owner_notes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Invoices List */}
              <div className="liquid-glass-strong p-6 rounded-xl space-y-4">
                <div className="text-xs uppercase tracking-wider text-white/40 font-semibold">
                  Trips & Invoices
                </div>
                {loadingTrips ? (
                  <div className="text-sm text-white/40 py-8 text-center">Loading invoices...</div>
                ) : filtered.length === 0 ? (
                  <div className="text-sm text-white/40 py-8 text-center">No invoices yet. Once a booking is approved and completed, invoices will appear here.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[500px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-white/40">
                          <th className="py-2.5">Invoice</th>
                          <th className="py-2.5">Route</th>
                          <th className="py-2.5">Truck</th>
                          <th className="py-2.5">Total</th>
                          <th className="py-2.5">Status</th>
                          <th className="py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((t) => (
                          <tr key={t.id} className="border-b border-white/5 hover:bg-white/[0.01]">
                            <td className="py-3 font-mono text-[10px]">FN-{t.id.slice(0, 6).toUpperCase()}</td>
                            <td className="py-3">{t.origin} → {t.destination}</td>
                            <td className="py-3 font-mono text-[10px] text-white/60">{t.truck}</td>
                            <td className="py-3 font-semibold">₹{Number(t.total).toLocaleString("en-IN")}</td>
                            <td className="py-3">
                              <StatusPill status={t.status} />
                            </td>
                            <td className="py-3 text-right">
                              <button
                                onClick={() => setInvoiceEditorTrip(t)}
                                className="liquid-glass rounded px-2.5 py-1 text-[11px] text-white/80 hover:text-white hover:bg-white/5"
                              >
                                View / PDF
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {invoiceEditorTrip && (
          <InvoiceEditorModal
            trip={invoiceEditorTrip}
            onClose={() => setInvoiceEditorTrip(null)}
            onSaved={() => setArchiveKey((k) => k + 1)}
          />
        )}
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-black text-white">
      <header className="no-print sticky top-0 z-40 px-4 pt-4">
        <div className="liquid-glass mx-auto flex max-w-7xl items-center justify-between px-5 py-3">
          <Link to="/" className="flex items-center gap-2">
            <div className="h-6 w-6 rounded-md bg-white/90" />
            <span className="font-serif-i text-xl">FleetNova Cockpit</span>
          </Link>
          <div className="hidden gap-6 text-xs text-white/60 md:flex">
            <span>Tenant · {profile?.tenant_name ?? "—"}</span>
            <span>Operator · {profile?.operator_name ?? "—"}</span>
            <span className="font-mono text-[10px] text-white/40">
              {profile ? `tid:${profile.tenant_id.slice(0, 8)}` : ""}
            </span>
          </div>
          <div className="flex gap-2">
            <Link
              to="/erp"
              className="liquid-glass rounded-md px-4 py-2 text-xs tracking-wide flex items-center gap-1.5 text-white/70 hover:text-white transition"
            >
              🏭 ERP Center
            </Link>
            <button
              onClick={() => window.print()}
              className="liquid-glass rounded-md px-4 py-2 text-xs tracking-wide"
            >
              Export PDF
            </button>
            <button
              onClick={signOut}
              className="liquid-glass-strong rounded-md px-4 py-2 text-xs tracking-wide"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-4 pt-8">
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-[clamp(40px,6vw,84px)]"
        >
          {activeTab === "COCKPIT" ? "Operational cockpit." : activeTab === "REQUESTS" ? "Booking requests." : "Security & RBAC."}
        </motion.h1>
        <p className="mt-4 max-w-xl text-sm text-white/60 mb-6">
          {activeTab === "COCKPIT" && "Multi-tenant freight ingestion, AI manifest parsing and live billing audit."}
          {activeTab === "REQUESTS" && "Review, approve, reject and dispatch client booking requests."}
          {activeTab === "RBAC" && "Manage administrator provisioning, toggle security roles and view event audits."}
        </p>

        {bannerErr && (
          <div className="mb-6 rounded-md border border-[oklch(0.5_0.2_25)]/40 bg-[oklch(0.3_0.2_25)]/20 px-4 py-3 text-xs text-[oklch(0.85_0.18_25)]">
            {bannerErr}
          </div>
        )}

        {/* Tabs Bar */}
        <div className="flex gap-2 border-b border-white/10 pb-4 mb-6">
          <button
            onClick={() => setActiveTab("COCKPIT")}
            className={`px-4 py-2 text-xs tracking-wider rounded-md transition ${
              activeTab === "COCKPIT" ? "bg-white text-black font-semibold" : "text-white/60 hover:text-white"
            }`}
          >
            💼 Cockpit Ledger
          </button>
          <button
            onClick={() => setActiveTab("REQUESTS")}
            className={`px-4 py-2 text-xs tracking-wider rounded-md transition flex items-center gap-1.5 ${
              activeTab === "REQUESTS" ? "bg-white text-black font-semibold" : "text-white/60 hover:text-white"
            }`}
          >
            📥 Client Requests
            <span className="bg-white/10 text-white/80 px-1.5 py-0.5 rounded text-[10px]">
              {clientRequests.length}
            </span>
          </button>
          {role === "OWNER" && (
            <button
              onClick={() => setActiveTab("RBAC")}
              className={`px-4 py-2 text-xs tracking-wider rounded-md transition ${
                activeTab === "RBAC" ? "bg-white text-black font-semibold" : "text-white/60 hover:text-white"
              }`}
            >
              🛡️ User Management
            </button>
          )}
        </div>

        {/* Tab Contents */}
        {activeTab === "COCKPIT" && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                { k: "Gross billed", v: `₹${totals.gross.toLocaleString("en-IN")}` },
                { k: "Paid", v: `₹${totals.paid.toLocaleString("en-IN")}` },
                { k: "Pending", v: `₹${totals.pending.toLocaleString("en-IN")}` },
                { k: "Overdue", v: `₹${totals.overdue.toLocaleString("en-IN")}` },
              ].map((m) => (
                <div key={m.k} className="liquid-glass p-5">
                  <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">{m.k}</div>
                  <div className="font-serif-i mt-3 text-4xl">{m.v}</div>
                </div>
              ))}
            </div>

            {/* AI Manifest */}
            <div className="liquid-glass-strong p-6 md:p-8">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">
                    AI Manifest Parser
                  </div>
                  <div className="font-serif-i mt-2 text-4xl">Type a trip the way you'd say it.</div>
                </div>
              </div>
              <div className="mt-6 grid gap-4 md:grid-cols-[1fr_auto]">
                <input
                  value={manifest}
                  onChange={(e) => setManifest(e.target.value)}
                  placeholder='e.g. "Trip Pune to Mumbai Tata Steel 12 tons ₹25000"'
                  className="liquid-glass rounded-md px-4 py-4 text-sm placeholder:text-white/30 focus:outline-none"
                />
                <div className="flex gap-2">
                  <button onClick={handleParse} className="liquid-glass rounded-md px-5 text-sm">
                    Parse
                  </button>
                  <button
                    onClick={commitManifest}
                    disabled={!preview}
                    className="liquid-glass-strong rounded-md px-5 text-sm disabled:opacity-40"
                  >
                    Commit to ledger
                  </button>
                </div>
              </div>
              {preview && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-5 grid grid-cols-2 gap-3 text-sm md:grid-cols-4"
                >
                  <Cell k="Origin" v={preview.origin || "—"} />
                  <Cell k="Destination" v={preview.destination || "—"} />
                  <Cell k="Client" v={preview.client || "—"} />
                  <Cell k="Material" v={preview.material || "—"} />
                  <Cell k="Tonnage" v={`${preview.tons ?? 0} t`} />
                  <Cell k="Freight" v={`₹${(preview.freight ?? 0).toLocaleString("en-IN")}`} />
                  <Cell k="GST 18%" v={`₹${(preview.tax ?? 0).toLocaleString("en-IN")}`} />
                  <Cell k="Invoice total" v={`₹${(preview.total ?? 0).toLocaleString("en-IN")}`} />
                </motion.div>
              )}
            </div>

            {/* Manual Ingestion Form */}
            <form onSubmit={submitForm} className="liquid-glass-strong p-6 md:p-8">
              <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">
                Manual transport document
              </div>
              <div className="font-serif-i mt-2 text-3xl">Structured ingestion form.</div>

              {/* Quick Templates */}
              {trips.length > 0 && (
                <div className="mt-5 mb-2">
                  <div className="text-[10px] uppercase tracking-[0.2em] text-white/40 mb-2">
                    ⚡ One-Click Reuse / Repeat Trip Templates
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {trips.slice(0, 4).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setForm({
                            client: t.client,
                            truck: t.truck,
                            origin: t.origin,
                            destination: t.destination,
                            material: t.material || "General freight",
                            tons: String(t.tons),
                            freight: String(t.freight),
                          });
                        }}
                        className="liquid-glass text-xs px-3 py-2 rounded-md hover:bg-white/5 transition flex items-center gap-1.5 border border-white/5"
                      >
                        <span>🔄</span>
                        <span className="font-semibold text-white/90">{t.client}</span>
                        <span className="text-white/40">({t.origin} → {t.destination})</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-6 grid gap-4 md:grid-cols-3">
                <DField
                  label="Client"
                  v={form.client}
                  on={(v) => setForm({ ...form, client: v })}
                  err={formErr.client}
                  suggestions={knownClients}
                />
                <DField
                  label="Truck reg."
                  v={form.truck}
                  on={(v) => setForm({ ...form, truck: v })}
                  err={formErr.truck}
                  placeholder="MH12-XX-0000"
                  suggestions={knownVehicles}
                />
                <DField
                  label="Material"
                  v={form.material}
                  on={(v) => setForm({ ...form, material: v })}
                  placeholder="Optional"
                />
                <DField
                  label="Origin"
                  v={form.origin}
                  on={(v) => setForm({ ...form, origin: v })}
                  err={formErr.origin}
                  suggestions={knownOrigins}
                />
                <DField
                  label="Destination"
                  v={form.destination}
                  on={(v) => setForm({ ...form, destination: v })}
                  err={formErr.destination}
                  suggestions={knownDestinations}
                />
                <DField
                  label="Tonnage"
                  type="number"
                  v={form.tons}
                  on={(v) => setForm({ ...form, tons: v })}
                  err={formErr.tons}
                />
                <DField
                  label="Gross freight ₹"
                  type="number"
                  v={form.freight}
                  on={(v) => setForm({ ...form, freight: v })}
                  err={formErr.freight}
                />
              </div>
              <div className="mt-6 flex justify-end">
                <button className="liquid-glass-strong rounded-md px-6 py-3 text-sm">
                  Add to ledger
                </button>
              </div>
            </form>

            {/* Ledger */}
            <div className="liquid-glass-strong p-6 md:p-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">
                    Real-time freight auditing ledger
                  </div>
                  <div className="font-serif-i mt-2 text-4xl">Active invoices.</div>
                </div>
                <div className="liquid-glass flex rounded-full p-1 text-xs">
                  {(["ALL", "PAID", "PENDING", "OVERDUE"] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setFilter(s)}
                      className={`rounded-full px-4 py-1.5 transition ${filter === s ? "bg-white text-black" : "text-white/70"}`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="text-[10px] uppercase tracking-[0.18em] text-white/40">
                    <tr className="border-b border-white/10">
                      <th className="py-3 pr-4">Invoice</th>
                      <th className="py-3 pr-4">Client</th>
                      <th className="py-3 pr-4">Route</th>
                      <th className="py-3 pr-4">Truck</th>
                      <th className="py-3 pr-4">Tons</th>
                      <th className="py-3 pr-4">Freight</th>
                      <th className="py-3 pr-4">GST</th>
                      <th className="py-3 pr-4">Total</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 pr-4 no-print">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((t) => (
                      <tr key={t.id} className="border-b border-white/5 align-middle">
                        <td className="py-4 pr-4 font-mono text-xs">
                          FN-{t.id.slice(0, 6).toUpperCase()}
                        </td>
                        <td className="py-4 pr-4">{t.client}</td>
                        <td className="py-4 pr-4 text-white/70">
                          {t.origin} → {t.destination}
                        </td>
                        <td className="py-4 pr-4 font-mono text-xs text-white/70">{t.truck}</td>
                        <td className="py-4 pr-4">{t.tons}</td>
                        <td className="py-4 pr-4">₹{Number(t.freight).toLocaleString("en-IN")}</td>
                        <td className="py-4 pr-4 text-white/70">
                          ₹{Number(t.tax).toLocaleString("en-IN")}
                        </td>
                        <td className="py-4 pr-4 font-medium">
                          ₹{Number(t.total).toLocaleString("en-IN")}
                        </td>
                        <td className="py-4 pr-4">
                          <StatusPill status={t.status} />
                        </td>
                        <td className="py-4 pr-4 no-print">
                          <div className="flex gap-1.5 items-center">
                            <select
                              value={t.status}
                              onChange={(e) => updateStatus(t.id, e.target.value as InvoiceStatus)}
                              className="liquid-glass rounded px-2 py-1 text-xs"
                            >
                              <option value="PAID">PAID</option>
                              <option value="PENDING">PENDING</option>
                              <option value="OVERDUE">OVERDUE</option>
                            </select>
                            <button
                              onClick={() => {
                                setForm({
                                  client: t.client,
                                  truck: t.truck,
                                  origin: t.origin,
                                  destination: t.destination,
                                  material: t.material || "General freight",
                                  tons: String(t.tons),
                                  freight: String(t.freight),
                                });
                                document.querySelector("form")?.scrollIntoView({ behavior: "smooth" });
                              }}
                              className="liquid-glass rounded px-2.5 py-1.5 text-xs text-white/70 hover:text-white transition flex items-center gap-1"
                              title="Repeat/Clone Trip details"
                            >
                              🔄 <span className="hidden xl:inline">Clone</span>
                            </button>
                            <button
                              onClick={() => createExpenseFromTrip(t)}
                              className="liquid-glass rounded px-2.5 py-1.5 text-xs text-white/70 hover:text-white transition flex items-center gap-1"
                              title="Log standard 12% Expense to ERP"
                            >
                              💸 <span className="hidden xl:inline">Expense</span>
                            </button>
                            <button
                              onClick={() => setInvoiceEditorTrip(t)}
                              className="liquid-glass rounded px-2.5 py-1.5 text-xs text-white/70 hover:text-white transition flex items-center gap-1"
                              title="Generate PDF Invoice"
                            >
                              ⬇ <span className="hidden xl:inline">PDF</span>
                            </button>
                            <button
                              onClick={() => removeTrip(t.id)}
                              className="liquid-glass rounded px-2 py-1 text-xs text-white/50 hover:text-red-400 transition"
                              title="Delete trip entry"
                            >
                              ✕
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!loadingTrips && filtered.length === 0 && (
                      <tr>
                        <td colSpan={10} className="py-12 text-center text-sm text-white/40">
                          {trips.length === 0
                            ? "No trips yet for your tenant. Ingest one above to begin."
                            : "No invoices for this filter."}
                        </td>
                      </tr>
                    )}
                    {loadingTrips && (
                      <tr>
                        <td colSpan={10} className="py-12 text-center text-sm text-white/40">
                          Loading tenant ledger…
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <InvoiceArchive key={archiveKey} />
          </div>
        )}

        {activeTab === "REQUESTS" && (
          <ClientRequestsPanel />
        )}

        {activeTab === "RBAC" && role === "OWNER" && (
          <UserManagement />
        )}

        <div className="h-20" />
      </section>

      {invoiceEditorTrip && (
        <InvoiceEditorModal
          trip={invoiceEditorTrip}
          onClose={() => setInvoiceEditorTrip(null)}
          onSaved={() => setArchiveKey((k) => k + 1)}
        />
      )}
    </main>
  );
}

function Cell({ k, v }: { k: string; v: string }) {
  return (
    <div className="liquid-glass p-4">
      <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">{k}</div>
      <div className="mt-2 text-base">{v}</div>
    </div>
  );
}

function StatusPill({ status }: { status: InvoiceStatus }) {
  const map: Record<InvoiceStatus, string> = {
    PAID: "bg-[oklch(0.72_0.17_150)]/20 text-[oklch(0.85_0.17_150)]",
    PENDING: "bg-[oklch(0.82_0.17_85)]/20 text-[oklch(0.9_0.17_85)]",
    OVERDUE: "bg-[oklch(0.65_0.23_25)]/25 text-[oklch(0.82_0.2_25)]",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[10px] tracking-[0.15em] ${map[status]}`}
    >
      {status}
    </span>
  );
}

interface DFieldProps {
  label: string;
  v: string;
  on: (v: string) => void;
  type?: string;
  err?: string;
  placeholder?: string;
  suggestions?: string[];
}
function DField({ label, v, on, type = "text", err, placeholder, suggestions }: DFieldProps) {
  const [focused, setFocused] = useState(false);

  const filtered = useMemo(() => {
    if (!suggestions || !focused) return [];
    const query = v.toLowerCase().trim();
    // Return matching suggestions that aren't identical to the current value
    return suggestions
      .filter((s) => s && s.toLowerCase().includes(query) && s.toLowerCase() !== query)
      .slice(0, 5);
  }, [suggestions, v, focused]);

  return (
    <div className="flex flex-col gap-1.5 relative w-full">
      <span className="text-[10px] uppercase tracking-[0.2em] text-white/50">{label}</span>
      <input
        type={type}
        value={v}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 200)}
        onChange={(e) => on(e.target.value)}
        placeholder={placeholder}
        className="liquid-glass rounded-md px-4 py-3 text-sm placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-white/20 w-full"
      />
      {filtered.length > 0 && (
        <div className="absolute top-[calc(100%+4px)] left-0 right-0 z-50 liquid-glass-strong rounded-md overflow-hidden shadow-2xl border border-white/10 max-h-48 overflow-y-auto">
          {filtered.map((s) => (
            <button
              key={s}
              type="button"
              onMouseDown={() => on(s)}
              className="w-full text-left px-4 py-2 text-xs text-white/80 hover:text-white hover:bg-white/10 transition cursor-pointer font-medium"
            >
              ✨ {s}
            </button>
          ))}
        </div>
      )}
      {err && <span className="text-[11px] text-[oklch(0.7_0.2_25)]">{err}</span>}
    </div>
  );
}

function ClientBookingForm({ profile, onSubmitted }: { profile: Profile | null; onSubmitted: () => void }) {
  const VEHICLE_TYPES = [
    "Tata Ace Gold", "Tata Intra", "Tata Yodha", "Ashok Leyland Dost",
    "Mahindra Jeeto", "Mahindra Supro", "Mahindra Bolero Pickup", "Other LCV"
  ];
  const URGENCY_LEVELS = ["Normal", "High", "Urgent"];

  const [form, setForm] = useState({
    pickup_location: "",
    drop_location: "",
    vehicle_type: VEHICLE_TYPES[0],
    goods_type: "",
    weight_estimate: "",
    required_date: "",
    urgency: "Normal",
    special_requirements: "",
    notes: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    
    // validate
    const errs: Record<string, string> = {};
    if (!form.pickup_location.trim()) errs.pickup_location = "Required";
    if (!form.drop_location.trim()) errs.drop_location = "Required";
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    const result = await submitClientRequest({
      company_name: profile.tenant_name,
      contact_person: profile.operator_name,
      email: profile.work_email || "",
      phone: "", // prefill or blank
      alternate_phone: "",
      business_type: "",
      gst_number: "",
      pan_number: "",
      pickup_location: form.pickup_location,
      drop_location: form.drop_location,
      vehicle_type: form.vehicle_type,
      goods_type: form.goods_type,
      weight_estimate: form.weight_estimate,
      required_date: form.required_date || null,
      urgency: form.urgency,
      special_requirements: form.special_requirements,
      notes: form.notes,
    });
    setSubmitting(false);

    if (result.success) {
      setSuccess(true);
      setForm({
        pickup_location: "",
        drop_location: "",
        vehicle_type: VEHICLE_TYPES[0],
        goods_type: "",
        weight_estimate: "",
        required_date: "",
        urgency: "Normal",
        special_requirements: "",
        notes: "",
      });
      onSubmitted();
      setTimeout(() => setSuccess(false), 5000);
    } else {
      alert("Submission failed. Please try again.");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="liquid-glass-strong p-6 rounded-xl space-y-4 text-xs">
      <div className="text-xs uppercase tracking-wider text-white/40 font-semibold">
        Request New Vehicle Dispatch
      </div>
      
      {success && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-3 rounded text-[11px]">
          Request submitted successfully!
        </div>
      )}

      <div>
        <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
          Pickup Location *
        </label>
        <input
          type="text"
          value={form.pickup_location}
          onChange={(e) => setForm({ ...form, pickup_location: e.target.value })}
          placeholder="e.g. Pune Factory Yard"
          className="w-full liquid-glass rounded px-3 py-2 placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-amber-500/30 border border-white/5 text-white bg-black/40"
        />
        {errors.pickup_location && <div className="text-red-400 mt-1">{errors.pickup_location}</div>}
      </div>

      <div>
        <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
          Drop Location *
        </label>
        <input
          type="text"
          value={form.drop_location}
          onChange={(e) => setForm({ ...form, drop_location: e.target.value })}
          placeholder="e.g. Mumbai Port Warehouse"
          className="w-full liquid-glass rounded px-3 py-2 placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-amber-500/30 border border-white/5 text-white bg-black/40"
        />
        {errors.drop_location && <div className="text-red-400 mt-1">{errors.drop_location}</div>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
            Vehicle Type
          </label>
          <select
            value={form.vehicle_type}
            onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })}
            className="w-full liquid-glass rounded px-3 py-2 focus:outline-none border border-white/5 text-white bg-neutral-900"
          >
            {VEHICLE_TYPES.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
            Urgency
          </label>
          <select
            value={form.urgency}
            onChange={(e) => setForm({ ...form, urgency: e.target.value })}
            className="w-full liquid-glass rounded px-3 py-2 focus:outline-none border border-white/5 text-white bg-neutral-900"
          >
            {URGENCY_LEVELS.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
            Goods Type
          </label>
          <input
            type="text"
            value={form.goods_type}
            onChange={(e) => setForm({ ...form, goods_type: e.target.value })}
            placeholder="e.g. Steel Coils"
            className="w-full liquid-glass rounded px-3 py-2 placeholder:text-white/20 focus:outline-none border border-white/5 text-white bg-black/40"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
            Est. Weight
          </label>
          <input
            type="text"
            value={form.weight_estimate}
            onChange={(e) => setForm({ ...form, weight_estimate: e.target.value })}
            placeholder="e.g. 10 tons"
            className="w-full liquid-glass rounded px-3 py-2 placeholder:text-white/20 focus:outline-none border border-white/5 text-white bg-black/40"
          />
        </div>
      </div>

      <div>
        <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
          Required Date
        </label>
        <input
          type="date"
          value={form.required_date}
          onChange={(e) => setForm({ ...form, required_date: e.target.value })}
          className="w-full liquid-glass rounded px-3 py-2 focus:outline-none border border-white/5 text-white bg-neutral-900"
        />
      </div>

      <div>
        <label className="block text-[10px] uppercase tracking-widest text-neutral-400 font-semibold mb-1">
          Special Instructions
        </label>
        <textarea
          value={form.special_requirements}
          onChange={(e) => setForm({ ...form, special_requirements: e.target.value })}
          placeholder="Any special instructions or handling notes..."
          rows={2}
          className="w-full liquid-glass rounded px-3 py-2 placeholder:text-white/20 focus:outline-none border border-white/5 text-white resize-none bg-black/40"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full bg-[#D2F53E] hover:bg-[#c0e035] text-black font-semibold text-xs uppercase tracking-wider py-2.5 rounded-lg transition disabled:opacity-40"
      >
        {submitting ? "Submitting..." : "Submit Dispatch Request"}
      </button>
    </form>
  );
}
