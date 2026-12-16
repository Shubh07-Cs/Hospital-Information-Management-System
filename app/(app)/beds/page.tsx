"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, fieldErrors, inr } from "@/lib/client";
import { Badge, Empty, ErrorBox, Field, Icon, Loading, Modal, PageHeader, Spinner, useConfirm, useToast } from "@/components/ui";
import { Guard, useCan } from "@/components/shell";


function Inner() {
  const can = useCan();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [status, setStatus] = useState(useSearchParams().get("status") || "");
  const [beds, setBeds] = useState<any[] | null>(null);
  const [wards, setWards] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [modal, setModal] = useState<"" | "ward" | "bed">("");
  const [wf, setWf] = useState({ name: "", type: "General", floor: "", daily_rate: "" });
  const [bf, setBf] = useState({ ward_id: "", bed_number: "" });
  const [fe, setFe] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const load = () => {
    setErr("");
    Promise.all([api(`/api/beds${status ? `?status=${status}` : ""}`), api("/api/wards")]).then(([b, w]) => { setBeds(b.beds); setWards(w.wards); }).catch((e) => setErr(e.message));
  };
  useEffect(load, [status]);

  async function setBedStatus(b: any, s: string) {
    if (s === "Maintenance" && !(await confirm({ title: "Mark bed under maintenance?", message: `Bed ${b.bed_number} will not be allocatable until set back to Available.`, confirmLabel: "Mark maintenance" }))) return;
    try { await api(`/api/beds/${b.id}`, { method: "PATCH", body: { status: s } }); toast("success", `${b.bed_number} → ${s}`); load(); } catch (e: any) { toast("error", e.message); }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setFe({}); setFormErr("");
    try {
      if (modal === "ward") await api("/api/wards", { method: "POST", body: { ...wf, daily_rate: Number(wf.daily_rate) } });
      else await api("/api/beds", { method: "POST", body: bf });
      toast("success", modal === "ward" ? "Ward created" : "Bed added"); setModal(""); setWf({ name: "", type: "General", floor: "", daily_rate: "" }); setBf({ ward_id: "", bed_number: "" }); load();
    } catch (e: any) { setFe(fieldErrors(e)); setFormErr(e.message); } finally { setSaving(false); }
  }

  const byWard = wards.map((w) => ({ ...w, beds: (beds || []).filter((b) => b.ward_id === w.id) })).filter((w) => w.beds.length || !status);
  const counts: Record<string, number> = {};
  for (const b of beds || []) counts[b.status] = (counts[b.status] || 0) + 1;
  return (
    <Guard perm="beds.view">
      <PageHeader title="Wards & Beds" subtitle="Occupied beds open the admission. Other beds allow status updates."
        actions={can("wards.write") && <><button className="btn-secondary" onClick={() => setModal("ward")}><Icon name="add" size={18} />Add ward</button><button className="btn-primary" onClick={() => setModal("bed")}><Icon name="add" size={18} />Add bed</button></>} />
      <div className="card mb-6 flex flex-wrap gap-2 p-4">
        {["", "Available", "Occupied", "Cleaning", "Maintenance"].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={`chip ${status === s ? "chip-on" : "chip-off"}`}>
            {s || "All"}{!status && s && counts[s] ? <span className="ml-1.5 opacity-70">{counts[s]}</span> : null}
          </button>))}
      </div>
      {err ? <ErrorBox message={err} onRetry={load} /> : !beds ? <Loading /> : byWard.length === 0 ? <div className="card"><Empty icon="bed" title="No beds match this filter" /></div> : (
        <div className="flex flex-col gap-6">
          {byWard.map((w) => (
            <section key={w.id} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-title text-title-lg">{w.name} <span className="font-body text-body-md text-on-surface-variant">• {w.type}{w.floor ? ` • ${w.floor}` : ""} • {inr(w.daily_rate)}/day</span></h2>
                <span className="font-body text-body-sm text-on-surface-variant"><span className="text-success">{w.available} available</span> • {w.occupied} occupied • {w.total_beds} total</span>
              </div>
              {w.beds.length === 0 ? <p className="font-body text-body-md text-on-surface-variant">No beds match this filter.</p> : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {w.beds.map((b: any) => b.status === "Occupied" ? (
                    <Link key={b.id} href={`/admissions/${b.admission_id}`} className="flex flex-col gap-1 rounded-md border bg-surface-container-low p-4 transition-colors hover:border-primary">
                      <div className="flex items-center justify-between"><span className="font-mono text-body-md font-medium">{b.bed_number}</span><Badge value={b.status} /></div>
                      <span className="truncate font-title text-title-md">{b.patient_name}</span>
                      <span className="font-mono text-body-sm text-on-surface-variant">{b.uhid} • {b.admission_no}</span>
                      <span className="mt-1 inline-flex items-center gap-1 font-body text-body-sm text-primary">Open admission <Icon name="arrow_forward" size={14} /></span>
                    </Link>
                  ) : (
                    <div key={b.id} className="flex flex-col gap-2 rounded-md border bg-surface-container-lowest p-4">
                      <div className="flex items-center justify-between"><span className="font-mono text-body-md font-medium">{b.bed_number}</span><Badge value={b.status} /></div>
                      {can("beds.write") ? (
                        <select aria-label={`Change status for ${b.bed_number}`} className="input py-1.5" value={b.status} onChange={(e) => setBedStatus(b, e.target.value)}>
                          <option>Available</option><option>Cleaning</option><option>Maintenance</option>
                        </select>
                      ) : <p className="font-body text-body-sm text-on-surface-variant">{b.status === "Available" ? "Ready to allocate" : "Not allocatable"}</p>}
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
      <Modal open={!!modal} title={modal === "ward" ? "Create ward" : "Add bed"} onClose={() => setModal("")}>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {modal === "ward" ? <>
            <Field label="Ward name" required error={fe.name}><input className="input" value={wf.name} onChange={(e) => setWf({ ...wf, name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type"><select className="input" value={wf.type} onChange={(e) => setWf({ ...wf, type: e.target.value })}>{["General", "Semi-Private", "Private", "ICU"].map((t) => <option key={t}>{t}</option>)}</select></Field>
              <Field label="Floor"><input className="input" value={wf.floor} onChange={(e) => setWf({ ...wf, floor: e.target.value })} /></Field>
            </div>
            <Field label="Daily rate (₹)" required error={fe.daily_rate}><input type="number" min="0" className="input" value={wf.daily_rate} onChange={(e) => setWf({ ...wf, daily_rate: e.target.value })} /></Field>
          </> : <>
            <Field label="Ward" required error={fe.ward_id}><select className="input" value={bf.ward_id} onChange={(e) => setBf({ ...bf, ward_id: e.target.value })}><option value="">Select…</option>{wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
            <Field label="Bed number" required error={fe.bed_number}><input className="input" value={bf.bed_number} onChange={(e) => setBf({ ...bf, bed_number: e.target.value })} placeholder="e.g. GWA-09" /></Field>
          </>}
          {formErr && <p role="alert" className="rounded bg-error-container/60 px-3 py-2 text-sm text-on-error-container">{formErr}</p>}
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setModal("")}>Cancel</button><button className="btn-primary" disabled={saving}>{saving && <Spinner />}Save</button></div>
        </form>
      </Modal>
      {dialog}
    </Guard>
  );
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
