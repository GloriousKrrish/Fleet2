import { createFileRoute, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Session } from "@supabase/supabase-js";
import { ensureRbacUser } from "@/services/rbacService";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async () => {
    // Client-side guard: SSR has no localStorage session, so allow render
    // and let the component perform the redirect once hydrated.
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      throw redirect({ to: "/auth" });
    }
  },
  component: AuthenticatedShell,
});

function AuthenticatedShell() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const checkUserStatus = async (userId: string): Promise<boolean> => {
      try {
        const { data, error } = await supabase
          .from("users")
          .select("status")
          .eq("id", userId)
          .maybeSingle();

        if (!error && data && data.status === "DISABLED") {
          await supabase.auth.signOut();
          navigate({ to: "/auth", search: { disabled: "true" } as any });
          return false;
        }
      } catch (e) {
        // Safe check local storage
        try {
          const stored = localStorage.getItem("fleetflux_rbac_users");
          if (stored) {
            const users = JSON.parse(stored);
            const user = users.find((u: any) => u.id === userId);
            if (user && user.status === "DISABLED") {
              await supabase.auth.signOut();
              navigate({ to: "/auth", search: { disabled: "true" } as any });
              return false;
            }
          }
        } catch (localErr) {}
      }
      return true;
    };

    const { data: sub } = supabase.auth.onAuthStateChange(async (_e, s) => {
      setSession(s);
      if (!s) {
        navigate({ to: "/auth" });
      } else {
        const active = await checkUserStatus(s.user.id);
        if (active) {
          await ensureRbacUser(s.user);
        }
      }
    });

    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      if (!data.session) {
        navigate({ to: "/auth" });
      } else {
        const active = await checkUserStatus(data.session.user.id);
        if (active) {
          await ensureRbacUser(data.session.user);
          setReady(true);
        }
      }
    });

    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  if (!ready || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-white/60 text-sm">
        Verifying tenant session…
      </div>
    );
  }

  return <Outlet />;
}
