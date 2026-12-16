"use client";
import Link from "next/link";
import { useEffect,useState } from "react";
import { portalApi } from "@/lib/portal-client";
import { inr,fmtDate,fmtDateTime } from "@/lib/client";
import { PageHeader,Loading,ErrorBox,Empty,StatCard,Badge,Icon } from "@/components/ui";

export default function PortalHome(){
  const [d,setD]=useState<any>(null);const [err,setErr]=useState("");
  const load=()=>{setErr("");portalApi("/api/portal/home").then(setD).catch(e=>setErr(e.message));};useEffect(load,[]);
  return <>{<PageHeader title="Home" subtitle="Your care overview"/>}{err?<ErrorBox message={err} onRetry={load}/>:!d?<Loading/>:
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div className="card p-5 sm:col-span-2"><div className="flex items-center justify-between"><h2 className="font-title text-title-lg">Next appointment</h2><Icon name="calendar_month" className="text-primary"/></div>{d.nextAppointment?<div className="mt-3"><div className="font-headline text-title-lg">{fmtDate(d.nextAppointment.appointment_date)} • {d.nextAppointment.slot_time}</div><p className="text-body-md text-on-surface-variant">{d.nextAppointment.doctor_name} • {d.nextAppointment.department}</p><div className="mt-3 flex gap-2"><Badge value={d.nextAppointment.status}/><Link href={`/portal/appointments/${d.nextAppointment.id}`} className="btn-ghost btn-sm">View</Link></div></div>:<Empty title="No upcoming appointment" action={<Link href="/portal/appointments/book" className="btn-primary">Book appointment</Link>} icon="event_busy"/>}</div>
      <StatCard label="Outstanding balance" value={inr(d.outstanding.total)} sub={`${d.outstanding.billCount} bill(s)`} icon="account_balance_wallet" href="/portal/bills"/>
      <div className="card p-5"><h2 className="font-title text-title-lg">Current admission</h2>{d.activeAdmission?<div className="mt-3"><Badge value="Admitted"/><p className="mt-2">{d.activeAdmission.ward_name} • Bed {d.activeAdmission.bed_number}</p><p className="text-body-sm text-on-surface-variant">{d.activeAdmission.doctor_name}<br/>Since {fmtDateTime(d.activeAdmission.admitted_at)}</p></div>:<Empty title="Not currently admitted" icon="bed"/>}</div>
      <div className="card p-5 sm:col-span-2"><h2 className="mb-3 font-title text-title-lg">Quick actions</h2><div className="grid grid-cols-2 gap-2 sm:grid-cols-3"><Link href="/portal/appointments/book" className="btn-secondary justify-center"><Icon name="event_available" size={18}/>Book</Link><Link href="/portal/bills" className="btn-secondary justify-center"><Icon name="receipt_long" size={18}/>Bills</Link><Link href="/portal/prescriptions" className="btn-secondary justify-center"><Icon name="medication" size={18}/>Prescriptions</Link></div></div>
    </div>}</>
}
