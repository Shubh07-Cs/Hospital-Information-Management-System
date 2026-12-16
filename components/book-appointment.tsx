"use client";
import { useEffect, useState } from "react";
import { api, fieldErrors, todayISO } from "@/lib/client";
import { Field, Spinner } from "./ui";
import { PatientLite, PatientPicker } from "./pickers";

export function BookAppointment({ initialPatientId, onDone, onCancel }: { initialPatientId?: number; onDone: () => void; onCancel: () => void }) {
  const [patient, setPatient] = useState<PatientLite | null>(null);
  const [departments, setDepartments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [dep, setDep] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState(todayISO());
  const [slots, setSlots] = useState<{ available: boolean; day: string; slots: { time: string; booked: boolean }[] } | null>(null);
  const [slot, setSlot] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api("/api/departments").then((r) => setDepartments(r.departments));
    api("/api/doctors?active=true").then((r) => setDoctors(r.doctors));
    if (initialPatientId) api(`/api/patients/${initialPatientId}`).then((r) => setPatient(r.patient)).catch(() => {});
  }, [initialPatientId]);

  useEffect(() => {
    setSlot(""); setSlots(null);
    if (!doctorId || !date) return;
    api(`/api/doctors/${doctorId}/slots?date=${date}`).then(setSlots).catch(() => setSlots(null));
  }, [doctorId, date]);

  const docList = doctors.filter((d) => !dep || String(d.department_id) === dep);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!patient) er.patient_id = "Select a patient";
    if (!doctorId) er.doctor_id = "Select a doctor";
    if (!date) er.appointment_date = "Select a date";
    else if (date < todayISO()) er.appointment_date = "Date cannot be in the past";
    if (!slot) er.slot_time = "Select a time slot";
    setErrors(er); setFormErr("");
    if (Object.keys(er).length) return;
    setSaving(true);
    try {
      await api("/api/appointments", { method: "POST", body: { patient_id: patient!.id, doctor_id: Number(doctorId), appointment_date: date, slot_time: slot, reason } });
      onDone();
    } catch (e: any) {
      setErrors(fieldErrors(e)); setFormErr(e.message);
      if (e.status === 409) api(`/api/doctors/${doctorId}/slots?date=${date}`).then(setSlots); // refresh slots after a clash
    } finally { setSaving(false); }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Patient" required><PatientPicker value={patient} onChange={setPatient} error={errors.patient_id} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Department"><select className="input" value={dep} onChange={(e) => { setDep(e.target.value); setDoctorId(""); }}>
          <option value="">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
        <Field label="Doctor" required error={errors.doctor_id}><select className={`input ${errors.doctor_id ? "input-error" : ""}`} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
          <option value="">Select doctor…</option>{docList.map((d) => <option key={d.id} value={d.id}>{d.name} — {d.department}</option>)}</select></Field>
        <Field label="Date" required error={errors.appointment_date}><input type="date" className="input" min={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      <Field label="Time slot" required error={errors.slot_time}>
        {!doctorId ? <p className="text-sm text-outline">Select a doctor and date to see slots.</p> :
          !slots ? <p className="text-sm text-outline"><Spinner /> Loading slots…</p> :
          !slots.available ? <p className="rounded bg-warning-container/50 px-3 py-2 text-sm text-on-warning-container">Doctor is not available on {slots.day}. Choose another date.</p> :
          <div className="grid max-h-48 grid-cols-4 gap-1.5 overflow-y-auto sm:grid-cols-6">
            {slots.slots.map((s) => (
              <button type="button" key={s.time} disabled={s.booked} onClick={() => setSlot(s.time)} title={s.booked ? "Already booked" : "Available"}
                className={`rounded-md border px-2 py-1.5 text-xs font-medium transition ${s.booked ? "cursor-not-allowed border-outline-variant bg-surface-container text-outline line-through" : slot === s.time ? "border-primary bg-primary text-white" : "border-outline-variant hover:border-primary"}`}>
                {s.time}
              </button>
            ))}
          </div>}
      </Field>
      <Field label="Reason for visit"><input className="input" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Fever for 3 days" /></Field>
      {formErr && <p role="alert" className="rounded bg-error-container/60 px-3 py-2 text-sm text-on-error-container">{formErr}</p>}
      <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" disabled={saving}>{saving && <Spinner />}Book appointment</button></div>
    </form>
  );
}
