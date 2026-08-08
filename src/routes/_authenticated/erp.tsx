import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ERPHub } from "@/components/erp/ERPHub";
import { motion } from "framer-motion";

export const Route = createFileRoute("/_authenticated/erp")<{}>({
  component: ERPPage,
  head: () => ({
    meta: [
      { title: "Fleet ERP — FleetNova Command Center" },
      {
        name: "description",
        content:
          "Fleet ERP: Vehicle assets, driver management, trip operations, expense engine, vendor management, audit logs and notifications.",
      },
    ],
  }),
});

interface Profile {
  tenant_id: string;
  tenant_name: string;
  operator_name: string;
}

import { getCurrentUserRole } from "@/services/rbacService";

function ERPPage() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) {
        navigate({ to: "/" });
        return;
      }

      const role = await getCurrentUserRole();
      if (role === "CLIENT") {
        navigate({ to: "/dashboard" });
        return;
      }

      const { data, error: profileError } = await supabase
        .from("profiles")
        .select("tenant_id, tenant_name, operator_name")
        .eq("id", authData.user.id)
        .single();

      if (profileError || !data) {
        setError("Failed to load tenant profile.");
      } else {
        setProfile(data as Profile);
      }
      setLoading(false);
    })();
  }, [navigate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080b10] flex items-center justify-center">
        <div className="text-white/30 text-sm animate-pulse">Loading Fleet ERP…</div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-[#080b10] flex items-center justify-center">
        <div className="text-red-400 text-sm">{error ?? "Unknown error"}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#080b10]">
      {/* Top nav bar */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-white/[0.05] bg-[#0a0e14]">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate({ to: "/dashboard" })}
            className="text-white/40 hover:text-white text-xs transition flex items-center gap-1.5"
          >
            ← Back to Billing Cockpit
          </button>
          <div className="h-4 w-px bg-white/10" />
          <div className="text-sm font-semibold text-white/70">
            Fleet ERP <span className="text-white/30">•</span> {profile.tenant_name}
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs text-white/25">
          <span>👤 {profile.operator_name}</span>
          <span className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded text-[10px] font-medium">
            PHASE 1 — FOUNDATION
          </span>
        </div>
      </header>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
        <ERPHub tenantId={profile.tenant_id} />
      </motion.div>
    </div>
  );
}
