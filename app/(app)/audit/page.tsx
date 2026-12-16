"use client";
import { useEffect, useState } from "react";
import { api, fmtDateTime } from "@/lib/client";
import { Empty, ErrorBox, Loading, PageHeader } from "@/components/ui";
import { Guard } from "@/components/shell";

export default function Audit() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [action, setAction] = useState("");
  const [err, setErr] = useState("");
  const load = () => { setErr(""); setRows(null); api(`/api/audit${action ? `?action=${action}` : ""}`).then((r) => setRows(r.logs)).catch((e) => setErr(e.message)); };
  useEffect(load, [action]);
  return (
    <Guard perm="audit.view">
      <PageHeader title="Audit log" subtitle="Who did what, and when (latest 200 entries)" />
      <div className="card">
        <div className="border-b p-4">
          <select className="input sm:w-64" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Action">
            <option value="">All actions</option>
            {["DISCHARGE_OVERRIDE", "DISCHARGE", "ADMIT", "PAYMENT", "ADD_ITEM", "REMOVE_ITEM", "COMPLETE", "CREATE", "UPDATE", "STATUS"].map((a) => <option key={a}>{a}</option>)}
          </select>
        </div>
        {err ? <div className="p-4"><ErrorBox message={err} onRetry={load} /></div> : !rows ? <Loading /> : rows.length === 0 ? <Empty title="No entries" /> : (
          <div className="overflow-x-auto"><table className="min-w-full divide-y">
            <thead className="bg-surface-container-low"><tr><th className="th">When</th><th className="th">User</th><th className="th">Action</th><th className="th">Entity</th><th className="th">Details</th></tr></thead>
            <tbody className="divide-y">{rows.map((l) => (
              <tr key={l.id} className={l.action === "DISCHARGE_OVERRIDE" ? "bg-warning-container/50" : ""}>
                <td className="td whitespace-nowrap">{fmtDateTime(l.created_at)}</td><td className="td">{l.patient_id?`Patient: ${l.patient_name} (${l.patient_uhid})`:l.user_name}<div className="text-xs text-on-surface-variant">{l.patient_id?"Portal":l.role}</div></td>
                <td className="td font-mono text-xs">{l.action}</td><td className="td">{l.entity} #{l.entity_id ?? "—"}</td>
                <td className="td max-w-md truncate font-mono text-xs text-on-surface-variant" title={l.details ? JSON.stringify(l.details) : ""}>{l.details ? JSON.stringify(l.details) : "—"}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </Guard>
  );
}
