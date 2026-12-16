"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, inr } from "@/lib/client";
import { Badge, ErrorBox, Icon, Loading, PageHeader, StatCard, Empty } from "@/components/ui";
import { useCan, useUser } from "@/components/shell";

const compactINR = (n: number) => n >= 1e7 ? `₹${(n / 1e7).toFixed(2)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(2)}L` : inr(n).replace(/\.00$/, "");
const shift = () => { const h = new Date().getHours(); return h < 14 ? "Morning shift" : h < 21 ? "Evening shift" : "Night shift"; };
const fmt12 = (t: string) => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

export default function Dashboard() {
  const user = useUser();
  const can = useCan();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  const load = () => { setErr(""); api("/api/dashboard").then(setD).catch((e) => setErr(e.message)); };
  useEffect(load, []);
  const s = d?.stats;

  return (
    <>
      <PageHeader title="Dashboard"
        subtitle={`${new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", year: "numeric" })} • ${shift()} • Welcome, ${user.name}`}
        actions={<>
          {can("appointments.write") && <Link href="/appointments?book=1" className="btn-secondary"><Icon name="calendar_add_on" size={18} />Book appointment</Link>}
          {can("patients.write") && <Link href="/patients/new" className="btn-primary"><Icon name="person_add" size={18} />Register patient</Link>}
        </>} />
      {err ? <ErrorBox message={err} onRetry={load} /> : !d ? <Loading /> : (
        <div className="flex flex-col gap-6">
          <section aria-label="Hospital stats" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <StatCard label="Patients" icon="group" value={s.total_patients.toLocaleString("en-IN")} href={can("patients.view") ? "/patients" : undefined} />
            <StatCard label={user.role === "DOCTOR" ? "My OPD today" : "Today's OPD"} icon="calendar_month" value={s.today_appointments} href={can("appointments.view") ? "/appointments?date=today" : undefined} />
            <StatCard label="Occupied beds" icon="bed" value={s.occupied_beds} sub={`of ${s.total_beds} • ${s.total_beds ? Math.round((s.occupied_beds / s.total_beds) * 100) : 0}%`} href={can("beds.view") ? "/beds?status=Occupied" : undefined} />
            <StatCard label="Available beds" icon="event_available" value={s.available_beds} tone="success" href={can("beds.view") ? "/beds?status=Available" : undefined} />
            <StatCard label="Inpatients" icon="personal_injury" value={s.active_admissions} href={can("admissions.view") ? "/admissions" : undefined} />
            {can("billing.amounts") && <StatCard label="Pending dues" icon="account_balance_wallet" value={compactINR(Number(s.pending_dues))} sub={`${s.pending_bills} bill(s)`} tone={Number(s.pending_dues) > 0 ? "warning" : "default"} href="/billing?status=pending" />}
          </section>

          <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {can("appointments.view") && (
            <div className="card overflow-hidden lg:col-span-7">
              <header className="flex items-center justify-between border-b px-4 py-3">
                <h2 className="font-title text-title-lg">Today&apos;s appointments</h2>
                {can("appointments.view") && <Link href="/appointments?date=today" className="font-label text-label-md text-primary hover:underline">View all</Link>}
              </header>
              {d.todays.length === 0 ? <Empty icon="event_busy" title="No appointments today" /> : (
                <div className="divide-y">
                  {d.todays.map((a: any) => (
                    <Link key={a.id} href={can("appointments.view") ? `/appointments/${a.id}` : "#"} className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-surface-container-low">
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate font-title text-title-md">{a.patient_name} • {fmt12(a.slot_time)}</span>
                        <span className="truncate font-body text-body-sm text-on-surface-variant"><span className="font-mono">{a.uhid}</span> • {a.doctor_name}</span>
                      </div>
                      <div className="flex items-center gap-2"><Badge value={a.status} />{a.source==="PORTAL"&&<span className="chip bg-secondary-container text-on-secondary-container">Online</span>}</div>
                    </Link>
                  ))}
                </div>
                )}
            </div>
            )}

            <div className="flex flex-col gap-6 lg:col-span-5">
              <article className="card flex flex-col gap-3 p-5">
                <header className="flex items-center justify-between border-b pb-3">
                  <h2 className="font-title text-title-lg">Bed occupancy by ward</h2>
                  {can("beds.view") && <Link href="/beds" className="font-label text-label-md text-primary hover:underline">Bed board</Link>}
                </header>
                {d.wards.map((w: any) => {
                  const pct = w.total ? Math.round((w.occupied / w.total) * 100) : 0;
                  return (
                    <div key={w.name} className="flex flex-col gap-1">
                      <div className="flex justify-between font-body text-body-sm"><span>{w.name}</span><span className="font-mono tabular-nums">{w.occupied} / {w.total} ({pct}%)</span></div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface-container-high">
                        <div className={`h-full rounded-full ${pct >= 85 ? "bg-error" : pct >= 70 ? "bg-warning" : "bg-primary"}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </article>

              {can("billing.amounts") && (
                <article className="card overflow-hidden">
                  <header className="flex items-center justify-between border-b px-4 py-3">
                    <h2 className="font-title text-title-lg">Top pending dues</h2>
                    <Link href="/billing?status=pending" className="font-label text-label-md text-primary hover:underline">All bills</Link>
                  </header>
                  {d.dues.length === 0 ? <Empty icon="task_alt" title="No pending dues" /> : (
                    <div className="divide-y">
                      {d.dues.map((b: any) => (
                        <Link key={b.id} href={`/billing/${b.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-surface-container-low">
                          <div className="flex flex-col"><span className="font-title text-title-md">{b.patient_name}</span><span className="font-mono text-body-sm text-on-surface-variant">{b.bill_no}</span></div>
                          <span className={`font-mono text-body-lg font-medium tabular-nums ${b.payment_status === "Unpaid" ? "text-error" : "text-warning"}`}>{inr(b.balance)}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </article>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
