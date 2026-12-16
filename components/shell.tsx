"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import type { Session } from "@/lib/auth";
import { can, Permission } from "@/lib/permissions";
import { Icon, ToastProvider } from "./ui";

const UserCtx = createContext<Session | null>(null);
export const useUser = () => useContext(UserCtx)!;
export const useCan = () => { const u = useUser(); return (p: Permission) => can(u?.role, p); };

type NavItem = { href: string; label: string; icon: string; perm: Permission };
const NAV: NavItem[] = [
  { href: "/", label: "Dashboard", icon: "dashboard", perm: "dashboard.view" },
  { href: "/patients", label: "Patients", icon: "group", perm: "patients.view" },
  { href: "/appointments", label: "Appointments", icon: "calendar_month", perm: "appointments.view" },
  { href: "/doctors", label: "Doctors", icon: "medical_services", perm: "doctors.view" },
  { href: "/admissions", label: "IPD Admissions", icon: "personal_injury", perm: "admissions.view" },
  { href: "/beds", label: "Wards & Beds", icon: "bed", perm: "beds.view" },
  { href: "/billing", label: "Billing", icon: "receipt_long", perm: "billing.view" },
];
const ADMIN_NAV: NavItem[] = [
  { href: "/users", label: "Users", icon: "manage_accounts", perm: "users.manage" },
  { href: "/settings", label: "Rates & Settings", icon: "tune", perm: "settings.manage" },
  { href: "/audit", label: "Audit Log", icon: "history", perm: "audit.view" },
];

export const ROLE_LABEL: Record<string, string> = { ADMIN: "Admin", RECEPTION: "Reception", DOCTOR: "Doctor", NURSE: "Nurse", BILLING: "Billing", LAB: "Lab" };

export function Shell({ user, children }: { user: Session; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  useEffect(() => setOpen(false), [path]);

  async function logout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const link = (n: NavItem) => {
    const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
    return (
      <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined}
        className={`flex items-center gap-3 rounded px-3 py-2 font-label text-label-lg transition-colors ${active ? "bg-primary text-on-primary" : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"}`}>
        <Icon name={n.icon} filled={active} />{n.label}
      </Link>
    );
  };
  const main = NAV.filter((n) => can(user.role, n.perm));
  const admin = ADMIN_NAV.filter((n) => can(user.role, n.perm));

  const sidebar = (
    <div className="flex h-full flex-col justify-between border-r bg-surface-container-lowest">
      <div className="flex min-h-0 flex-col gap-4 p-4">
        <div className="flex items-center justify-between px-2 py-1">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded bg-primary text-on-primary"><Icon name="local_hospital" /></div>
            <div className="flex flex-col"><span className="font-title text-title-lg leading-tight">Mercy Care</span><span className="font-label text-label-md text-on-surface-variant">HIMS Console</span></div>
          </Link>
          <button className="rounded p-1.5 text-on-surface-variant hover:bg-surface-container-low lg:hidden" onClick={() => setOpen(false)} aria-label="Close navigation"><Icon name="close" /></button>
        </div>
        <nav className="flex flex-col gap-1 overflow-y-auto" aria-label="Hospital modules">
          {main.map(link)}
          {admin.length > 0 && (
            <div className="mt-2 flex flex-col gap-1 border-t pt-3">
              <span className="px-3 pb-1 font-label text-label-sm uppercase text-on-surface-variant">Admin only</span>
              {admin.map(link)}
            </div>
          )}
        </nav>
      </div>
      <div className="border-t p-4">
        <div className="flex items-center justify-between gap-2 rounded bg-surface-container-low p-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-container font-label text-label-lg text-on-primary">
              {user.name.replace(/^Dr\.\s*/, "").split(" ").map((s) => s[0]).slice(0, 2).join("")}
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-title text-title-md">{user.name}</span>
              <span className="font-body text-body-sm text-on-surface-variant">{ROLE_LABEL[user.role]}</span>
            </div>
          </div>
          <button onClick={logout} disabled={loggingOut} aria-label="Sign out" title="Sign out" className="rounded p-1.5 text-on-surface-variant hover:bg-surface-container hover:text-error">
            <Icon name={loggingOut ? "progress_activity" : "logout"} size={18} className={loggingOut ? "animate-spin" : ""} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <UserCtx.Provider value={user}>
      <ToastProvider>
        <div className="min-h-screen lg:pl-60">
          <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 lg:block">{sidebar}</aside>
          {open && (
            <div className="fixed inset-0 z-40 lg:hidden">
              <div className="absolute inset-0 bg-on-surface/40" onClick={() => setOpen(false)} />
              <aside className="absolute inset-y-0 left-0 w-64 shadow-xl">{sidebar}</aside>
            </div>
          )}
          <header className="sticky top-0 z-30 border-b bg-surface-container-lowest/95 backdrop-blur">
            <div className="mx-auto flex max-w-7xl items-start gap-3 px-4 py-3 sm:items-center sm:px-6 sm:py-4">
              <button className="rounded border p-2 text-on-surface hover:bg-surface-container-low lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation"><Icon name="menu" /></button>
              <div id="page-header-slot" className="flex min-w-0 flex-1" />
            </div>
          </header>
          <main className="mx-auto flex max-w-7xl flex-col px-4 py-6 sm:px-6">{children}</main>
        </div>
      </ToastProvider>
    </UserCtx.Provider>
  );
}

/** Client-side guard for page sections (the API enforces the same rule). */
export function Guard({ perm, children }: { perm: Permission; children: React.ReactNode }) {
  const allowed = useCan()(perm);
  if (!allowed) return (
    <div className="card mx-auto mt-10 flex max-w-md flex-col items-center gap-3 p-8 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-warning-container text-warning"><Icon name="lock" size={28} /></div>
      <h1 className="font-headline text-headline-md">Access restricted</h1>
      <p className="font-body text-body-lg text-on-surface-variant">Your role doesn&apos;t have permission to view this page. Contact an administrator if you need access.</p>
      <Link href="/" className="btn-primary mt-2"><Icon name="dashboard" size={18} />Go to dashboard</Link>
    </div>
  );
  return <>{children}</>;
}
