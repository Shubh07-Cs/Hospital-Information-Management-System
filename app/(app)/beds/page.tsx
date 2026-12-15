"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, fieldErrors, inr } from "@/lib/client";
import { Badge, ErrorBox, Field, Loading, Modal, PageHeader, Spinner, useConfirm, useToast } from "@/components/ui";
import { Guard, useCan } from "@/components/shell";

const STYLE: Record<string, string> = {
  Available: "border-emerald-300 bg-emerald-50", Occupied: "border-rose-300 bg-rose-50", Cleaning: "border-amber-300 bg-amber-50", Maintenance: "border-slate-300 bg-slate-100",
};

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
  return (
    <Guard perm="beds.view">
      <PageHeader title="Wards & Beds" subtitle="Live bed status. Occupied beds are set by admission and released by discharge."
        actions={can("wards.write") && <><button className="btn-secondary" onClick={() => setModal("ward")}>+ Ward</button><button className="btn-primary" onClick={() => setModal("bed")}>+ Bed</button></>} />
      <div className="mb-4 flex flex-wrap gap-2">
        {["", "Available", "Occupied", "Cleaning", "Maintenance"].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={`rounded-full border px-3 py-1 text-sm ${status === s ? "border-slate-900 bg-slate-900 text-white" : "bg-white text-slate-600"}`}>{s || "All beds"}</button>))}
      </div>
      {err ? <ErrorBox message={err} onRetry={load} /> : !beds ? <Loading /> : (
        <div className="space-y-6">
          {byWard.map((w) => (
            <section key={w.id} className="card p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold">{w.name} <span className="text-sm font-normal text-slate-500">· {w.type} · {w.floor} · {inr(w.daily_rate)}/day</span></h2>
                <span className="text-sm text-slate-500">{w.available} available · {w.occupied} occupied · {w.total_beds} total</span>
              </div>
              {w.beds.length === 0 ? <p className="text-sm text-slate-400">No beds match this filter.</p> : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                  {w.beds.map((b: any) => (
                    <div key={b.id} className={`rounded-xl border-2 p-3 ${STYLE[b.status]}`}>
                      <div className="flex items-center justify-between"><span className="font-semibold">{b.bed_number}</span><Badge value={b.status} /></div>
                      {b.status === "Occupied" ? (
                        <Link href={`/admissions/${b.admission_id}`} className="mt-2 block text-xs hover:underline"><span className="font-medium">{b.patient_name}</span><br /><span className="text-slate-500">{b.uhid} · {b.admission_no}</span></Link>
                      ) : can("beds.write") ? (
                        <select aria-label={`Set status of ${b.bed_number}`} className="mt-2 w-full rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs" value={b.status} onChange={(e) => setBedStatus(b, e.target.value)}>
                          <option>Available</option><option>Cleaning</option><option>Maintenance</option>
                        </select>
                      ) : <p className="mt-2 text-xs text-slate-500">{b.status === "Available" ? "Ready" : "Unavailable"}</p>}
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
          {formErr && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formErr}</p>}
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setModal("")}>Cancel</button><button className="btn-primary" disabled={saving}>{saving && <Spinner />}Save</button></div>
        </form>
      </Modal>
      {dialog}
    </Guard>
  );
}
export default function Page() { return <Suspense><Inner /></Suspense>; }
