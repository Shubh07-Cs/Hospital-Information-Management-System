"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/client";
import { Icon, Spinner } from "@/components/ui";

const DEMO = [
  { role: "Admin", desc: "Full access", email: "admin@hims.demo", icon: "admin_panel_settings" },
  { role: "Reception", desc: "OPD & admit", email: "reception@hims.demo", icon: "support_agent" },
  { role: "Doctor", desc: "Consultations", email: "doctor@hims.demo", icon: "stethoscope" },
  { role: "Nurse", desc: "Bed board", email: "nurse@hims.demo", icon: "vaccines" },
  { role: "Billing", desc: "Bills & pay", email: "billing@hims.demo", icon: "payments" },
  { role: "Lab", desc: "Lab charges", email: "lab@hims.demo", icon: "biotech" },
];
const DEMO_PASSWORD = "Demo@1234";

/** Each role lands on the screen it uses most */
const LANDING: Record<string, string> = { ADMIN: "/", RECEPTION: "/", DOCTOR: "/appointments?date=today", NURSE: "/beds", BILLING: "/billing", LAB: "/billing" };

function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState<string | null>(null);

  async function signIn(em: string, pw: string, key: string) {
    setError("");
    if (!/^\S+@\S+\.\S+$/.test(em)) return setError("Enter a valid email address");
    if (!pw) return setError("Enter your password");
    setLoading(key);
    try {
      const r = await api("/api/auth/login", { method: "POST", body: { email: em, password: pw } });
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
      router.replace(safeNext || LANDING[r.user.role] || "/");
      router.refresh();
    } catch (err: any) {
      setError(err.message);
      setLoading(null);
    }
  }

  return (
    <div className="relative min-h-screen">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/login-bg.jpg" alt="" aria-hidden className="fixed inset-0 h-full w-full object-cover" />
      <div className="fixed inset-0 bg-surface/75" aria-hidden />
      <main className="relative z-10 flex min-h-screen items-center justify-center p-4 sm:p-8">
        <div className="grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-md border bg-surface-container-lowest shadow-xl lg:grid-cols-12">
          <section className="flex flex-col justify-between gap-6 bg-primary p-8 text-on-primary lg:col-span-5">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded bg-on-primary text-primary"><Icon name="local_hospital" size={22} /></div>
                <div className="flex flex-col"><span className="font-title text-title-lg">Mercy Care</span><span className="font-label text-label-md text-on-primary-container">HIMS Clinical Console</span></div>
              </div>
              <div className="flex flex-col gap-2 pt-4">
                <h1 className="text-balance font-headline text-headline-lg text-on-primary">Hospital Information Management System</h1>
                <p className="text-pretty font-body text-body-md text-on-primary-container">Role-aware clinical operations from OPD registration and consultation through IPD bed allocation, billing, and discharge.</p>
              </div>
              <ul className="hidden flex-col gap-2 pt-2 font-body text-body-md text-on-primary-container lg:flex">
                {[["how_to_reg", "Unique UHID on registration"], ["event_available", "Slot booking with no double-booking"], ["bed", "Live bed board & IPD admissions"], ["receipt_long", "Itemised billing & rule-based discharge"]].map(([i, t]) => (
                  <li key={t} className="flex items-center gap-2"><Icon name={i} size={18} className="text-inverse-primary" />{t}</li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-1.5 border-t border-on-primary/20 pt-6">
              <span className="font-label text-label-md text-on-primary-container">6 implemented roles</span>
              <p className="font-body text-body-sm text-on-primary-container">Admin, Reception, Doctor, Nurse, Billing and Lab permissions are enforced across navigation and backend APIs.</p>
            </div>
          </section>

          <section className="flex flex-col justify-between gap-6 p-6 sm:p-8 lg:col-span-7">
            <form className="flex flex-col gap-4" noValidate onSubmit={(e) => { e.preventDefault(); signIn(email, password, "form"); }}>
              <div className="flex flex-col gap-1">
                <h2 className="font-headline text-headline-md">Sign in to workspace</h2>
                <p className="font-body text-body-sm text-on-surface-variant">Enter your credentials or tap a demo account below.</p>
              </div>
              {error && (
                <div role="alert" className="flex items-center gap-2 rounded bg-error-container p-3 font-body text-body-sm text-on-error-container">
                  <Icon name="error" size={18} />{error}
                </div>
              )}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Staff email</span>
                <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@hims.demo" />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Password</span>
                <span className="relative">
                  <input className="input pr-10" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-on-surface">
                    <Icon name={show ? "visibility_off" : "visibility"} size={18} />
                  </button>
                </span>
              </label>
              <button className="btn-primary w-full" disabled={!!loading}>{loading === "form" && <Spinner />}Sign in</button>
              <Link href="/portal/login" className="btn-secondary w-full justify-center">
                <Icon name="person" size={18} />
                Patient? Go to Patient Portal
              </Link>
            </form>

            <div className="flex flex-col gap-3 border-t pt-4">
              <span className="font-label text-label-md text-on-surface-variant">Demo accounts: tap to sign in (password {DEMO_PASSWORD})</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {DEMO.map((d) => (
                  <button key={d.email} type="button" disabled={!!loading}
                    onClick={() => { setEmail(d.email); setPassword(DEMO_PASSWORD); signIn(d.email, DEMO_PASSWORD, d.email); }}
                    className="group flex items-center gap-2.5 rounded border bg-surface-container-low p-2.5 text-left transition-colors hover:border-primary disabled:opacity-60">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-surface-container-lowest text-primary group-hover:bg-primary group-hover:text-on-primary">
                      {loading === d.email ? <Spinner /> : <Icon name={d.icon} size={18} />}
                    </span>
                    <span className="min-w-0"><span className="block font-title text-title-md">{d.role}</span><span className="font-body text-body-sm text-on-surface-variant">{d.desc}</span></span>
                  </button>
                ))}
              </div>
              <p className="font-body text-body-sm text-outline">Demo system with fictional data only. Not for clinical use.</p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
