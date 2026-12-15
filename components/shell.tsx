"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";
import type { Session } from "@/lib/auth";
import { can, Permission } from "@/lib/permissions";
import { ToastProvider } from "./ui";

const UserCtx = createContext<Session | null>(null);
export const useUser = () => useContext(UserCtx)!;
export const useCan = () => { const u = useUser(); return (p: Permission) => can(u?.role, p); };

const NAV: { href: string; label: string; icon: string; perm: Permission }[] = [
  { href: "/", label: "Dashboard", icon: "▦", perm: "dashboard.view" },
  { href: "/patients", label: "Patients", icon: "☺", perm: "patients.view" },
  { href: "/appointments", label: "Appointments", icon: "◷", perm: "appointments.view" },
  { href: "/doctors", label: "Doctors", icon: "✚", perm: "doctors.view" },
  { href: "/admissions", label: "IPD Admissions", icon: "⌂", perm: "admissions.view" },
  { href: "/beds", label: "Wards & Beds", icon: "▭", perm: "beds.view" },
  { href: "/billing", label: "Billing", icon: "₹", perm: "billing.view" },
  { href: "/users", label: "Users", icon: "⚇", perm: "users.manage" },
  { href: "/settings", label: "Rates & Settings", icon: "⚙", perm: "settings.manage" },
  { href: "/audit", label: "Audit Log", icon: "≣", perm: "audit.view" },
];

const ROLE_LABEL: Record<string, string> = { ADMIN: "Administrator", RECEPTION: "Reception", DOCTOR: "Doctor", NURSE: "Nurse", BILLING: "Billing", LAB: "Lab" };

export function Shell({ user, children }: { user: Session; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const items = NAV.filter((n) => can(user.role, n.perm));

  async function logout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 p-3" aria-label="Main">
      {items.map((n) => {
        const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
        return (
          <Link key={n.href} href={n.href} onClick={() => setOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${active ? "bg-brand-600 text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"}`}>
            <span className="w-5 text-center" aria-hidden>{n.icon}</span>{n.label}
          </Link>
        );
      })}
    </nav>
  );

  const sidebar = (
    <div className="flex h-full flex-col bg-slate-900">
      <div className="flex items-center gap-2 border-b border-white/10 px-5 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-lg font-bold text-white">+</div>
        <div>
          <div className="text-sm font-semibold text-white">CityCare HIMS</div>
          <div className="text-[11px] text-slate-400">Hospital Information System</div>
        </div>
      </div>
      {nav}
      <div className="border-t border-white/10 p-4">
        <div className="text-sm font-medium text-white">{user.name}</div>
        <div className="mb-3 text-xs text-slate-400">{ROLE_LABEL[user.role]} · {user.email}</div>
        <button onClick={logout} disabled={loggingOut} className="btn w-full border border-white/20 text-slate-200 hover:bg-white/10">
          {loggingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </div>
  );

  return (
    <UserCtx.Provider value={user}>
      <ToastProvider>
        <div className="min-h-screen lg:pl-64">
          <aside className="fixed inset-y-0 left-0 hidden w-64 lg:block">{sidebar}</aside>
          {open && (
            <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)}>
              <div className="absolute inset-0 bg-slate-900/50" />
              <aside className="absolute inset-y-0 left-0 w-64" onClick={(e) => e.stopPropagation()}>{sidebar}</aside>
            </div>
          )}
          <header className="sticky top-0 z-30 flex items-center gap-3 border-b bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
            <button className="btn-ghost btn-sm text-lg" onClick={() => setOpen(true)} aria-label="Open menu">☰</button>
            <span className="font-semibold">CityCare HIMS</span>
            <span className="ml-auto rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{ROLE_LABEL[user.role]}</span>
          </header>
          <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        </div>
      </ToastProvider>
    </UserCtx.Provider>
  );
}

/** Client-side guard for page sections (the API enforces the same rule). */
export function Guard({ perm, children }: { perm: Permission; children: React.ReactNode }) {
  const allowed = useCan()(perm);
  if (!allowed) return (
    <div className="card mx-auto mt-10 max-w-md p-8 text-center">
      <div className="text-lg font-semibold">Access restricted</div>
      <p className="mt-1 text-sm text-slate-500">Your role does not have access to this page.</p>
      <Link href="/" className="btn-primary mt-4">Go to dashboard</Link>
    </div>
  );
  return <>{children}</>;
}
