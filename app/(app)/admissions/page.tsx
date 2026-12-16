"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, fieldErrors, fmtDateTime, inr } from "@/lib/client";
import { Badge, Empty, ErrorBox, Field, Loading, Modal, PageHeader, SearchBox, Spinner, useDebounced, useToast, Icon } from "@/components/ui";
import { PatientLite, PatientPicker } from "@/components/pickers";
import { Guard, useCan } from "@/components/shell";

function AdmitForm({ patientId, doctorId, onDone, onCancel }: { patientId?: number; doctorId?: number; onDone: (id: number) => void; onCancel: () => void }) {
  const [patient, setPatient] = useState<PatientLite | null>(null);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [beds, setBeds] = useState<any[] | null>(null);
  const [f, setF] = useState({ doctor_id: doctorId ? String(doctorId) : "", bed_id: "", reason: "", admitted_at: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const loadBeds = () => api("/api/beds?status=Available").then((r) => setBeds(r.beds));
  useEffect(() => {
    api("/api/doctors?active=true").then((r) => setDoctors(r.doctors));
    loadBeds();
    if (patientId) api(`/api/patients/${patientId}`).then((r) => setPatient(r.patient)).catch(() => {});
  }, [patientId]);

  const wards = beds ? Array.from(new Set(beds.map((b) => b.ward_name))) : [];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!patient) er.patient_id = "Select a patient";
    if (!f.doctor_id) er.doctor_id = "Select attending doctor";
    if (!f.bed_id) er.bed_id = "Select an available bed";
    if (f.reason.trim().length < 3) er.reason = "Reason for admission is required";
    if (f.admitted_at && new Date(f.admitted_at) > new Date()) er.admitted_at = "Cannot be in the future";
    setErrors(er); setFormErr("");
    if (Object.keys(er).length) return;
    setSaving(true);
    try {
      const r = await api("/api/admissions", { method: "POST", body: { patient_id: patient!.id, doctor_id: Number(f.doctor_id), bed_id: Number(f.bed_id), reason: f.reason, admitted_at: f.admitted_at ? new Date(f.admitted_at).toISOString() : null } });
      onDone(r.admission.id);
    } catch (e: any) {
      setErrors(fieldErrors(e)); setFormErr(e.message);
      if (e.status === 409) { setF((x) => ({ ...x, bed_id: "" })); loadBeds(); }
    } finally { setSaving(false); }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Patient" required><PatientPicker value={patient} onChange={setPatient} error={errors.patient_id} /></Field>
      {patient?.is_admitted && <p className="rounded bg-warning-container/50 px-3 py-2 text-sm text-on-warning-container">This patient is already admitted.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Attending doctor" required error={errors.doctor_id}><select className={`input ${errors.doctor_id ? "input-error" : ""}`} value={f.doctor_id} onChange={(e) => setF({ ...f, doctor_id: e.target.value })}>
          <option value="">Select…</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name} — {d.department}</option>)}</select></Field>
        <Field label="Admission date & time" hint="Defaults to now" error={errors.admitted_at}><input type="datetime-local" className="input" value={f.admitted_at} onChange={(e) => setF({ ...f, admitted_at: e.target.value })} /></Field>
      </div>
      <Field label="Bed (available only)" required error={errors.bed_id}>
        {!beds ? <p className="text-sm text-outline"><Spinner /> Loading beds…</p> : beds.length === 0 ? <p className="rounded bg-error-container/60 px-3 py-2 text-sm text-on-error-container">No beds are available right now.</p> : (
          <div className="max-h-56 space-y-3 overflow-y-auto rounded border p-3">
            {wards.map((w) => {
              const wb = beds.filter((b) => b.ward_name === w);
              return (
                <div key={w}>
                  <div className="mb-1 text-xs font-semibold text-on-surface-variant">{w} · {inr(wb[0].daily_rate)}/day</div>
                  <div className="flex flex-wrap gap-1.5">
                    {wb.map((b) => (
                      <button type="button" key={b.id} onClick={() => setF({ ...f, bed_id: String(b.id) })}
                        className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${String(b.id) === f.bed_id ? "border-primary bg-primary text-white" : "border-success/40 bg-success-container/40 text-on-success-container hover:border-primary"}`}>{b.bed_number}</button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Field>
      <Field label="Reason for admission" required error={errors.reason}><textarea rows={2} className={`input ${errors.reason ? "input-error" : ""}`} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      {formErr && <p role="alert" className="rounded bg-error-container/60 px-3 py-2 text-sm text-on-error-container">{formErr}</p>}
      <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" disabled={saving}>{saving && <Spinner />}Admit & allocate bed</button></div>
    </form>
  );
}

function Inner() {
  const sp = useSearchParams();
  const router = useRouter();
  const can = useCan();
  const toast = useToast();
  const [status, setStatus] = useState("Admitted");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  const [admit, setAdmit] = useState(sp.get("admit") === "1");
  const load = () => { setErr(""); setRows(null); api(`/api/admissions?status=${status}&q=${encodeURIComponent(dq)}`).then((r) => setRows(r.admissions)).catch((e) => setErr(e.message)); };
  useEffect(load, [status, dq]);

  return (
    <Guard perm="admissions.view">
      <PageHeader title="IPD Admissions" subtitle="Current inpatients and admission history"
        actions={can("admissions.write") && <button className="btn-primary" onClick={() => setAdmit(true)}><Icon name="add" size={18} />Admit patient</button>} />
      <div className="card">
        <div className="flex flex-col gap-2 border-b p-4 sm:flex-row sm:items-center">
          <div className="inline-flex rounded border p-0.5">
            {[["Admitted", "Current inpatients"], ["Discharged", "Discharged"], ["", "All"]].map(([v, l]) => (
              <button key={l} onClick={() => setStatus(v)} className={`chip ${status === v ? "chip-on" : "chip-off"}`}>{l}</button>))}
          </div>
          <SearchBox value={q} onChange={setQ} placeholder="Name, UHID, IPD no…" />
        </div>
        {err ? <div className="p-4"><ErrorBox message={err} onRetry={load} /></div> : !rows ? <Loading /> : rows.length === 0 ? <Empty title="No admissions found" /> : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y">
              <thead className="bg-surface-container-low"><tr><th className="th">IPD No.</th><th className="th">Patient</th><th className="th">Ward / Bed</th><th className="th">Doctor</th><th className="th">Admitted</th><th className="th">Status</th>{can("billing.amounts") && <th className="th text-right">Balance</th>}<th className="th" /></tr></thead>
              <tbody className="divide-y">
                {rows.map((a) => (
                  <tr key={a.id} className="hover:bg-surface-container-low">
                    <td className="td font-mono text-xs">{a.admission_no}</td>
                    <td className="td"><span className="font-medium">{a.patient_name}</span><div className="text-xs text-on-surface-variant">{a.uhid}</div></td>
                    <td className="td">{a.ward_name}<div className="text-xs font-medium">{a.bed_number}</div></td>
                    <td className="td">{a.doctor_name}<div className="text-xs text-on-surface-variant">{a.department}</div></td>
                    <td className="td whitespace-nowrap">{fmtDateTime(a.admitted_at)}</td>
                    <td className="td"><Badge value={a.status} /></td>
                    {can("billing.amounts") && <td className={`td text-right font-medium ${a.balance > 0 ? "text-error" : ""}`}>{a.bill_id ? inr(a.balance) : "—"}</td>}
                    <td className="td text-right"><Link href={`/admissions/${a.id}`} className="btn-secondary btn-sm">Open</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Modal open={admit} title="Admit patient (IPD)" onClose={() => { setAdmit(false); router.replace("/admissions"); }} wide>
        <AdmitForm patientId={Number(sp.get("patient")) || undefined} doctorId={Number(sp.get("doctor")) || undefined} onCancel={() => setAdmit(false)}
          onDone={(id) => { toast("success", "Patient admitted and bed allocated"); router.push(`/admissions/${id}`); }} />
      </Modal>
    </Guard>
  );
}

export default function Page() { return <Suspense><Inner /></Suspense>; }
