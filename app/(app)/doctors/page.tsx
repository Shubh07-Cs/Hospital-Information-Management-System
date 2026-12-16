"use client";
import { useEffect, useState } from "react";
import { api, fieldErrors, inr } from "@/lib/client";
import { Empty, ErrorBox, Field, Loading, Modal, PageHeader, Spinner, useToast, Icon } from "@/components/ui";
import { Guard, useCan } from "@/components/shell";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const blank = { name: "", department_id: "", speciality: "", phone: "", consultation_fee: "500", available_days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], slot_start: "09:00", slot_end: "13:00", slot_minutes: "15", user_id: "", active: true };

export default function Doctors() {
  const can = useCan();
  const toast = useToast();
  const [rows, setRows] = useState<any[] | null>(null);
  const [deps, setDeps] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [dep, setDep] = useState("");
  const [edit, setEdit] = useState<any>(null);
  const [f, setF] = useState<any>(blank);
  const [fe, setFe] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const load = () => { setErr(""); api(`/api/doctors${dep ? `?departmentId=${dep}` : ""}`).then((r) => setRows(r.doctors)).catch((e) => setErr(e.message)); };
  useEffect(load, [dep]);
  useEffect(() => { api("/api/departments").then((r) => setDeps(r.departments)); if (can("users.manage")) api("/api/users").then((r) => setUsers(r.users.filter((u: any) => u.role === "DOCTOR"))); }, []);

  function open(d?: any) {
    setFe({}); setFormErr("");
    setF(d ? { ...d, department_id: String(d.department_id), consultation_fee: String(d.consultation_fee), slot_minutes: String(d.slot_minutes), user_id: d.user_id ? String(d.user_id) : "", phone: d.phone || "" } : blank);
    setEdit(d || {});
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (f.name.trim().length < 2) er.name = "Required"; if (!f.department_id) er.department_id = "Required"; if (f.speciality.trim().length < 2) er.speciality = "Required";
    if (!f.available_days.length) er.available_days = "Select at least one day"; if (f.slot_end <= f.slot_start) er.slot_end = "End must be after start";
    setFe(er); setFormErr(""); if (Object.keys(er).length) return;
    setSaving(true);
    try {
      const body = { ...f, user_id: f.user_id ? Number(f.user_id) : null };
      await api(edit.id ? `/api/doctors/${edit.id}` : "/api/doctors", { method: edit.id ? "PATCH" : "POST", body });
      toast("success", "Doctor saved"); setEdit(null); load();
    } catch (e: any) { setFe(fieldErrors(e)); setFormErr(e.message); } finally { setSaving(false); }
  }

  return (
    <Guard perm="doctors.view">
      <PageHeader title="Doctors" subtitle="Profiles, departments and OPD availability" actions={can("doctors.write") && <button className="btn-primary" onClick={() => open()}><Icon name="add" size={18} />Add doctor</button>} />
      <div className="mb-4"><select className="input sm:w-64" value={dep} onChange={(e) => setDep(e.target.value)} aria-label="Department"><option value="">All departments</option>{deps.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
      {err ? <ErrorBox message={err} onRetry={load} /> : !rows ? <Loading /> : rows.length === 0 ? <div className="card"><Empty title="No doctors found" /></div> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((d) => (
            <div key={d.id} className={`card p-5 ${!d.active ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between">
                <div><h3 className="font-title text-title-md">{d.name}</h3><p className="text-sm text-primary">{d.department}</p><p className="text-xs text-on-surface-variant">{d.speciality}</p></div>
                {!d.active && <span className="rounded bg-surface-container-high px-2 py-0.5 text-xs">Inactive</span>}
              </div>
              <div className="mt-4 flex flex-wrap gap-1">{DAYS.map((x) => <span key={x} className={`rounded px-1.5 py-0.5 text-[11px] ${d.available_days.includes(x) ? "bg-surface-container-low text-primary" : "bg-surface-container-low text-outline-variant"}`}>{x}</span>)}</div>
              <p className="mt-2 text-sm text-on-surface-variant">{d.slot_start}–{d.slot_end} · {d.slot_minutes} min slots</p>
              <p className="text-sm text-on-surface-variant">Fee {inr(d.consultation_fee)}{d.user_email && <span className="text-xs text-outline"> · login {d.user_email}</span>}</p>
              {can("doctors.write") && <button className="btn-secondary btn-sm mt-4" onClick={() => open(d)}>Edit</button>}
            </div>
          ))}
        </div>
      )}
      <Modal open={!!edit} title={edit?.id ? "Edit doctor" : "Add doctor"} onClose={() => setEdit(null)} wide>
        <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" required error={fe.name}><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Department" required error={fe.department_id}><select className="input" value={f.department_id} onChange={(e) => setF({ ...f, department_id: e.target.value })}><option value="">Select…</option>{deps.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
          <Field label="Speciality" required error={fe.speciality}><input className="input" value={f.speciality} onChange={(e) => setF({ ...f, speciality: e.target.value })} /></Field>
          <Field label="Phone"><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label="Consultation fee (₹)" error={fe.consultation_fee}><input type="number" min="0" className="input" value={f.consultation_fee} onChange={(e) => setF({ ...f, consultation_fee: e.target.value })} /></Field>
          <Field label="Linked login (doctor user)" hint="Lets this doctor see their own appointments"><select className="input" value={f.user_id} onChange={(e) => setF({ ...f, user_id: e.target.value })}><option value="">None</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}</select></Field>
          <div className="sm:col-span-2"><Field label="Available days" error={fe.available_days}>
            <div className="flex flex-wrap gap-2">{DAYS.map((x) => (
              <label key={x} className={`cursor-pointer rounded border px-3 py-1.5 text-sm ${f.available_days.includes(x) ? "border-primary bg-surface-container-low text-primary" : ""}`}>
                <input type="checkbox" className="sr-only" checked={f.available_days.includes(x)} onChange={(e) => setF({ ...f, available_days: e.target.checked ? [...f.available_days, x] : f.available_days.filter((y: string) => y !== x) })} />{x}</label>))}</div></Field></div>
          <Field label="OPD start"><input type="time" className="input" value={f.slot_start} onChange={(e) => setF({ ...f, slot_start: e.target.value })} /></Field>
          <Field label="OPD end" error={fe.slot_end}><input type="time" className="input" value={f.slot_end} onChange={(e) => setF({ ...f, slot_end: e.target.value })} /></Field>
          <Field label="Slot length (minutes)"><select className="input" value={f.slot_minutes} onChange={(e) => setF({ ...f, slot_minutes: e.target.value })}>{[10, 15, 20, 30, 45, 60].map((m) => <option key={m}>{m}</option>)}</select></Field>
          <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active (bookable)</label>
          {formErr && <p role="alert" className="rounded bg-error-container/60 px-3 py-2 text-sm text-on-error-container sm:col-span-2">{formErr}</p>}
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-secondary" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary" disabled={saving}>{saving && <Spinner />}Save</button></div>
        </form>
      </Modal>
    </Guard>
  );
}
