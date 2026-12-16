"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, fieldErrors, fmtDate, fmtDateTime } from "@/lib/client";
import { Badge, ErrorBox, Field, Loading, PageHeader, Spinner, useConfirm, useToast, Icon } from "@/components/ui";
import { Guard, useCan, useUser } from "@/components/shell";

type Rx = { medicine: string; dosage: string; frequency: string; duration: string; instructions: string };
const blankRx = (): Rx => ({ medicine: "", dosage: "", frequency: "", duration: "", instructions: "" });

export default function Consultation() {
  const { id } = useParams<{ id: string }>();
  const can = useCan();
  const user = useUser();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [a, setA] = useState<any>(null);
  const [c, setC] = useState({ symptoms: "", diagnosis: "", notes: "", advice: "" });
  const [rx, setRx] = useState<Rx[]>([]);
  const [meta, setMeta] = useState<any>(null);
  const [err, setErr] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<"" | "save" | "complete">("");
  const [billId, setBillId] = useState<number | null>(null);

  const load = async () => {
    setErr("");
    try {
      const [ap, co] = await Promise.all([api(`/api/appointments/${id}`), api(`/api/appointments/${id}/consultation`)]);
      setA(ap.appointment);
      if (co.consultation) {
        setMeta(co.consultation);
        setC({ symptoms: co.consultation.symptoms || "", diagnosis: co.consultation.diagnosis || "", notes: co.consultation.notes || "", advice: co.consultation.advice || "" });
        setRx(co.prescription.map((p: any) => ({ medicine: p.medicine, dosage: p.dosage || "", frequency: p.frequency || "", duration: p.duration || "", instructions: p.instructions || "" })));
      }
    } catch (e: any) { setErr(e.message); }
  };
  useEffect(() => { load(); }, [id]);

  const editable = can("consultation.write") && a && a.status !== "Cancelled";
  const completed = a?.status === "Completed";

  async function save(complete: boolean) {
    const er: Record<string, string> = {};
    if (complete && !c.diagnosis.trim()) er.diagnosis = "Diagnosis is required to complete the visit";
    rx.forEach((r, i) => { if (!r.medicine.trim() && (r.dosage || r.frequency || r.duration)) er[`rx${i}`] = "Medicine name required"; });
    setErrors(er);
    if (Object.keys(er).length) return;
    if (complete && !(await confirm({ title: "Complete visit?", message: "This marks the appointment as Completed and generates the OPD consultation bill.", confirmLabel: "Complete visit" }))) return;
    setSaving(complete ? "complete" : "save");
    try {
      const r = await api(`/api/appointments/${id}/consultation`, { method: "PUT", body: { ...c, prescription: rx.filter((x) => x.medicine.trim()), complete } });
      if (r.billId) setBillId(r.billId);
      toast("success", complete ? "Visit completed" : "Consultation saved");
      await load();
    } catch (e: any) { setErrors(fieldErrors(e)); toast("error", e.message); }
    finally { setSaving(""); }
  }

  async function checkIn() {
    try { await api(`/api/appointments/${id}`, { method: "PATCH", body: { status: "Checked-in" } }); toast("success", "Patient checked in"); load(); }
    catch (e: any) { toast("error", e.message); }
  }

  if (err) return <ErrorBox message={err} onRetry={load} />;
  if (!a) return <Loading />;
  const set = (k: keyof typeof c) => (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => setC({ ...c, [k]: e.target.value });

  return (
    <Guard perm="appointments.view">
      <PageHeader back="/appointments" title={`Consultation · ${a.patient_name}`}
        subtitle={<span className="flex flex-wrap items-center gap-2">{a.uhid} · {fmtDate(a.appointment_date)} {a.slot_time} · {a.doctor_name} ({a.department}) <Badge value={a.status} /></span>}
        actions={<>
          {["Booked", "Confirmed"].includes(a.status) && (can("appointments.write") || can("consultation.write")) && <button className="btn-secondary" onClick={checkIn}>Check in</button>}
          <Link className="btn-secondary" href={`/patients/${a.patient_id}`}>Patient profile</Link>
          {completed && can("admissions.write") && <Link className="btn-primary" href={`/admissions?admit=1&patient=${a.patient_id}&doctor=${a.doctor_id}`}>Admit patient (IPD)</Link>}
        </>} />

      {billId && <div className="mb-4 rounded border border-success/30 bg-success-container/40 px-4 py-3 text-sm text-on-success-container">Visit completed. OPD bill generated — {can("billing.view") ? <Link className="font-medium underline" href={`/billing/${billId}`}>view bill</Link> : "sent to billing"}.</div>}
      {a.status === "Cancelled" && <div className="mb-4 rounded bg-surface-container px-4 py-3 text-sm text-on-surface-variant">This appointment was cancelled.</div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <aside className="card h-fit p-5 text-sm">
          <h2 className="mb-3 font-title text-title-lg">Patient</h2>
          <p className="font-medium">{a.patient_name}</p>
          <p className="text-on-surface-variant">{a.age ?? "—"} yrs · {a.gender} · Blood {a.blood_group || "—"}</p>
          <p className="text-on-surface-variant">{a.phone}</p>
          <h3 className="mb-1 mt-4 text-xs font-title text-title-md uppercase text-on-surface-variant">Reason for visit</h3>
          <p>{a.reason || "—"}</p>
          {meta && <p className="mt-4 text-xs text-outline">Last updated {fmtDateTime(meta.updated_at)}</p>}
        </aside>

        <section className="card p-5 lg:col-span-2">
          <fieldset disabled={!editable} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Symptoms / complaints"><textarea rows={3} className="input" value={c.symptoms} onChange={set("symptoms")} /></Field>
              {["ADMIN", "DOCTOR", "NURSE"].includes(user.role) && <Field label="Diagnosis" required error={errors.diagnosis}><textarea rows={3} className={`input ${errors.diagnosis ? "input-error" : ""}`} value={c.diagnosis} onChange={set("diagnosis")} /></Field>}
              {can("clinical.notes") && <Field label="Clinical notes"><textarea rows={3} className="input" value={c.notes} onChange={set("notes")} /></Field>}
              <Field label="Advice"><textarea rows={3} className="input" value={c.advice} onChange={set("advice")} /></Field>
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between"><span className="label mb-0">Prescription</span>
                {editable && <button type="button" className="btn-secondary btn-sm" onClick={() => setRx([...rx, blankRx()])}><Icon name="add" size={18} />Add medicine</button>}</div>
              {rx.length === 0 ? <p className="rounded border border-dashed p-4 text-center text-sm text-outline">No medicines added</p> : (
                <div className="space-y-2">
                  {rx.map((r, i) => (
                    <div key={i} className="grid grid-cols-2 gap-2 rounded border p-2 sm:grid-cols-12">
                      <input className={`input sm:col-span-4 ${errors[`rx${i}`] ? "input-error" : ""}`} placeholder="Medicine *" aria-label="Medicine" value={r.medicine} onChange={(e) => setRx(rx.map((x, j) => j === i ? { ...x, medicine: e.target.value } : x))} />
                      <input className="input sm:col-span-2" placeholder="Dosage" aria-label="Dosage" value={r.dosage} onChange={(e) => setRx(rx.map((x, j) => j === i ? { ...x, dosage: e.target.value } : x))} />
                      <input className="input sm:col-span-2" placeholder="Frequency" aria-label="Frequency" value={r.frequency} onChange={(e) => setRx(rx.map((x, j) => j === i ? { ...x, frequency: e.target.value } : x))} />
                      <input className="input sm:col-span-2" placeholder="Duration" aria-label="Duration" value={r.duration} onChange={(e) => setRx(rx.map((x, j) => j === i ? { ...x, duration: e.target.value } : x))} />
                      <div className="flex gap-1 sm:col-span-2">
                        <input className="input" placeholder="Notes" aria-label="Instructions" value={r.instructions} onChange={(e) => setRx(rx.map((x, j) => j === i ? { ...x, instructions: e.target.value } : x))} />
                        {editable && <button type="button" className="btn-ghost btn-sm text-error" aria-label="Remove medicine" onClick={() => setRx(rx.filter((_, j) => j !== i))}>✕</button>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </fieldset>
          {editable ? (
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button className="btn-secondary" disabled={!!saving} onClick={() => save(false)}>{saving === "save" && <Spinner />}Save draft</button>
              {!completed && <button className="btn-primary" disabled={!!saving} onClick={() => save(true)}>{saving === "complete" && <Spinner />}Save & complete visit</button>}
            </div>
          ) : !can("consultation.write") && <p className="mt-4 text-xs text-outline">Read-only: only Admins and Doctors can record consultations.</p>}
        </section>
      </div>
      {dialog}
    </Guard>
  );
}
