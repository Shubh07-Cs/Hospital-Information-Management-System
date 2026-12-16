"use client";
import { useEffect, useState } from "react";
import { api, fieldErrors, inr } from "@/lib/client";
import { ErrorBox, Field, Loading, PageHeader, Spinner, useConfirm, useToast } from "@/components/ui";
import { Guard } from "@/components/shell";

const CATS = ["Consultation", "Room/Bed", "Procedure", "Lab", "Pharmacy", "Other"];

export default function Settings() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [rates, setRates] = useState<any[] | null>(null);
  const [s, setS] = useState({ tax_percent: "0", hospital_name: "" });
  const [err, setErr] = useState("");
  const [f, setF] = useState({ code: "", name: "", category: "Procedure", rate: "" });
  const [fe, setFe] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const load = () => {
    setErr("");
    Promise.all([api("/api/rates"), api("/api/settings")]).then(([r, st]) => { setRates(r.rates); setS({ tax_percent: st.settings.tax_percent || "0", hospital_name: st.settings.hospital_name || "" }); }).catch((e) => setErr(e.message));
  };
  useEffect(load, []);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault(); setBusy("s");
    try { await api("/api/settings", { method: "PUT", body: s }); toast("success", "Settings saved"); } catch (e: any) { toast("error", e.message); } finally { setBusy(""); }
  }
  async function saveRate(e: React.FormEvent) {
    e.preventDefault(); setBusy("r"); setFe({});
    try { await api("/api/rates", { method: "POST", body: { ...f, rate: Number(f.rate) } }); toast("success", "Rate saved"); setF({ code: "", name: "", category: "Procedure", rate: "" }); load(); }
    catch (e: any) { setFe(fieldErrors(e)); toast("error", e.message); } finally { setBusy(""); }
  }
  async function del(r: any) {
    if (!(await confirm({ title: "Delete rate?", message: `Delete ${r.code} – ${r.name}? Existing bills are not affected.`, confirmLabel: "Delete", danger: true }))) return;
    try { await api(`/api/rates/${r.id}`, { method: "DELETE" }); toast("success", "Deleted"); load(); } catch (e: any) { toast("error", e.message); }
  }

  return (
    <Guard perm="settings.manage">
      <PageHeader title="Rates & settings" subtitle="Configurable sample charge rates used when billing" />
      {err ? <ErrorBox message={err} onRetry={load} /> : !rates ? <Loading /> : (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="card lg:col-span-2">
            <div className="border-b px-4 py-3"><h2 className="font-title text-title-lg">Charge rate card</h2></div>
            <div className="overflow-x-auto"><table className="min-w-full divide-y">
              <thead className="bg-surface-container-low"><tr><th className="th">Code</th><th className="th">Name</th><th className="th">Category</th><th className="th text-right">Rate</th><th className="th" /></tr></thead>
              <tbody className="divide-y">{rates.map((r) => (
                <tr key={r.id}><td className="td font-mono text-xs">{r.code}</td><td className="td">{r.name}</td><td className="td">{r.category}</td><td className="td text-right">{inr(r.rate)}</td>
                  <td className="td text-right"><button className="btn-ghost btn-sm" onClick={() => setF({ code: r.code, name: r.name, category: r.category, rate: String(r.rate) })}>Edit</button><button className="btn-ghost btn-sm text-error" onClick={() => del(r)}>Delete</button></td></tr>))}</tbody>
            </table></div>
            <form onSubmit={saveRate} noValidate className="grid gap-3 border-t bg-surface-container-low/60 p-4 sm:grid-cols-5">
              <Field label="Code" error={fe.code}><input className="input" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
              <div className="sm:col-span-2"><Field label="Name" error={fe.name}><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field></div>
              <Field label="Category"><select className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label="Rate (₹)" error={fe.rate}><input type="number" min="0" className="input" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></Field>
              <div className="flex justify-end sm:col-span-5"><button className="btn-primary" disabled={busy === "r"}>{busy === "r" && <Spinner />}Save rate (add or update by code)</button></div>
            </form>
          </section>
          <section className="card h-fit p-5">
            <h2 className="mb-4 font-title text-title-lg">General</h2>
            <form onSubmit={saveSettings} className="space-y-4">
              <Field label="Hospital name"><input className="input" value={s.hospital_name} onChange={(e) => setS({ ...s, hospital_name: e.target.value })} /></Field>
              <Field label="Default tax %" hint="Applied to new bills"><input type="number" min="0" max="100" step="0.5" className="input" value={s.tax_percent} onChange={(e) => setS({ ...s, tax_percent: e.target.value })} /></Field>
              <button className="btn-primary w-full" disabled={busy === "s"}>{busy === "s" && <Spinner />}Save settings</button>
            </form>
          </section>
        </div>
      )}
      {dialog}
    </Guard>
  );
}
