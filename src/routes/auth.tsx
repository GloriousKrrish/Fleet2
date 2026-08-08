import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ensureRbacUser } from "@/services/rbacService";

export const Route = createFileRoute("/auth")({
  component: AuthPage,
  head: () => ({
    meta: [
      { title: "Unified Access Gateway — FleetNova AI" },
      {
        name: "description",
        content: "Sign in or provision a new tenant operator on FleetNova AI.",
      },
    ],
  }),
});

type Mode = "signin" | "signup";

interface SignInForm {
  email: string;
  password: string;
  remember: boolean;
}
interface SignUpForm {
  tenantName: string;
  operatorName: string;
  workEmail: string;
  phone: string;
  fleetSize: string;
  password: string;
  confirmPassword: string;
  agree: boolean;
}

function AuthPage() {
  const [mode, setMode] = useState<Mode>("signin");
  const [signin, setSignin] = useState<SignInForm>({ email: "", password: "", remember: true });
  const [signup, setSignup] = useState<SignUpForm>({
    tenantName: "",
    operatorName: "",
    workEmail: "",
    phone: "",
    fleetSize: "",
    password: "",
    confirmPassword: "",
    agree: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const validateSignin = (v: SignInForm) => {
    const e: Record<string, string> = {};
    if (!v.email || !/^\S+@\S+\.\S+/.test(v.email)) e.email = "Valid email required";
    if (!v.password || v.password.length < 8) e.password = "Password must be 8+ chars";
    return e;
  };
  const validateSignup = (v: SignUpForm) => {
    const e: Record<string, string> = {};
    if (!v.tenantName.trim()) e.tenantName = "Tenant name required";
    if (!v.operatorName.trim()) e.operatorName = "Operator name required";
    if (!v.workEmail || !/^\S+@\S+\.\S+/.test(v.workEmail))
      e.workEmail = "Valid work email required";
    if (!v.phone || v.phone.replace(/\D/g, "").length < 8) e.phone = "Valid phone required";
    if (!v.fleetSize || Number(v.fleetSize) <= 0) e.fleetSize = "Fleet size required";
    if (!v.password || v.password.length < 10) e.password = "Min 10 chars";
    if (v.password && !/[A-Z]/.test(v.password)) e.password = "Must include uppercase letter";
    if (v.password && !/[0-9]/.test(v.password))
      e.password = (e.password ? e.password + ", " : "") + "Must include a number";
    if (v.password !== v.confirmPassword) e.confirmPassword = "Passwords do not match";
    if (!v.agree) e.agree = "You must accept the terms";
    return e;
  };

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        await ensureRbacUser(data.session.user);
        navigate({ to: "/dashboard" });
      }
    });
  }, [navigate]);

  const handleSignin = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validateSignin(signin);
    setErrors(e);
    if (Object.keys(e).length) return;
    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: signin.email,
        password: signin.password,
      });
      setSubmitting(false);
      if (error) {
        if (error.message.toLowerCase().includes("email not confirmed")) {
          setErrors({
            form: "Please confirm your email address before logging in. Check your inbox for the verification link.",
          });
        } else if (error.message.toLowerCase().includes("rate limit") || error.status === 429) {
          setErrors({
            form: "Email rate limit exceeded. Please wait a few minutes before trying again.",
          });
        } else {
          setErrors({ form: error.message });
        }
        return;
      }
      if (data?.session) {
        await ensureRbacUser(data.session.user);
        navigate({ to: "/dashboard" });
      } else {
        setErrors({
          form: "Login succeeded, but no session was established. Please refresh and try again.",
        });
      }
    } catch (err: any) {
      setSubmitting(false);
      setErrors({ form: `Connection error: ${err.message || err}` });
    }
  };
  const handleSignup = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validateSignup(signup);
    setErrors(e);
    if (Object.keys(e).length) return;
    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: signup.workEmail,
        password: signup.password,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
          data: {
            tenant_name: signup.tenantName,
            operator_name: signup.operatorName,
            phone: signup.phone,
            fleet_size: signup.fleetSize,
          },
        },
      });
      setSubmitting(false);
      if (error) {
        if (error.message.toLowerCase().includes("rate limit") || error.status === 429) {
          setErrors({
            form: "Supabase email rate limit exceeded. Please wait a few minutes before trying again, or use another email address.",
          });
        } else {
          setErrors({ form: error.message });
        }
        return;
      }

      if (data?.user && !data?.session) {
        // Signup succeeded but email confirmation is required by database settings
        setErrors({
          form: "SUCCESS! Your workspace is ready for provisioning. A confirmation email has been sent to your inbox. Please click the link inside to verify your account and log in.",
        });
        return;
      }

      if (data?.session) {
        await ensureRbacUser(data.session.user);
        navigate({ to: "/dashboard" });
      } else {
        setErrors({
          form: "Account created successfully. Please verify your email or sign in to continue.",
        });
      }
    } catch (err: any) {
      setSubmitting(false);
      setErrors({ form: `Connection error: ${err.message || err}` });
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-black text-white">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 top-20 h-[480px] w-[480px] rounded-full bg-white/[0.04] blur-[120px] slow-float" />
        <div className="absolute -right-40 bottom-20 h-[520px] w-[520px] rounded-full bg-white/[0.05] blur-[140px] slow-float" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl items-center px-6 py-20">
        <div className="grid w-full gap-10 md:grid-cols-2 md:items-center">
          <div>
            <Link to="/" className="text-xs uppercase tracking-[0.3em] text-white/60">
              ← FleetNova
            </Link>
            <h1 className="mt-6 text-[clamp(56px,8vw,120px)]">
              Access
              <br />
              the cockpit.
            </h1>
            <p className="mt-6 max-w-md text-sm leading-relaxed text-white/60">
              One gateway. Two doors. Authenticate into your tenant or provision a new operator
              workspace in under sixty seconds.
            </p>
            <div className="liquid-glass mt-8 inline-flex rounded-full p-1 text-sm">
              <button
                onClick={() => {
                  setMode("signin");
                  setErrors({});
                }}
                className={`rounded-full px-5 py-2 transition ${mode === "signin" ? "bg-white text-black" : "text-white/70"}`}
              >
                Session Auth
              </button>
              <button
                onClick={() => {
                  setMode("signup");
                  setErrors({});
                }}
                className={`rounded-full px-5 py-2 transition ${mode === "signup" ? "bg-white text-black" : "text-white/70"}`}
              >
                Tenant Registration
              </button>
            </div>
          </div>

          <div className="liquid-glass-strong relative min-h-[520px] overflow-hidden p-8">
            <AnimatePresence mode="wait">
              {mode === "signin" ? (
                <motion.form
                  key="signin"
                  onSubmit={handleSignin}
                  initial={{ opacity: 0, x: -30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 30 }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-col gap-5"
                >
                  <div className="font-serif-i text-5xl">Session authentication.</div>
                  <Field
                    label="Work email"
                    type="email"
                    value={signin.email}
                    onChange={(v) => setSignin({ ...signin, email: v })}
                    error={errors.email}
                    placeholder="operator@yourcompany.com"
                  />
                  <Field
                    label="Password"
                    type="password"
                    value={signin.password}
                    onChange={(v) => setSignin({ ...signin, password: v })}
                    error={errors.password}
                    placeholder="••••••••"
                  />
                  <label className="flex items-center gap-2 text-xs text-white/60">
                    <input
                      type="checkbox"
                      checked={signin.remember}
                      onChange={(e) => setSignin({ ...signin, remember: e.target.checked })}
                      className="h-3.5 w-3.5 accent-white"
                    />
                    Keep this device trusted for 30 days
                  </label>
                  {errors.form && (
                    <div
                      className={`rounded-md border px-3 py-2 text-xs ${
                        errors.form.startsWith("SUCCESS") || errors.form.startsWith("Success")
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                          : "border-[oklch(0.5_0.2_25)]/40 bg-[oklch(0.3_0.2_25)]/20 text-[oklch(0.85_0.18_25)]"
                      }`}
                    >
                      {errors.form}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="liquid-glass-strong mt-2 rounded-md py-3 text-sm tracking-wide disabled:opacity-60"
                  >
                    {submitting ? "Authenticating…" : "Enter cockpit →"}
                  </button>
                </motion.form>
              ) : (
                <motion.form
                  key="signup"
                  onSubmit={handleSignup}
                  initial={{ opacity: 0, x: 30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -30 }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-col gap-4"
                >
                  <div className="font-serif-i text-5xl">Tenant operator registration.</div>
                  <div className="grid grid-cols-2 gap-3">
                    <Field
                      label="Tenant / Company"
                      value={signup.tenantName}
                      onChange={(v) => setSignup({ ...signup, tenantName: v })}
                      error={errors.tenantName}
                      placeholder="Bharat Roadways Pvt Ltd"
                    />
                    <Field
                      label="Operator name"
                      value={signup.operatorName}
                      onChange={(v) => setSignup({ ...signup, operatorName: v })}
                      error={errors.operatorName}
                      placeholder="R. Mehta"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Field
                      label="Work email"
                      type="email"
                      value={signup.workEmail}
                      onChange={(v) => setSignup({ ...signup, workEmail: v })}
                      error={errors.workEmail}
                      placeholder="ops@company.com"
                    />
                    <Field
                      label="Phone"
                      value={signup.phone}
                      onChange={(v) => setSignup({ ...signup, phone: v })}
                      error={errors.phone}
                      placeholder="+91 9xxxxxxxxx"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Field
                      label="Fleet size"
                      type="number"
                      value={signup.fleetSize}
                      onChange={(v) => setSignup({ ...signup, fleetSize: v })}
                      error={errors.fleetSize}
                      placeholder="120"
                    />
                    <Field
                      label="Password"
                      type="password"
                      value={signup.password}
                      onChange={(v) => setSignup({ ...signup, password: v })}
                      error={errors.password}
                      placeholder="min 10 chars, 1 uppercase, 1 number"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3">
                    <Field
                      label="Confirm password"
                      type="password"
                      value={signup.confirmPassword}
                      onChange={(v) => setSignup({ ...signup, confirmPassword: v })}
                      error={errors.confirmPassword}
                      placeholder="Re-enter password"
                    />
                  </div>
                  <label className="mt-1 flex items-start gap-2 text-xs text-white/60">
                    <input
                      type="checkbox"
                      checked={signup.agree}
                      onChange={(e) => setSignup({ ...signup, agree: e.target.checked })}
                      className="mt-0.5 h-3.5 w-3.5 accent-white"
                    />
                    I accept the FleetNova MSA, DPA and tenant-isolation terms.
                  </label>
                  {errors.agree && (
                    <span className="text-xs text-[oklch(0.7_0.2_25)]">{errors.agree}</span>
                  )}
                  {errors.form && (
                    <div
                      className={`rounded-md border px-3 py-2 text-xs ${
                        errors.form.startsWith("SUCCESS") || errors.form.startsWith("Success")
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                          : "border-[oklch(0.5_0.2_25)]/40 bg-[oklch(0.3_0.2_25)]/20 text-[oklch(0.85_0.18_25)]"
                      }`}
                    >
                      {errors.form}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="liquid-glass-strong mt-2 rounded-md py-3 text-sm tracking-wide disabled:opacity-60"
                  >
                    {submitting ? "Provisioning tenant…" : "Provision tenant workspace →"}
                  </button>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </main>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  error?: string;
}
function Field({ label, value, onChange, type = "text", placeholder, error }: FieldProps) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[10px] uppercase tracking-[0.2em] text-white/50">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="liquid-glass rounded-md px-4 py-3 text-sm text-white placeholder:text-white/30 focus:outline-none"
      />
      {error && <span className="text-[11px] text-[oklch(0.7_0.2_25)]">{error}</span>}
    </label>
  );
}
