"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";

/** Material Symbols icon */
export function Icon({ name, className = "", filled, size }: { name: string; className?: string; filled?: boolean; size?: number }) {
  return <span aria-hidden className={`material-symbols-outlined ${filled ? "icon-filled" : ""} ${className}`} style={size ? { fontSize: size } : undefined}>{name}</span>;
}

const BADGE: Record<string, string> = {
  Booked: "bg-surface-container-high text-on-surface",
  Confirmed: "bg-secondary-container text-on-secondary-container",
  "Checked-in": "bg-[#CDEDEF] text-primary",
  Completed: "bg-success-container/70 text-on-success-container",
  Cancelled: "bg-surface-container-highest text-outline line-through decoration-1",
  Available: "bg-success-container/70 text-on-success-container",
  Occupied: "bg-secondary-container text-on-secondary-container",
  Cleaning: "bg-warning-container text-on-warning-container",
  Maintenance: "bg-surface-container-highest text-on-surface-variant",
  Admitted: "bg-secondary-container text-on-secondary-container",
  Discharged: "bg-success-container/70 text-on-success-container",
  Unpaid: "bg-error-container text-on-error-container",
  "Partially Paid": "bg-warning-container text-on-warning-container",
  Paid: "bg-success-container/70 text-on-success-container",
};

export function Badge({ value }: { value: string }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-sm px-2.5 py-0.5 font-label text-label-md ${BADGE[value] || "bg-surface-container-high text-on-surface"}`}>{value}</span>;
}

export function Spinner({ className = "" }: { className?: string }) {
  return <span role="status" aria-label="Loading" className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} />;
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <div className="flex items-center justify-center gap-2 py-16 font-body text-body-md text-on-surface-variant"><Spinner className="text-primary" /> {label}</div>;
}

export function Empty({ title, hint, action, icon = "inbox" }: { title: string; hint?: string; action?: React.ReactNode; icon?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-container-low text-outline"><Icon name={icon} size={24} /></div>
      <p className="font-title text-title-md">{title}</p>
      {hint && <p className="max-w-sm font-body text-body-md text-on-surface-variant">{hint}</p>}
      {action}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded bg-error-container px-4 py-3 font-body text-body-md text-on-error-container">
      <span className="flex items-center gap-2"><Icon name="error" size={18} />{message}</span>
      {onRetry && <button className="btn-secondary btn-sm" onClick={onRetry}>Retry</button>}
    </div>
  );
}

/** Notice banner (success / warning / error / info) */
export function Notice({ tone = "info", icon, children }: { tone?: "info" | "success" | "warning" | "error"; icon?: string; children: React.ReactNode }) {
  const t = {
    info: ["bg-secondary-container/60 text-on-secondary-container", "info"],
    success: ["bg-success-container/40 text-on-success-container", "check_circle"],
    warning: ["bg-warning-container/70 text-on-warning-container", "warning"],
    error: ["bg-error-container text-on-error-container", "error"],
  }[tone];
  return <div className={`flex items-start gap-2.5 rounded px-4 py-3 font-body text-body-md ${t[0]}`}><Icon name={icon || t[1]} size={18} className="mt-px" /><div className="flex-1">{children}</div></div>;
}

/**
 * Page title + actions. Rendered into the shell's white top bar (design: full-width header),
 * falls back to inline rendering until the slot is mounted.
 */
export function PageHeader({ title, subtitle, actions, back }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode; back?: string }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { setSlot(document.getElementById("page-header-slot")); }, []);
  const content = (
    <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        {back && <Link href={back} className="mb-0.5 inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline"><Icon name="arrow_back" size={16} />Back</Link>}
        <h1 className="truncate font-headline text-headline-md sm:text-headline-lg">{title}</h1>
        {subtitle && <div className="mt-0.5 font-body text-body-sm text-on-surface-variant">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
  if (slot) return createPortal(content, slot);
  return null;
}

export function Field({ label, error, children, hint, required }: { label: string; error?: string; children: React.ReactNode; hint?: string; required?: boolean }) {
  return (
    <label className="block">
      <span className="label">{label}{required && <span className="text-error"> *</span>}</span>
      {children}
      {error ? <span className="mt-1 flex items-center gap-1 font-body text-body-sm text-error"><Icon name="error" size={14} />{error}</span>
        : hint ? <span className="mt-1 block font-body text-body-sm text-on-surface-variant">{hint}</span> : null}
    </label>
  );
}

export function Modal({ open, title, onClose, children, wide, icon }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; icon?: string }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", h); document.body.style.overflow = ""; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-on-surface/50 p-0 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-md border border-outline-variant bg-surface-container-lowest shadow-xl sm:rounded-md ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"}`}
        onMouseDown={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-surface-container-lowest px-6 py-4">
          <h2 className="flex items-center gap-2 font-headline text-headline-md">{icon && <Icon name={icon} className="text-primary" />}{title}</h2>
          <button className="rounded p-1.5 text-on-surface-variant hover:bg-surface-container-low" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

/** Confirmation dialog for destructive or final actions */
export function useConfirm() {
  const [state, setState] = useState<{ title: string; message: React.ReactNode; confirmLabel?: string; danger?: boolean; resolve: (v: boolean) => void } | null>(null);
  const confirm = useCallback((o: { title: string; message: React.ReactNode; confirmLabel?: string; danger?: boolean }) =>
    new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
  const close = (v: boolean) => { state?.resolve(v); setState(null); };
  const dialog = (
    <Modal open={!!state} title={state?.title || ""} onClose={() => close(false)} icon={state?.danger ? "warning" : "help"}>
      <div className="font-body text-body-lg text-on-surface-variant">{state?.message}</div>
      <div className="mt-6 flex justify-end gap-2">
        <button className="btn-secondary" onClick={() => close(false)}>Cancel</button>
        <button className={state?.danger ? "btn-danger" : "btn-primary"} onClick={() => close(true)} autoFocus>{state?.confirmLabel || "Confirm"}</button>
      </div>
    </Modal>
  );
  return { confirm, dialog };
}

type Toast = { id: number; kind: "success" | "error"; text: string };
const ToastCtx = createContext<(kind: Toast["kind"], text: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto flex items-center gap-2.5 rounded bg-inverse-surface px-4 py-3 font-body text-body-md text-inverse-on-surface shadow-lg">
            <Icon name={t.kind === "success" ? "check_circle" : "error"} className={t.kind === "success" ? "text-success-container" : "text-error-container"} />{t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function StatCard({ label, value, sub, tone = "default", href, icon }: { label: string; value: React.ReactNode; sub?: string; tone?: "default" | "success" | "warning" | "error"; href?: string; icon?: string }) {
  const color = { default: "text-on-surface", success: "text-success", warning: "text-warning", error: "text-error" }[tone];
  const inner = (
    <div className={`flex h-full flex-col justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-lowest p-4 transition-colors ${href ? "hover:border-primary" : ""}`}>
      <span className="flex items-center justify-between font-label text-label-md text-on-surface-variant">{label}{icon && <Icon name={icon} size={18} className="text-outline" />}</span>
      <div>
        <p className={`font-display text-display-md tabular-nums ${color}`}>{value}</p>
        <span className="block min-h-[17px] font-body text-body-sm text-on-surface-variant">{sub}</span>
      </div>
    </div>
  );
  return href ? <Link href={href} className="block h-full">{inner}</Link> : inner;
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative w-full sm:max-w-xs">
      <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
      <input type="search" className="input pl-9" value={value} placeholder={placeholder || "Search…"} aria-label="Search" onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}
