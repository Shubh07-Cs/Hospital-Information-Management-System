"use client";
import { useState } from "react";
import { api, fieldErrors } from "@/lib/client";
import { Field, Spinner } from "./ui";

const EMPTY = { full_name: "", dob: "", age: "", gender: "", phone: "", email: "", address: "", blood_group: "", emergency_contact_name: "", emergency_contact_phone: "" };

export function PatientForm({ initial, id, onSaved, onCancel }: { initial?: any; id?: number; onSaved: (p: any) => void; onCancel?: () => void }) {
  const [f, setF] = useState<Record<string, string>>(() => {
    const base: Record<string, string> = { ...EMPTY };
    if (initial) for (const k of Object.keys(EMPTY)) base[k] = initial[k] == null ? "" : String(initial[k]);
    return base;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  function validate() {
    const e: Record<string, string> = {};
    if (f.full_name.trim().length < 2) e.full_name = "Full name is required";
    if (!f.dob && f.age === "") e.age = "Enter age or date of birth";
    if (f.age !== "" && (+f.age < 0 || +f.age > 130)) e.age = "Age must be 0–130";
    if (f.dob && new Date(f.dob) > new Date()) e.dob = "Date of birth cannot be in the future";
    if (!f.gender) e.gender = "Select gender";
    if (!/^[+0-9][0-9 -]{6,14}$/.test(f.phone.trim())) e.phone = "Enter a valid phone number";
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) e.email = "Invalid email";
    if (f.address.trim().length < 3) e.address = "Address is required";
    if (f.emergency_contact_name.trim().length < 2) e.emergency_contact_name = "Required";
    if (!/^[+0-9][0-9 -]{6,14}$/.test(f.emergency_contact_phone.trim())) e.emergency_contact_phone = "Enter a valid phone number";
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setFormError("");
    if (!validate()) return;
    setSaving(true);
    try {
      let age: number | null = f.age === "" ? null : Number(f.age);
      if (f.dob && age === null) age = Math.floor((Date.now() - new Date(f.dob).getTime()) / (365.25 * 86400000));
      const payload = { ...f, age };
      const r = await api(id ? `/api/patients/${id}` : "/api/patients", { method: id ? "PATCH" : "POST", body: payload });
      onSaved(r.patient);
    } catch (e: any) {
      setErrors(fieldErrors(e));
      setFormError(e.message);
    } finally {
      setSaving(false);
    }
  }

  const cls = (k: string) => `input ${errors[k] ? "input-error" : ""}`;
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Full name" required error={errors.full_name}><input className={cls("full_name")} value={f.full_name} onChange={set("full_name")} /></Field></div>
        <Field label="Date of birth" error={errors.dob} hint="Or enter age"><input type="date" className={cls("dob")} value={f.dob} max={new Date().toISOString().slice(0, 10)} onChange={set("dob")} /></Field>
        <Field label="Age (years)" error={errors.age}><input type="number" min={0} max={130} className={cls("age")} value={f.age} onChange={set("age")} /></Field>
        <Field label="Gender" required error={errors.gender}>
          <select className={cls("gender")} value={f.gender} onChange={set("gender")}><option value="">Select…</option><option>Male</option><option>Female</option><option>Other</option></select>
        </Field>
        <Field label="Blood group"><select className="input" value={f.blood_group} onChange={set("blood_group")}><option value="">Unknown</option>{["A+","A-","B+","B-","AB+","AB-","O+","O-"].map((b) => <option key={b}>{b}</option>)}</select></Field>
        <Field label="Phone" required error={errors.phone}><input className={cls("phone")} inputMode="tel" value={f.phone} onChange={set("phone")} /></Field>
        <Field label="Email" error={errors.email}><input type="email" className={cls("email")} value={f.email} onChange={set("email")} /></Field>
        <div className="sm:col-span-2"><Field label="Address" required error={errors.address}><textarea rows={2} className={cls("address")} value={f.address} onChange={set("address")} /></Field></div>
        <Field label="Emergency contact name" required error={errors.emergency_contact_name}><input className={cls("emergency_contact_name")} value={f.emergency_contact_name} onChange={set("emergency_contact_name")} /></Field>
        <Field label="Emergency contact phone" required error={errors.emergency_contact_phone}><input className={cls("emergency_contact_phone")} inputMode="tel" value={f.emergency_contact_phone} onChange={set("emergency_contact_phone")} /></Field>
      </div>
      {formError && <p role="alert" className="rounded bg-error-container/60 px-3 py-2 text-sm text-on-error-container">{formError}</p>}
      <div className="flex justify-end gap-2">
        {onCancel && <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>}
        <button className="btn-primary" disabled={saving}>{saving && <Spinner />}{id ? "Save changes" : "Register patient"}</button>
      </div>
    </form>
  );
}
