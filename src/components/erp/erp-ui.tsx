// ============================================================
// FLEET ERP – SHARED UI PRIMITIVES
// Dark glassmorphism enterprise design system
// ============================================================

import { type ReactNode } from "react";

// ─── Status Badge ────────────────────────────────────────────

const statusStyles: Record<string, string> = {
  ACTIVE: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  IN_TRIP: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  SERVICE: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  BLOCKED: "bg-red-500/15 text-red-300 border-red-500/30",
  EXPIRED_DOCUMENTS: "bg-rose-600/15 text-rose-300 border-rose-500/30",
  ON_TRIP: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  ON_LEAVE: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  PLANNED: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  RUNNING: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  COMPLETED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  SETTLED: "bg-teal-500/15 text-teal-300 border-teal-500/30",
  PENDING: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  APPROVED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  REJECTED: "bg-red-500/15 text-red-300 border-red-500/30",
  PAID: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  OVERDUE: "bg-red-500/15 text-red-300 border-red-500/30",
};

export function ERPBadge({ status }: { status: string }) {
  const style = statusStyles[status] ?? "bg-white/5 text-white/40 border-white/10";
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold tracking-wider border ${style}`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

// ─── Alert Banner ─────────────────────────────────────────────

type AlertVariant = "warning" | "error" | "info" | "success";

const alertStyles: Record<AlertVariant, string> = {
  warning: "bg-amber-500/10 border-amber-500/30 text-amber-200",
  error: "bg-red-500/10 border-red-500/30 text-red-200",
  info: "bg-blue-500/10 border-blue-500/30 text-blue-200",
  success: "bg-emerald-500/10 border-emerald-500/30 text-emerald-200",
};

const alertIcons: Record<AlertVariant, string> = {
  warning: "⚠️",
  error: "🚫",
  info: "ℹ️",
  success: "✅",
};

export function ERPAlert({
  variant = "info",
  title,
  message,
  onDismiss,
}: {
  variant?: AlertVariant;
  title: string;
  message?: string;
  onDismiss?: () => void;
}) {
  return (
    <div
      className={`flex items-start justify-between gap-3 px-4 py-3 rounded-lg border ${alertStyles[variant]}`}
    >
      <div className="flex items-start gap-2">
        <span>{alertIcons[variant]}</span>
        <div>
          <div className="text-xs font-semibold">{title}</div>
          {message && <div className="text-[11px] mt-0.5 opacity-80">{message}</div>}
        </div>
      </div>
      {onDismiss && (
        <button onClick={onDismiss} className="text-xs opacity-50 hover:opacity-100 transition">
          ✕
        </button>
      )}
    </div>
  );
}

// ─── Stat Card ────────────────────────────────────────────────

export function ERPStatCard({
  label,
  value,
  sub,
  icon,
  accent = "blue",
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: string;
  accent?: "blue" | "green" | "amber" | "red" | "violet" | "cyan";
}) {
  const accents: Record<string, string> = {
    blue: "from-blue-500/10 to-blue-600/5 border-blue-500/20",
    green: "from-emerald-500/10 to-emerald-600/5 border-emerald-500/20",
    amber: "from-amber-500/10 to-amber-600/5 border-amber-500/20",
    red: "from-red-500/10 to-red-600/5 border-red-500/20",
    violet: "from-violet-500/10 to-violet-600/5 border-violet-500/20",
    cyan: "from-cyan-500/10 to-cyan-600/5 border-cyan-500/20",
  };
  return (
    <div className={`bg-gradient-to-br ${accents[accent]} border rounded-xl p-5 backdrop-blur-sm`}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-white/40 mb-2">{label}</div>
          <div className="text-2xl font-bold text-white">{value}</div>
          {sub && <div className="text-[11px] text-white/40 mt-1">{sub}</div>}
        </div>
        <div className="text-2xl opacity-60">{icon}</div>
      </div>
    </div>
  );
}

// ─── Module Header ────────────────────────────────────────────

export function ERPModuleHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between mb-6">
      <div>
        <h1
          className="text-xl font-semibold text-white tracking-tight"
          style={{
            fontFamily: "Barlow, sans-serif",
            fontStyle: "normal",
            letterSpacing: "-0.5px",
            lineHeight: "1.3",
          }}
        >
          {title}
        </h1>
        {subtitle && <p className="text-[12px] text-white/40 mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

// ─── ERP Table ───────────────────────────────────────────────

export function ERPTable({
  columns,
  rows,
  emptyMessage = "No records found.",
}: {
  columns: string[];
  rows: ReactNode[][];
  emptyMessage?: string;
}) {
  return (
    <div className="rounded-xl border border-white/[0.06] overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/[0.06] bg-white/[0.02]">
            {columns.map((col) => (
              <th
                key={col}
                className="px-4 py-3 text-left text-[10px] uppercase tracking-widest text-white/30 font-medium"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-sm text-white/25">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row, i) => (
              <tr
                key={i}
                className="border-b border-white/[0.04] hover:bg-white/[0.02] transition-colors"
              >
                {row.map((cell, j) => (
                  <td key={j} className="px-4 py-3 text-white/70 text-[13px]">
                    {cell}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

// ─── Modal Wrapper ───────────────────────────────────────────

export function ERPModal({
  title,
  onClose,
  children,
  width = "max-w-xl",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-[#0d1117] border border-white/[0.08] rounded-2xl shadow-2xl w-full ${width} my-8`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06]">
          <h2 className="text-base font-semibold text-white">{title}</h2>
          <button
            onClick={onClose}
            className="text-white/40 hover:text-white transition text-lg leading-none"
          >
            ✕
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

// ─── Form Field ──────────────────────────────────────────────

export function ERPField({
  label,
  children,
  required,
}: {
  label: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[10px] uppercase tracking-widest text-white/40">
        {label}
        {required && <span className="text-red-400 ml-1">*</span>}
      </label>
      {children}
    </div>
  );
}

const inputClass =
  "w-full bg-white/[0.06] border border-white/[0.12] rounded-lg px-3 py-2 text-sm text-white placeholder-white/25 focus:outline-none focus:border-[#D2F53E]/40 focus:ring-1 focus:ring-[#D2F53E]/20 transition";

export function ERPInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function ERPSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`${inputClass} ${props.className ?? ""}`}
      style={{ background: "#0d1117" }}
    />
  );
}

export function ERPTextarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      rows={props.rows ?? 3}
      className={`${inputClass} resize-none ${props.className ?? ""}`}
    />
  );
}

// ─── Action Button ────────────────────────────────────────────

type BtnVariant = "primary" | "ghost" | "danger";

const btnStyles: Record<BtnVariant, string> = {
  primary: "bg-white text-black hover:bg-white/90",
  ghost:
    "bg-white/[0.05] text-white/70 hover:bg-white/[0.08] hover:text-white border border-white/[0.08]",
  danger: "bg-red-500/20 text-red-300 hover:bg-red-500/30 border border-red-500/30",
};

export function ERPButton({
  variant = "primary",
  children,
  disabled,
  onClick,
  type = "button",
  className = "",
}: {
  variant?: BtnVariant;
  children: ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`px-4 py-2 rounded-lg text-xs font-medium transition disabled:opacity-40 ${btnStyles[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

// ─── Divider ─────────────────────────────────────────────────

export function ERPDivider({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 my-4">
      <div className="flex-1 h-px bg-white/[0.06]" />
      {label && (
        <span className="text-[10px] uppercase tracking-widest text-white/20">{label}</span>
      )}
      <div className="flex-1 h-px bg-white/[0.06]" />
    </div>
  );
}

// ─── Empty State ─────────────────────────────────────────────

export function ERPEmpty({
  icon,
  title,
  subtitle,
  action,
}: {
  icon: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="text-4xl mb-4 opacity-30">{icon}</div>
      <div className="text-sm font-medium text-white/40">{title}</div>
      {subtitle && <div className="text-xs text-white/25 mt-1">{subtitle}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ─── Loading Skeleton ─────────────────────────────────────────

export function ERPSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 rounded-lg bg-white/[0.03] animate-pulse" />
      ))}
    </div>
  );
}

// ─── Date formatter ──────────────────────────────────────────

export function formatDate(d?: string | null): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function isExpiringSoon(date?: string | null, days = 30): boolean {
  if (!date) return false;
  const diff = new Date(date).getTime() - Date.now();
  return diff >= 0 && diff < days * 86400000;
}

export function isExpired(date?: string | null): boolean {
  if (!date) return false;
  return new Date(date).getTime() < Date.now();
}

// ─── Currency formatter ──────────────────────────────────────

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}
