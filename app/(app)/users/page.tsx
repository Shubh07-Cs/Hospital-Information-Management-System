"use client";
import { useEffect, useState } from "react";
import { api, fieldErrors, fmtDate } from "@/lib/client";
import { ErrorBox, Field, Loading, Modal, PageHeader, Spinner, useConfirm, useToast, Icon } from "@/components/ui";
import { Guard, useUser } from "@/components/shell";

const ROLES = ["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING", "LAB"];

export default function Users() {
  const me = useUser();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", email: "", role: "RECEPTION", password: "" });
  const [fe, setFe] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const load = () => { setErr(""); api("/api/users").then((r) => setRows(r.users)).catch((e) => setErr(e.message)); };
  useEffect(load, []);

  async function create(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setFe({}); setFormErr("");
    try { await api("/api/users", { method: "POST", body: f }); toast("success", "User created"); setOpen(false); setF({ name: "", email: "", role: "RECEPTION", password: "" }); load(); }
    catch (e: any) { setFe(fieldErrors(e)); setFormErr(e.message); } finally { setSaving(false); }
  }
  async function patch(u: any, body: any, msg: string) {
    if (body.active === false && !(await confirm({ title: "Disable user?", message: `${u.name} will no longer be able to sign in.`, confirmLabel: "Disable", danger: true }))) return;
    try { await api(`/api/users/${u.id}`, { method: "PATCH", body }); toast("success", msg); load(); } catch (e: any) { toast("error", e.message); }
  }

  return (
    <Guard perm="users.manage">
      <PageHeader title="Users & roles" subtitle="Staff accounts and role-based access" actions={<button className="btn-primary" onClick={() => setOpen(true)}><Icon name="add" size={18} />Add user</button>} />
      {err ? <ErrorBox message={err} onRetry={load} /> : !rows ? <Loading /> : (
        <div className="card overflow-x-auto">
          <table className="min-w-full divide-y">
            <thead className="bg-surface-container-low"><tr><th className="th">Name</th><th className="th">Email</th><th className="th">Role</th><th className="th">Created</th><th className="th">Status</th><th className="th" /></tr></thead>
            <tbody className="divide-y">{rows.map((u) => (
              <tr key={u.id}>
                <td className="td font-medium">{u.name}{u.doctor_profile && <div className="text-xs text-on-surface-variant">Doctor profile linked</div>}</td>
                <td className="td">{u.email}</td>
                <td className="td"><select aria-label="Role" className="rounded-md border px-2 py-1 text-sm" value={u.role} disabled={u.id === me.id} onChange={(e) => patch(u, { role: e.target.value }, "Role updated")}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></td>
                <td className="td">{fmtDate(u.created_at)}</td>
                <td className="td">{u.active ? <span className="text-xs font-medium text-success">Active</span> : <span className="text-xs text-outline">Disabled</span>}</td>
                <td className="td text-right">{u.id !== me.id && <button className="btn-ghost btn-sm" onClick={() => patch(u, { active: !u.active }, u.active ? "User disabled" : "User enabled")}>{u.active ? "Disable" : "Enable"}</button>}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      <Modal open={open} title="Add user" onClose={() => setOpen(false)}>
        <form onSubmit={create} noValidate className="space-y-4">
          <Field label="Name" required error={fe.name}><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Email" required error={fe.email}><input type="email" className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Role"><select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></Field>
          <Field label="Temporary password" required error={fe.password} hint="Min 8 characters with a letter and a number"><input type="password" autoComplete="new-password" className="input" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          {formErr && <p role="alert" className="rounded bg-error-container/60 px-3 py-2 text-sm text-on-error-container">{formErr}</p>}
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={saving}>{saving && <Spinner />}Create</button></div>
        </form>
      </Modal>
      {dialog}
    </Guard>
  );
}
