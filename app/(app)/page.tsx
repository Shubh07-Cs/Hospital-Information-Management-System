"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, inr } from "@/lib/client";
import { Badge, ErrorBox, Loading, PageHeader, StatCard, Empty } from "@/components/ui";
import { useCan, useUser } from "@/components/shell";

export default function Dashboard() {
  const user = useUser();
  const can = useCan();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  const load = () => { setErr(""); api("/api/dashboard").then(setD).catch((e) => setErr(e.message)); };
  useEffect(load, []);
  if (err) return <ErrorBox message={err} onRetry={load} />;
  if (!d) return <Loading />;
  const s = d.stats;
  return (
    <>
      <PageHeader title={`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening"}, ${user.name.split(" ").slice(-1)[0]}`}
        subtitle={new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        actions={<>
          {can("patients.write") && <Link href="/patients/new" className="btn-primary">+ Register patient</Link>}
          {can("appointments.write") && <Link href="/appointments?book=1" className="btn-secondary">Book appointment</Link>}
        </>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Patients" value={s.total_patients} sub="Registered" href={can("patients.view") ? "/patients" : undefined} />
        <StatCard label="Today's OPD" value={s.today_appointments} sub={user.role === "DOCTOR" ? "Your appointments" : "Appointments"} tone="sky" href={can("appointments.view") ? "/appointments?date=today" : undefined} />
        <StatCard label="Occupied beds" value={`${s.occupied_beds}/${s.total_beds}`} sub={`${s.total_beds ? Math.round((s.occupied_beds / s.total_beds) * 100) : 0}% occupancy`} tone="rose" href={can("beds.view") ? "/beds" : undefined} />
        <StatCard label="Available beds" value={s.available_beds} sub="Ready to allocate" tone="emerald" href={can("beds.view") ? "/beds?status=Available" : undefined} />
        <StatCard label="Inpatients" value={s.active_admissions} sub="Active admissions" tone="amber" href={can("admissions.view") ? "/admissions" : undefined} />
        <StatCard label="Pending dues" value={inr(s.pending_dues)} sub={`${s.pending_bills} bill(s)`} tone="rose" href={can("billing.view") ? "/billing?status=pending" : undefined} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="font-semibold">Today's appointments</h2>
            {can("appointments.view") && <Link href="/appointments?date=today" className="text-sm text-brand-600 hover:underline">View all</Link>}
          </div>
          {d.todays.length === 0 ? <Empty title="No appointments today" /> : (
            <ul className="divide-y">
              {d.todays.map((a: any) => (
                <li key={a.id}>
                  <Link href={can("appointments.view") ? `/appointments/${a.id}` : "#"} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50">
                    <span className="w-14 font-mono text-sm text-slate-500">{a.slot_time.slice(0, 5)}</span>
                    <span className="flex-1"><span className="block text-sm font-medium">{a.patient_name}</span><span className="text-xs text-slate-500">{a.uhid} · {a.doctor_name}</span></span>
                    <Badge value={a.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <div className="border-b px-4 py-3"><h2 className="font-semibold">Bed occupancy by ward</h2></div>
          <ul className="space-y-4 p-4">
            {d.wards.map((w: any) => (
              <li key={w.name}>
                <div className="mb-1 flex justify-between text-sm"><span>{w.name}</span><span className="text-slate-500">{w.occupied}/{w.total} occupied</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-rose-400" style={{ width: `${w.total ? (w.occupied / w.total) * 100 : 0}%` }} /></div>
              </li>
            ))}
          </ul>
          {can("billing.view") && d.dues.length > 0 && <>
            <div className="border-y px-4 py-3"><h2 className="font-semibold">Top pending dues</h2></div>
            <ul className="divide-y">
              {d.dues.map((b: any) => (
                <li key={b.id}><Link href={`/billing/${b.id}`} className="flex justify-between px-4 py-2.5 text-sm hover:bg-slate-50">
                  <span><span className="block font-medium">{b.patient_name}</span><span className="text-xs text-slate-500">{b.bill_no}</span></span>
                  <span className="font-semibold text-rose-600">{inr(b.balance)}</span></Link></li>
              ))}
            </ul>
          </>}
        </section>
      </div>
    </>
  );
}
