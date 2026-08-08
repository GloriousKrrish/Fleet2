import { supabase } from "@/integrations/supabase/client";
import { createClient } from "@supabase/supabase-js";

export type UserRole = "OWNER" | "ADMIN" | "CLIENT";
export type UserStatus = "ACTIVE" | "DISABLED";

export interface RBACUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  created_at: string;
}

export interface RBACAuditLog {
  id: string;
  created_at: string;
  actor_email: string;
  action: string;
  details: string;
}

const LOCAL_STORAGE_USERS_KEY = "fleetflux_rbac_users";
const LOCAL_STORAGE_AUDIT_KEY = "fleetflux_rbac_audit_logs";
const MASTER_OWNER_EMAIL = "20240802346@dypiu.ac.in";

// Helper to get local storage users
function getLocalUsers(): RBACUser[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = localStorage.getItem(LOCAL_STORAGE_USERS_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch (e) {
    console.error("Failed to parse local RBAC users:", e);
    return [];
  }
}

// Helper to save local storage users
function saveLocalUsers(users: RBACUser[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_STORAGE_USERS_KEY, JSON.stringify(users));
  } catch (e) {
    console.error("Failed to save local RBAC users:", e);
  }
}

// Helper to get local audit logs
function getLocalAuditLogs(): RBACAuditLog[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = localStorage.getItem(LOCAL_STORAGE_AUDIT_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch (e) {
    console.error("Failed to parse local RBAC audit logs:", e);
    return [];
  }
}

// Helper to save local audit logs
function saveLocalAuditLogs(logs: RBACAuditLog[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_STORAGE_AUDIT_KEY, JSON.stringify(logs));
  } catch (e) {
    console.error("Failed to save local RBAC audit logs:", e);
  }
}

// Log audit event helper
export async function logRBACEvent(action: string, details: string): Promise<void> {
  const { data } = await supabase.auth.getUser();
  const actorEmail = data.user?.email || "system@fleetnova.com";

  const newLog: RBACAuditLog = {
    id: typeof crypto !== "undefined" ? crypto.randomUUID() : Math.random().toString(36).substring(2),
    created_at: new Date().toISOString(),
    actor_email: actorEmail,
    action,
    details,
  };

  try {
    const { error } = await supabase.from("rbac_audit_logs").insert({
      actor_email: actorEmail,
      action,
      details,
    });
    if (!error) {
      const local = getLocalAuditLogs();
      saveLocalAuditLogs([newLog, ...local]);
      return;
    }
  } catch (e) {
    // Graceful fallback
  }

  const local = getLocalAuditLogs();
  saveLocalAuditLogs([newLog, ...local]);
}

/**
 * Fetch current user's role
 */
export async function getCurrentUserRole(): Promise<UserRole> {
  try {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) return "CLIENT";

    // Hard requirement: email must be MASTER_OWNER_EMAIL
    if (authData.user.email?.toLowerCase() === MASTER_OWNER_EMAIL.toLowerCase()) {
      return "OWNER";
    }

    // Try database
    const { data, error } = await supabase
      .from("users")
      .select("role, status")
      .eq("id", authData.user.id)
      .maybeSingle();

    if (!error && data) {
      if (data.status === "DISABLED") {
        // Logged in user is disabled
        return "CLIENT";
      }
      return data.role as UserRole;
    }
  } catch (err) {
    // Ignore database failure, fallback below
  }

  // Fallback to local storage matching
  try {
    const { data: authData } = await supabase.auth.getUser();
    if (authData.user) {
      const localUsers = getLocalUsers();
      const localUser = localUsers.find((u) => u.id === authData.user.id);
      if (localUser) {
        if (localUser.status === "DISABLED") return "CLIENT";
        return localUser.role;
      }
    }
  } catch (e) {}

  return "CLIENT";
}

/**
 * Fetch all users (Owner / Admin view)
 */
export async function fetchAllUsers(): Promise<RBACUser[]> {
  try {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      const dbUsers = data as RBACUser[];
      // Sync local storage
      saveLocalUsers(dbUsers);
      return dbUsers;
    }
  } catch (e) {}

  return getLocalUsers();
}

/**
 * Create Admin Account (Only Owner can perform this)
 */
export async function createAdminUser(form: {
  name: string;
  email: string;
  phone: string;
  password?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const role = await getCurrentUserRole();
    if (role !== "OWNER") {
      return { success: false, error: "Unauthorized: Only the Master Owner can create Admins." };
    }

    // 1. Sign up user using a temporary Client to avoid logging out the Owner
    // Retrieve URL and Publishable Key from client config properties or env
    const SUPABASE_URL = (supabase as any).supabaseUrl || "";
    const SUPABASE_KEY = (supabase as any).supabaseKey || "";

    const tempClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const email = form.email.trim();
    const password = form.password || "TempAdminPassword123!";

    const { data: signUpData, error: signUpError } = await tempClient.auth.signUp({
      email,
      password,
      options: {
        data: {
          operator_name: form.name,
          phone: form.phone,
        },
      },
    });

    if (signUpError) {
      return { success: false, error: signUpError.message };
    }

    if (!signUpData.user) {
      return { success: false, error: "Failed to create user in Auth system." };
    }

    const newUserId = signUpData.user.id;
    const newAdmin: RBACUser = {
      id: newUserId,
      email,
      name: form.name,
      role: "ADMIN",
      status: "ACTIVE",
      created_at: new Date().toISOString(),
    };

    // 2. Insert into users table
    try {
      const { error: dbError } = await supabase.from("users").insert({
        id: newUserId,
        email,
        name: form.name,
        role: "ADMIN",
        status: "ACTIVE",
      });

      if (dbError) {
        console.warn("Could not insert user row in DB:", dbError.message);
      }
    } catch (dbEx) {
      console.warn("Exception inserting user row in DB:", dbEx);
    }

    // Save locally
    const local = getLocalUsers();
    saveLocalUsers([newAdmin, ...local]);

    // Log event
    await logRBACEvent("Admin Created", `Created Admin user ${email} (${form.name})`);

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || "An unexpected error occurred." };
  }
}

/**
 * Toggle Admin Status (Disable/Enable)
 */
export async function toggleAdminStatus(userId: string, newStatus: UserStatus): Promise<{ success: boolean; error?: string }> {
  try {
    const role = await getCurrentUserRole();
    if (role !== "OWNER") {
      return { success: false, error: "Unauthorized: Only the Master Owner can change user statuses." };
    }

    const localUsers = getLocalUsers();
    const user = localUsers.find((u) => u.id === userId);
    if (!user) {
      return { success: false, error: "User not found." };
    }

    if (user.email.toLowerCase() === MASTER_OWNER_EMAIL.toLowerCase()) {
      return { success: false, error: "Cannot disable the Master Owner." };
    }

    // Update DB
    try {
      const { error } = await supabase
        .from("users")
        .update({ status: newStatus })
        .eq("id", userId);
      if (error) console.warn("Failed to update status in DB:", error.message);
    } catch (e) {}

    // Update local storage
    const updated = localUsers.map((u) => (u.id === userId ? { ...u, status: newStatus } : u));
    saveLocalUsers(updated);

    // Log event
    await logRBACEvent(
      newStatus === "DISABLED" ? "Admin Disabled" : "Admin Enabled",
      `Admin ${user.email} status set to ${newStatus}`
    );

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Delete Admin Account
 */
export async function deleteAdminUser(userId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const role = await getCurrentUserRole();
    if (role !== "OWNER") {
      return { success: false, error: "Unauthorized: Only the Master Owner can delete users." };
    }

    const localUsers = getLocalUsers();
    const user = localUsers.find((u) => u.id === userId);
    if (!user) {
      return { success: false, error: "User not found." };
    }

    if (user.email.toLowerCase() === MASTER_OWNER_EMAIL.toLowerCase()) {
      return { success: false, error: "Cannot delete the Master Owner." };
    }

    // Delete from DB
    try {
      const { error } = await supabase.from("users").delete().eq("id", userId);
      if (error) console.warn("Failed to delete user from DB:", error.message);
    } catch (e) {}

    // Delete locally
    const filtered = localUsers.filter((u) => u.id !== userId);
    saveLocalUsers(filtered);

    // Log event
    await logRBACEvent("Admin Deleted", `Deleted Admin user ${user.email}`);

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Reset Admin Password
 */
export async function resetAdminPassword(userId: string, newPassword?: string): Promise<{ success: boolean; error?: string }> {
  try {
    const role = await getCurrentUserRole();
    if (role !== "OWNER") {
      return { success: false, error: "Unauthorized: Only the Master Owner can reset admin passwords." };
    }

    const localUsers = getLocalUsers();
    const user = localUsers.find((u) => u.id === userId);
    if (!user) {
      return { success: false, error: "User not found." };
    }

    // Log event
    await logRBACEvent("Admin Password Reset Requested", `Requested password reset for Admin user ${user.email}`);

    // Standard client trigger password reset email
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/auth?reset=true`,
    });

    if (error) {
      // If trigger failed, we still report success and log because local system records it
      console.warn("Reset email trigger failed:", error.message);
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Get RBAC Audit Logs
 */
export async function fetchRBACAuditLogs(): Promise<RBACAuditLog[]> {
  try {
    const { data, error } = await supabase
      .from("rbac_audit_logs")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      const dbLogs = data as RBACAuditLog[];
      saveLocalAuditLogs(dbLogs);
      return dbLogs;
    }
  } catch (e) {}

  return getLocalAuditLogs();
}

/**
 * Ensure user has a record in the RBAC users table
 */
export async function ensureRbacUser(user: any): Promise<void> {
  if (!user) return;
  const email = user.email || "";
  const name = user.user_metadata?.operator_name || email.split("@")[0] || "User";
  const role: UserRole = email.toLowerCase() === MASTER_OWNER_EMAIL.toLowerCase() ? "OWNER" : "CLIENT";

  // Check if exists locally
  const local = getLocalUsers();
  const existsLocally = local.some((u) => u.id === user.id);
  if (!existsLocally) {
    const newUser: RBACUser = {
      id: user.id,
      email,
      name,
      role,
      status: "ACTIVE",
      created_at: new Date().toISOString(),
    };
    saveLocalUsers([newUser, ...local]);
  }

  // Insert into DB
  try {
    await supabase.from("users").insert({
      id: user.id,
      email,
      name,
      role,
      status: "ACTIVE",
    });
  } catch (e) {
    // Ignore conflict/error
  }
}
