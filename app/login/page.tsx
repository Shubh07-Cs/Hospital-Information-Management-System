"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { Spinner } from "@/components/ui";

const DEMO = [
  ["Admin", "admin@hims.demo"], ["Reception", "reception@hims.demo"], ["Doctor", "doctor@hims.demo"],
  ["Nurse", "nurse@hims.demo"], ["Billing", "billing@hims.demo"], ["Lab", "lab@hims.demo"],
];

function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address");
    if (!password) return setError("Enter your password");
    setLoading(true);
    try {
      await api("/api/auth/login", { method: "POST", body: { email, password } });
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
      router.refresh();
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between bg-slate-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500 text-xl font-bold">+</div>
          <span className="text-lg font-semibold">CityCare HIMS</span>
        </div>
        <div>
          <h1 className="text-4xl font-semibold leading-tight">From appointment to discharge,<br />one connected workflow.</h1>
          <p className="mt-4 max-w-md text-slate-400">Registration, OPD, consultation, IPD admission, bed management, billing and discharge in one place.</p>
        </div>
        <p className="text-xs text-slate-500">Demo system · fictional data only · not for clinical use</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold text-slate-900">Sign in</h2>
          <p className="mb-6 mt-1 text-sm text-slate-500">Use your hospital staff account.</p>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <label className="block"><span className="label">Email</span>
              <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label className="block"><span className="label">Password</span>
              <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <button className="btn-primary w-full" disabled={loading}>{loading && <Spinner />} {loading ? "Signing in…" : "Sign in"}</button>
          </form>
          <div className="mt-8 rounded-xl border border-dashed border-slate-300 p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Demo accounts (password: Demo@1234)</p>
            <div className="flex flex-wrap gap-1.5">
              {DEMO.map(([r, e]) => (
                <button key={e} type="button" className="btn-secondary btn-sm" onClick={() => { setEmail(e); setPassword("Demo@1234"); }}>{r}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
