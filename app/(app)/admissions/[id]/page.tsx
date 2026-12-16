"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, fieldErrors, fmtDate, fmtDateTime, inr, todayISO } from "@/lib/client";
import { Badge, ErrorBox, Field, Loading, Modal, PageHeader, Spinner, useConfirm, useToast } from "@/components/ui";
import { Guard, useCan, useUser } from "@/components/shell";

export default function AdmissionDetail() {
  const { id } = useParams<{ id: string }>();
  const can = useCan();
  const user = useUser();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ diagnosis: "", summary: "", advice: "", follow_up_date: "", follow_up_notes: "", final_status: "Recovered", bed_after: "Available", override: false, override_reason: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const load = () => {
    setErr("");
    api(`/api/admissions/${id}`).then((data) => {
      setD(data);
      if (data.draft && data.draft.exists !== false) setF((current) => ({ ...current, ...data.draft }));
    }).catch((e) => setErr(e.message));
  };
  useEffect(load, [id]);

  if (err) return <ErrorBox message={err} onRetry={load} />;
  if (!d) return <Loading />;
  const a = d.admission, bill = d.bill, ds = d.discharge;
  const balance = bill ? Number(bill.balance) : 0;
  const blocked = bill ? balance > 0 || Number(bill.total) <= 0 : user.role === "RECEPTION" || (!!d.billSummary && (!d.billSummary.exists || !d.billSummary.has_charges || !d.billSummary.settled));

  async function saveDraft(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (f.diagnosis.trim().length < 2) er.diagnosis = "Final diagnosis is required";
    if (f.summary.trim().length < 5) er.summary = "Discharge summary is required";
    if (f.follow_up_date && f.follow_up_date < todayISO()) er.follow_up_date = "Follow-up must be today or later";
    setErrors(er); setFormErr("");
    if (Object.keys(er).length) return;
    setSaving(true);
    try {
      await api(`/api/admissions/${id}/discharge-summary`, { method: "PUT", body: {
        diagnosis: f.diagnosis, summary: f.summary, advice: f.advice,
        follow_up_date: f.follow_up_date, follow_up_notes: f.follow_up_notes, final_status: f.final_status,
      } });
      toast("success", "Discharge summary saved");
      load();
    } catch (e: any) { setErrors(fieldErrors(e)); setFormErr(e.message); }
    finally { setSaving(false); }
  }

  async function discharge(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (blocked && f.override && f.override_reason.trim().length < 10) er.override_reason = "Give a reason (min 10 characters)";
    setErrors(er); setFormErr("");
    if (Object.keys(er).length) return;
    if (!d.draft?.exists) { setFormErr("A doctor must save the discharge summary before finalisation."); return; }
    if (bill && Number(bill.total) <= 0) { setFormErr("The bill has no charges. Add bed and other charges before discharge."); return; }
    if (blocked && !f.override) { setFormErr(bill ? `Outstanding balance of ${inr(balance)}. Settle the bill before discharge${can("discharge.override") ? " or use the Admin override" : ""}.` : "The bill must be settled and have charges before discharge."); return; }
    const ok = await confirm({
      title: blocked ? "Discharge with pending dues (override)?" : "Finalise discharge?",
      message: <>This will mark <b>{a.patient_name}</b> as discharged and set bed <b>{a.bed_number}</b> to <b>{f.bed_after}</b>.{blocked && bill && <> The override and reason will be recorded in the audit log with {inr(balance)} outstanding.</>} This cannot be undone.</>,
      confirmLabel: blocked ? "Override & discharge" : "Discharge patient", danger: blocked,
    });
    if (!ok) return;
    setSaving(true);
    try {
      await api(`/api/admissions/${id}/discharge`, { method: "POST", body: { bed_after: f.bed_after, ...(user.role === "ADMIN" ? { override: blocked && f.override, override_reason: f.override_reason } : {}) } });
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
          {a.status === "Admitted" && (user.role === "ADMIN" || user.role === "RECEPTION") && can("discharge.write") && <button className="btn-primary" disabled={!d.draft?.exists} onClick={() => setOpen(true)}>Finalise discharge</button>}
        </>} />

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <h2 className="mb-4 font-title text-title-lg">Admission details</h2>
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            {[
              ["Admitted on", fmtDateTime(a.admitted_at)], ["Length of stay", `${a.days} day(s)`], ["Attending doctor", a.doctor_name],
              ["Department", a.department], ["Ward", a.daily_rate == null ? a.ward_name : `${a.ward_name} (${inr(a.daily_rate)}/day)`], ["Bed", <span key="b" className="flex items-center gap-2">{a.bed_number} <Badge value={a.bed_status} /></span>],
            ].map(([k, v], i) => <div key={i}><dt className="text-xs text-on-surface-variant">{k}</dt><dd className="font-medium">{v}</dd></div>)}
            {Object.prototype.hasOwnProperty.call(a, "reason") && <div className="col-span-2 sm:col-span-3"><dt className="text-xs text-on-surface-variant">Reason for admission</dt><dd>{a.reason}</dd></div>}
          </dl>
          {ds && (
            <div className="mt-6 rounded-md border border-success/30 bg-success-container/30 p-4 text-sm">
              <h3 className="mb-2 font-title text-title-md text-on-success-container">Discharge summary</h3>
              <dl className="grid gap-2 sm:grid-cols-2">
                {ds.discharged_at && <div><dt className="text-xs text-on-surface-variant">Discharged</dt><dd>{fmtDateTime(ds.discharged_at)}{ds.discharged_by_name && ` by ${ds.discharged_by_name}`}</dd></div>}
                {ds.final_status && <div><dt className="text-xs text-on-surface-variant">Final status</dt><dd>{ds.final_status}</dd></div>}
                {Object.prototype.hasOwnProperty.call(ds, "diagnosis") && <div className="sm:col-span-2"><dt className="text-xs text-on-surface-variant">Diagnosis</dt><dd>{ds.diagnosis}</dd></div>}
                {Object.prototype.hasOwnProperty.call(ds, "summary") && <div className="sm:col-span-2"><dt className="text-xs text-on-surface-variant">Summary</dt><dd className="whitespace-pre-wrap">{ds.summary}</dd></div>}
                {ds.advice && <div className="sm:col-span-2"><dt className="text-xs text-on-surface-variant">Advice</dt><dd>{ds.advice}</dd></div>}
                {ds.follow_up_date && <div className="sm:col-span-2"><dt className="text-xs text-on-surface-variant">Follow-up</dt><dd>{fmtDate(ds.follow_up_date)} {ds.follow_up_notes}</dd></div>}
              </dl>
              {ds.override_used && <p className="mt-3 rounded bg-warning-container px-3 py-2 text-on-warning-container">Discharged via Admin override with {inr(ds.balance_at_discharge)} outstanding. Reason: {ds.override_reason}</p>}
            </div>
          )}
        </section>

        {can("billing.view") && bill && <section className="card h-fit p-5">
          <h2 className="mb-3 font-title text-title-lg">Bill summary</h2>
          {!bill ? <p className="text-sm text-on-surface-variant">No bill.</p> : (
            <>
              <div className="mb-3 flex items-center justify-between"><span className="font-mono text-xs">{bill.bill_no}</span><Badge value={bill.payment_status} /></div>
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between"><dt>Subtotal</dt><dd>{inr(bill.subtotal)}</dd></div>
                <div className="flex justify-between"><dt>Discount</dt><dd>− {inr(bill.discount_amount)}</dd></div>
                <div className="flex justify-between"><dt>Tax</dt><dd>{inr(bill.tax_amount)}</dd></div>
                <div className="flex justify-between border-t pt-1.5 font-semibold"><dt>Grand total</dt><dd>{inr(bill.total)}</dd></div>
                <div className="flex justify-between text-success"><dt>Paid</dt><dd>{inr(bill.paid)}</dd></div>
                <div className={`flex justify-between text-base font-semibold ${balance > 0 ? "text-error" : "text-success"}`}><dt>Outstanding</dt><dd>{inr(balance)}</dd></div>
              </dl>
              {can("billing.view") && <Link href={`/billing/${bill.id}`} className="btn-secondary mt-4 w-full">{a.status === "Admitted" && can("billing.write") ? "Add charges / record payment" : "View bill"}</Link>}
            </>
          )}
        </section>}
      </div>

      {can("discharge.clinical") && a.status === "Admitted" && <section className="card mt-6 p-5">
        <h2 className="mb-1 font-title text-title-lg">Clinical discharge summary</h2>
        <p className="mb-4 text-sm text-on-surface-variant">Save the clinical summary as a draft. Reception or Admin can finalise the discharge afterward.</p>
        <form onSubmit={saveDraft} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Final diagnosis" required error={errors.diagnosis}><textarea rows={2} className={`input ${errors.diagnosis ? "input-error" : ""}`} value={f.diagnosis} onChange={(e) => setF({ ...f, diagnosis: e.target.value })} /></Field>
            <Field label="Condition at discharge"><select className="input" value={f.final_status} onChange={(e) => setF({ ...f, final_status: e.target.value })}>
              {["Recovered", "Improved", "Referred", "LAMA", "Deceased"].map((s) => <option key={s}>{s}</option>)}</select></Field>
            <div className="sm:col-span-2"><Field label="Discharge summary" required error={errors.summary}><textarea rows={3} className={`input ${errors.summary ? "input-error" : ""}`} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></Field></div>
            <div className="sm:col-span-2"><Field label="Advice on discharge"><textarea rows={2} className="input" value={f.advice} onChange={(e) => setF({ ...f, advice: e.target.value })} /></Field></div>
            <Field label="Follow-up date" error={errors.follow_up_date}><input type="date" min={todayISO()} className="input" value={f.follow_up_date || ""} onChange={(e) => setF({ ...f, follow_up_date: e.target.value })} /></Field>
            <Field label="Follow-up notes"><input className="input" value={f.follow_up_notes || ""} onChange={(e) => setF({ ...f, follow_up_notes: e.target.value })} /></Field>
          </div>
          {formErr && <p role="alert" className="rounded bg-error-container/60 px-3 py-2 text-sm text-on-error-container">{formErr}</p>}
          <div className="flex justify-end"><button className="btn-primary" disabled={saving}>{saving && <Spinner />}Save draft</button></div>
        </form>
      </section>}

      {user.role === "RECEPTION" && d.draft && <section className="card mt-6 p-5">
        <h2 className="font-title text-title-lg">Discharge draft</h2>
        {!d.draft.exists ? <p className="mt-2 text-sm text-on-surface-variant">The doctor has not saved a discharge summary yet.</p> : (
          <p className="mt-2 text-sm text-on-surface-variant">Clinical summary saved by {d.draft.written_by_name || "doctor"} · Status: {d.draft.final_status || "—"}{d.draft.follow_up_date && ` · Follow-up ${fmtDate(d.draft.follow_up_date)}`}</p>
        )}
      </section>}

      <Modal open={open} title="Discharge patient" onClose={() => setOpen(false)} wide>
        <div className={`mb-4 rounded px-4 py-3 text-sm ${blocked ? "border border-error/30 bg-error-container/60 text-on-error-container" : "border border-success/30 bg-success-container/40 text-on-success-container"}`}>
          {bill ? <><div className="flex flex-wrap justify-between gap-2"><span>Final bill {bill.bill_no}: <b>{inr(bill.total)}</b> · Paid {inr(bill.paid)}</span><b>Outstanding: {inr(balance)}</b></div>
            {Number(bill.total) <= 0 ? <p className="mt-1 text-on-warning-container">The bill has no charges yet — add bed charges first.</p>
              : blocked ? <p className="mt-1">Discharge is blocked until the bill is settled. {can("billing.view") && <Link href={`/billing/${bill.id}`} className="font-medium underline">Go to bill</Link>}</p>
                : <p className="mt-1">Bill is fully settled. Discharge can be finalised.</p>}</>
            : <p>{blocked ? "The bill must have charges and be fully settled before discharge." : "Bill is settled. Discharge can be finalised."}</p>}
        </div>
        <form onSubmit={discharge} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Release bed to" hint="Bed becomes allocatable when Available"><select className="input" value={f.bed_after} onChange={(e) => setF({ ...f, bed_after: e.target.value })}><option>Available</option><option>Cleaning</option></select></Field>
          </div>
          {balance > 0 && can("discharge.override") && (
            <div className="rounded border border-warning/40 bg-warning-container/50 p-4">
              <label className="flex items-center gap-2 text-sm font-medium text-on-warning-container"><input type="checkbox" checked={f.override} onChange={(e) => setF({ ...f, override: e.target.checked })} /> Admin override: discharge with pending dues (audited)</label>
              {f.override && <div className="mt-3"><Field label="Override reason" required error={errors.override_reason}><textarea rows={2} className={`input ${errors.override_reason ? "input-error" : ""}`} value={f.override_reason} onChange={(e) => setF({ ...f, override_reason: e.target.value })} placeholder="e.g. Insurance claim approved, settlement pending from TPA" /></Field></div>}
            </div>
          )}
          {formErr && <p role="alert" className="rounded bg-error-container/60 px-3 py-2 text-sm text-on-error-container">{formErr}</p>}
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button className={blocked && f.override ? "btn-danger" : "btn-primary"} disabled={saving}>{saving && <Spinner />}{blocked && f.override ? "Override & discharge" : "Finalise discharge"}</button></div>
        </form>
      </Modal>
      {dialog}
    </Guard>
  );
}
