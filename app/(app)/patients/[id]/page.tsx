"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, fmtDate, fmtDateTime, inr } from "@/lib/client";
import { Badge, Empty, ErrorBox, Loading, Modal, PageHeader, useToast, useConfirm } from "@/components/ui";
import { PatientForm } from "@/components/patient-form";
import { Guard, useCan } from "@/components/shell";

export default function PatientProfile() {
  const { id } = useParams<{ id: string }>();
  const isNew = useSearchParams().get("new");
  const router = useRouter();
  const can = useCan();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [d, setD] = useState<any>(null);
  const [portal, setPortal] = useState<any>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("appointments");
  const [edit, setEdit] = useState(false);
  const load = () => {
    setErr("");
    Promise.all([
      api(`/api/patients/${id}`),
      can("patients.write") ? api(`/api/patients/${id}/portal`) : Promise.resolve({ account: null }),
    ]).then(([pd, pa]) => { setD(pd); setPortal(pa.account); }).catch((e) => setErr(e.message));
  };
  useEffect(load, [id]);
  const tabs: [string, string][] = d ? ([
    ["appointments", `Appointments (${d.appointments?.length ?? 0})`],
    ["consultations", `Consultations (${d.consultations?.length ?? 0})`],
    ["admissions", `Admissions (${d.admissions?.length ?? 0})`],
    ["bills", `Billing (${d.bills?.length ?? 0})`],
    ["discharges", `Discharges (${d.discharges?.length ?? 0})`],
  ] as [string, string][]).filter(([key]) => Array.isArray(d[key])) : [];
  useEffect(() => {
    if (d && !Array.isArray(d[tab])) setTab(tabs[0]?.[0] || "");
  }, [d, tab]);

  async function portalAction(action: "disable" | "enable" | "unlock" | "reset_password") {
    const destructive = action !== "unlock";
    if (destructive && !(await confirm({ title: action === "reset_password" ? "Reset portal password?" : `${action === "disable" ? "Disable" : "Enable"} portal access?`, message: action === "reset_password" ? "A temporary password will be shown once to staff." : `The patient's portal access will be ${action === "disable" ? "disabled" : "enabled"} immediately.`, confirmLabel: action === "reset_password" ? "Reset password" : action === "disable" ? "Disable" : "Enable", danger: action === "disable" }))) return;
    try {
      const r = await api(`/api/patients/${id}/portal`, { method: "PATCH", body: { action } });
      if (r.tempPassword) await confirm({ title: "Temporary password", message: <span className="font-mono text-headline-md">{r.tempPassword}</span>, confirmLabel: "I have saved it" });
      toast("success", "Portal account updated");
      load();
    } catch (e: any) { toast("error", e.message); }
  }

  async function newBill() {
    try { const r = await api("/api/bills", { method: "POST", body: { patient_id: Number(id) } }); router.push(`/billing/${r.bill.id}`); }
    catch (e: any) { toast("error", e.message); }
  }

  if (err) return <ErrorBox message={err} onRetry={load} />;
  if (!d) return <Loading />;
  const p = d.patient;
  const active = (d.admissions || []).find((a: any) => a.status === "Admitted");
  const hasBillAmounts = can("billing.amounts");
  return (
    <Guard perm="patients.view">
      <PageHeader back="/patients" title={p.full_name}
        subtitle={<span className="flex flex-wrap items-center gap-2"><span className="rounded-sm bg-primary px-2 py-0.5 font-mono text-body-sm text-on-primary">{p.uhid}</span>
          {active && <Badge value="Admitted" />}</span>}
        actions={<>
          {can("patients.write") && <button className="btn-secondary" onClick={() => setEdit(true)}>Edit details</button>}
          {can("appointments.write") && <Link className="btn-secondary" href={`/appointments?book=1&patient=${p.id}`}>Book appointment</Link>}
          {can("admissions.write") && !active && <Link className="btn-primary" href={`/admissions?admit=1&patient=${p.id}`}>Admit (IPD)</Link>}
          {active && <Link className="btn-primary" href={`/admissions/${active.id}`}>Open admission</Link>}
          {can("billing.write") && <button className="btn-secondary" onClick={newBill}>New bill</button>}
        </>} />
      {isNew && <div className="mb-4 rounded border border-success/30 bg-success-container/40 px-4 py-3 text-sm text-on-success-container">Patient registered successfully with UHID <b className="font-mono">{p.uhid}</b>.</div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-5">
          <h2 className="mb-4 font-title text-title-lg">Demographics</h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {[
              ["Age", p.age != null ? `${p.age} years` : "—"], ["Gender", p.gender], ["Date of birth", fmtDate(p.dob)], ["Blood group", p.blood_group || "—"],
                ...(Object.prototype.hasOwnProperty.call(p, "phone") ? [["Phone", p.phone]] : []),
                ...(Object.prototype.hasOwnProperty.call(p, "email") ? [["Email", p.email || "—"]] : []),
              ].map(([k, v]) => <div key={k}><dt className="text-xs text-on-surface-variant">{k}</dt><dd className="font-medium">{v}</dd></div>)}
              {Object.prototype.hasOwnProperty.call(p, "address") && <div className="col-span-2"><dt className="text-xs text-on-surface-variant">Address</dt><dd className="font-medium">{p.address}</dd></div>}
              {Object.prototype.hasOwnProperty.call(p, "emergency_contact_name") && <div className="col-span-2 rounded bg-warning-container/50 p-3"><dt className="text-xs text-warning">Emergency contact</dt><dd className="font-medium">{p.emergency_contact_name} · {p.emergency_contact_phone}</dd></div>}
              {p.created_at && <div className="col-span-2 text-xs text-outline">Registered {fmtDateTime(p.created_at)}</div>}
          </dl>
        </section>

        {can("patients.write") && portal !== null && (
          <section className="card p-5">
            <h2 className="mb-3 font-title text-title-lg">Portal account</h2>
            {!portal ? (
              <p className="font-body text-body-sm text-on-surface-variant">No account</p>
            ) : (
              <>
                <div className="flex flex-col gap-1 text-body-sm"><Badge value={portal.active ? (portal.locked ? "Locked" : "Active") : "Disabled"} /><span>{portal.email}</span><span className="text-on-surface-variant">Last login: {portal.lastLoginAt ? fmtDateTime(portal.lastLoginAt) : "Never"}</span></div>
                {can("patients.write") && <div className="mt-4 flex flex-wrap gap-2">
                  <button className={portal.active ? "btn-danger btn-sm" : "btn-secondary btn-sm"} onClick={() => portalAction(portal.active ? "disable" : "enable")}>{portal.active ? "Disable" : "Enable"}</button>
                  {portal.locked && <button className="btn-secondary btn-sm" onClick={() => portalAction("unlock")}>Unlock</button>}
                  <button className="btn-secondary btn-sm" onClick={() => portalAction("reset_password")}>Reset password</button>
                </div>}
              </>
            )}
            {dialog}
          </section>
        )}

        <section className="card lg:col-span-2">
          <div className="flex gap-1 overflow-x-auto border-b px-2" role="tablist">
            {tabs.map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`whitespace-nowrap border-b-2 px-3 py-3 font-label text-label-lg ${tab === k ? "border-primary text-primary" : "border-transparent text-on-surface-variant hover:text-on-surface"}`}>{l}</button>
            ))}
          </div>
          <div className="overflow-x-auto">
            {tab === "appointments" && Array.isArray(d.appointments) && (d.appointments.length === 0 ? <Empty title="No appointments" /> :
              <table className="min-w-full divide-y"><thead className="bg-surface-container-low"><tr><th className="th">Date</th><th className="th">Doctor</th><th className="th">Reason</th><th className="th">Status</th><th className="th" /></tr></thead>
                <tbody className="divide-y">{d.appointments.map((a: any) => (
                  <tr key={a.id}><td className="td">{fmtDate(a.appointment_date)} <span className="text-outline">{a.slot_time.slice(0, 5)}</span></td><td className="td">{a.doctor_name}<div className="text-xs text-on-surface-variant">{a.department}</div></td>
                    <td className="td">{a.reason || "—"}</td><td className="td"><Badge value={a.status} /></td>
                    <td className="td text-right">{can("appointments.view") && <Link className="btn-ghost btn-sm" href={`/appointments/${a.id}`}>Open</Link>}</td></tr>))}</tbody></table>)}
            {tab === "consultations" && Array.isArray(d.consultations) && (d.consultations.length === 0 ? <Empty title="No consultations" /> :
              <table className="min-w-full divide-y"><thead className="bg-surface-container-low"><tr><th className="th">Date</th><th className="th">Doctor</th>{d.consultations.some((c: any) => Object.prototype.hasOwnProperty.call(c, "diagnosis")) && <th className="th">Diagnosis</th>}<th className="th" /></tr></thead>
                <tbody className="divide-y">{d.consultations.map((c: any) => (
                  <tr key={c.id}><td className="td">{fmtDateTime(c.created_at)}</td><td className="td">{c.doctor_name}</td>{Object.prototype.hasOwnProperty.call(c, "diagnosis") && <td className="td">{c.diagnosis || "—"}</td>}
                    <td className="td text-right">{can("appointments.view") && <Link className="btn-ghost btn-sm" href={`/appointments/${c.appointment_id}`}>Open</Link>}</td></tr>))}</tbody></table>)}
            {tab === "admissions" && Array.isArray(d.admissions) && (d.admissions.length === 0 ? <Empty title="No admissions" /> :
              <table className="min-w-full divide-y"><thead className="bg-surface-container-low"><tr><th className="th">IPD No.</th><th className="th">Admitted</th><th className="th">Bed</th><th className="th">Doctor</th><th className="th">Status</th><th className="th" /></tr></thead>
                <tbody className="divide-y">{d.admissions.map((a: any) => (
                  <tr key={a.id}><td className="td font-mono text-xs">{a.admission_no}</td><td className="td">{fmtDateTime(a.admitted_at)}</td><td className="td">{a.ward_name} / {a.bed_number}</td>
                    <td className="td">{a.doctor_name}</td><td className="td"><Badge value={a.status} /></td>
                    <td className="td text-right">{can("admissions.view") && <Link className="btn-ghost btn-sm" href={`/admissions/${a.id}`}>Open</Link>}</td></tr>))}</tbody></table>)}
            {tab === "bills" && Array.isArray(d.bills) && (d.bills.length === 0 ? <Empty title="No bills" /> :
              <table className="min-w-full divide-y"><thead className="bg-surface-container-low"><tr><th className="th">Bill</th><th className="th">Date</th><th className="th">Type</th>{hasBillAmounts && <><th className="th text-right">Total</th><th className="th text-right">Balance</th><th className="th">Status</th></>}<th className="th" /></tr></thead>
                <tbody className="divide-y">{d.bills.map((b: any) => (
                  <tr key={b.id}><td className="td font-mono text-xs">{b.bill_no}</td><td className="td">{fmtDate(b.created_at)}</td><td className="td">{b.admission_no ? "IPD" : "OPD"}</td>
                    {hasBillAmounts && <><td className="td text-right">{inr(b.total)}</td><td className="td text-right font-medium">{inr(b.balance)}</td><td className="td"><Badge value={b.payment_status} /></td></>}
                    <td className="td text-right">{can("billing.view") && <Link className="btn-ghost btn-sm" href={`/billing/${b.id}`}>Open</Link>}</td></tr>))}</tbody></table>)}
            {tab === "discharges" && Array.isArray(d.discharges) && (d.discharges.length === 0 ? <Empty title="No discharges" /> :
              <ul className="divide-y">{d.discharges.map((x: any) => (
                <li key={x.id} className="p-4 text-sm">
                  <div className="flex justify-between"><span className="font-medium">{x.admission_no}{x.final_status && ` · ${x.final_status}`}</span><span className="text-on-surface-variant">{x.discharged_at && fmtDateTime(x.discharged_at)}</span></div>
                  {Object.prototype.hasOwnProperty.call(x, "diagnosis") && <p className="mt-1"><span className="text-on-surface-variant">Diagnosis:</span> {x.diagnosis}</p>}
                  {Object.prototype.hasOwnProperty.call(x, "summary") && <p className="text-on-surface-variant">{x.summary}</p>}
                  {x.follow_up_date && <p className="mt-1 text-primary">Follow-up: {fmtDate(x.follow_up_date)} {x.follow_up_notes && `— ${x.follow_up_notes}`}</p>}
                  {Object.prototype.hasOwnProperty.call(x, "balance_at_discharge") && <p className="mt-1">Balance at discharge: {inr(x.balance_at_discharge)}{x.override_used ? " · Admin override" : ""}</p>}
                </li>))}</ul>)}
          </div>
        </section>
      </div>

      <Modal open={edit} title="Edit patient" onClose={() => setEdit(false)} wide>
        <PatientForm id={p.id} initial={p} onCancel={() => setEdit(false)} onSaved={() => { setEdit(false); toast("success", "Patient updated"); load(); }} />
      </Modal>
    </Guard>
  );
}
