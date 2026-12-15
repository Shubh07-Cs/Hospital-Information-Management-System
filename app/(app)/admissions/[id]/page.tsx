"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, fieldErrors, fmtDate, fmtDateTime, inr, todayISO } from "@/lib/client";
import { Badge, ErrorBox, Field, Loading, Modal, PageHeader, Spinner, useConfirm, useToast } from "@/components/ui";
import { Guard, useCan } from "@/components/shell";

export default function AdmissionDetail() {
  const { id } = useParams<{ id: string }>();
  const can = useCan();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ diagnosis: "", summary: "", advice: "", follow_up_date: "", follow_up_notes: "", final_status: "Recovered", bed_after: "Available", override: false, override_reason: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const load = () => { setErr(""); api(`/api/admissions/${id}`).then(setD).catch((e) => setErr(e.message)); };
  useEffect(load, [id]);

  if (err) return <ErrorBox message={err} onRetry={load} />;
  if (!d) return <Loading />;
  const a = d.admission, bill = d.bill, ds = d.discharge;
  const balance = bill ? Number(bill.balance) : 0;
  const blocked = balance > 0;

  async function discharge(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (f.diagnosis.trim().length < 2) er.diagnosis = "Final diagnosis is required";
    if (f.summary.trim().length < 5) er.summary = "Discharge summary is required";
    if (f.follow_up_date && f.follow_up_date < todayISO()) er.follow_up_date = "Follow-up must be today or later";
    if (blocked && f.override && f.override_reason.trim().length < 10) er.override_reason = "Give a reason (min 10 characters)";
    setErrors(er); setFormErr("");
    if (Object.keys(er).length) return;
    if (blocked && !f.override) { setFormErr(`Outstanding balance of ${inr(balance)}. Settle the bill before discharge${can("discharge.override") ? " or use the Admin override" : ""}.`); return; }
    const ok = await confirm({
      title: blocked ? "Discharge with pending dues (override)?" : "Finalise discharge?",
      message: <>This will mark <b>{a.patient_name}</b> as discharged, finalise bill {bill?.bill_no} and set bed <b>{a.bed_number}</b> to <b>{f.bed_after}</b>.{blocked && <> The override and reason will be recorded in the audit log with {inr(balance)} outstanding.</>} This cannot be undone.</>,
      confirmLabel: blocked ? "Override & discharge" : "Discharge patient", danger: blocked,
    });
    if (!ok) return;
    setSaving(true);
    try {
      await api(`/api/admissions/${id}/discharge`, { method: "POST", body: { ...f, override: blocked && f.override } });
      setOpen(false); toast("success", `Discharged · bed ${a.bed_number} released`); load();
    } catch (e: any) { setErrors(fieldErrors(e)); setFormErr(e.message); }
    finally { setSaving(false); }
  }

  return (
    <Guard perm="admissions.view">
      <PageHeader back="/admissions" title={`${a.admission_no} · ${a.patient_name}`}
        subtitle={<span className="flex flex-wrap items-center gap-2">{a.uhid} · {a.age ?? "—"} yrs {a.gender} <Badge value={a.status} /></span>}
        actions={<>
          <Link href={`/patients/${a.patient_id}`} className="btn-secondary">Patient profile</Link>
          {bill && can("billing.view") && <Link href={`/billing/${bill.id}`} className="btn-secondary">Open bill</Link>}
          {a.status === "Admitted" && can("discharge.write") && <button className="btn-primary" onClick={() => setOpen(true)}>Initiate discharge</button>}
        </>} />

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <h2 className="mb-4 font-semibold">Admission details</h2>
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            {[
              ["Admitted on", fmtDateTime(a.admitted_at)], ["Length of stay", `${a.days} day(s)`], ["Attending doctor", a.doctor_name],
              ["Department", a.department], ["Ward", `${a.ward_name} (${inr(a.daily_rate)}/day)`], ["Bed", <span key="b" className="flex items-center gap-2">{a.bed_number} <Badge value={a.bed_status} /></span>],
            ].map(([k, v], i) => <div key={i}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}
            <div className="col-span-2 sm:col-span-3"><dt className="text-xs text-slate-500">Reason for admission</dt><dd>{a.reason}</dd></div>
          </dl>
          {ds && (
            <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-sm">
              <h3 className="mb-2 font-semibold text-emerald-800">Discharge summary</h3>
              <dl className="grid gap-2 sm:grid-cols-2">
                <div><dt className="text-xs text-slate-500">Discharged</dt><dd>{fmtDateTime(ds.discharged_at)} by {ds.discharged_by_name}</dd></div>
                <div><dt className="text-xs text-slate-500">Final status</dt><dd>{ds.final_status}</dd></div>
                <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Diagnosis</dt><dd>{ds.diagnosis}</dd></div>
                <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Summary</dt><dd className="whitespace-pre-wrap">{ds.summary}</dd></div>
                {ds.advice && <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Advice</dt><dd>{ds.advice}</dd></div>}
                {ds.follow_up_date && <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Follow-up</dt><dd>{fmtDate(ds.follow_up_date)} {ds.follow_up_notes}</dd></div>}
              </dl>
              {ds.override_used && <p className="mt-3 rounded-lg bg-amber-100 px-3 py-2 text-amber-900">⚠ Discharged via Admin override with {inr(ds.balance_at_discharge)} outstanding. Reason: {ds.override_reason}</p>}
            </div>
          )}
        </section>

        <section className="card h-fit p-5">
          <h2 className="mb-3 font-semibold">Bill summary</h2>
          {!bill ? <p className="text-sm text-slate-500">No bill.</p> : (
            <>
              <div className="mb-3 flex items-center justify-between"><span className="font-mono text-xs">{bill.bill_no}</span><Badge value={bill.payment_status} /></div>
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between"><dt>Subtotal</dt><dd>{inr(bill.subtotal)}</dd></div>
                <div className="flex justify-between"><dt>Discount</dt><dd>− {inr(bill.discount_amount)}</dd></div>
                <div className="flex justify-between"><dt>Tax</dt><dd>{inr(bill.tax_amount)}</dd></div>
                <div className="flex justify-between border-t pt-1.5 font-semibold"><dt>Grand total</dt><dd>{inr(bill.total)}</dd></div>
                <div className="flex justify-between text-emerald-700"><dt>Paid</dt><dd>{inr(bill.paid)}</dd></div>
                <div className={`flex justify-between text-base font-semibold ${balance > 0 ? "text-rose-600" : "text-emerald-700"}`}><dt>Outstanding</dt><dd>{inr(balance)}</dd></div>
              </dl>
              {can("billing.view") && <Link href={`/billing/${bill.id}`} className="btn-secondary mt-4 w-full">{a.status === "Admitted" && can("billing.write") ? "Add charges / record payment" : "View bill"}</Link>}
            </>
          )}
        </section>
      </div>

      <Modal open={open} title="Discharge patient" onClose={() => setOpen(false)} wide>
        <div className={`mb-4 rounded-lg px-4 py-3 text-sm ${blocked ? "border border-rose-200 bg-rose-50 text-rose-800" : "border border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
          <div className="flex flex-wrap justify-between gap-2"><span>Final bill {bill?.bill_no}: <b>{inr(bill?.total)}</b> · Paid {inr(bill?.paid)}</span><b>Outstanding: {inr(balance)}</b></div>
          {blocked ? <p className="mt-1">Discharge is blocked until the bill is settled. {can("billing.view") && <Link href={`/billing/${bill.id}`} className="font-medium underline">Go to bill</Link>}</p>
            : Number(bill?.total) === 0 ? <p className="mt-1 text-amber-800">The bill has no charges yet — add bed charges first.</p> : <p className="mt-1">Bill is fully settled. Discharge can be finalised.</p>}
        </div>
        <form onSubmit={discharge} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Final diagnosis" required error={errors.diagnosis}><textarea rows={2} className={`input ${errors.diagnosis ? "input-error" : ""}`} value={f.diagnosis} onChange={(e) => setF({ ...f, diagnosis: e.target.value })} /></Field>
            <Field label="Condition at discharge"><select className="input" value={f.final_status} onChange={(e) => setF({ ...f, final_status: e.target.value })}>
              {["Recovered", "Improved", "Referred", "LAMA", "Deceased"].map((s) => <option key={s}>{s}</option>)}</select></Field>
            <div className="sm:col-span-2"><Field label="Discharge summary" required error={errors.summary}><textarea rows={3} className={`input ${errors.summary ? "input-error" : ""}`} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></Field></div>
            <div className="sm:col-span-2"><Field label="Advice on discharge"><textarea rows={2} className="input" value={f.advice} onChange={(e) => setF({ ...f, advice: e.target.value })} /></Field></div>
            <Field label="Follow-up date" error={errors.follow_up_date}><input type="date" min={todayISO()} className="input" value={f.follow_up_date} onChange={(e) => setF({ ...f, follow_up_date: e.target.value })} /></Field>
            <Field label="Follow-up notes"><input className="input" value={f.follow_up_notes} onChange={(e) => setF({ ...f, follow_up_notes: e.target.value })} /></Field>
            <Field label="Release bed to" hint="Bed becomes allocatable when Available"><select className="input" value={f.bed_after} onChange={(e) => setF({ ...f, bed_after: e.target.value })}><option>Available</option><option>Cleaning</option></select></Field>
          </div>
          {blocked && can("discharge.override") && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
              <label className="flex items-center gap-2 text-sm font-medium text-amber-900"><input type="checkbox" checked={f.override} onChange={(e) => setF({ ...f, override: e.target.checked })} /> Admin override: discharge with pending dues (audited)</label>
              {f.override && <div className="mt-3"><Field label="Override reason" required error={errors.override_reason}><textarea rows={2} className={`input ${errors.override_reason ? "input-error" : ""}`} value={f.override_reason} onChange={(e) => setF({ ...f, override_reason: e.target.value })} placeholder="e.g. Insurance claim approved, settlement pending from TPA" /></Field></div>}
            </div>
          )}
          {formErr && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formErr}</p>}
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button className={blocked && f.override ? "btn-danger" : "btn-primary"} disabled={saving}>{saving && <Spinner />}{blocked && f.override ? "Override & discharge" : "Finalise discharge"}</button></div>
        </form>
      </Modal>
      {dialog}
    </Guard>
  );
}
