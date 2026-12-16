"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, fmtDate } from "@/lib/client";
import { Empty, ErrorBox, Loading, PageHeader, SearchBox, useDebounced, Icon } from "@/components/ui";
import { Guard, useCan } from "@/components/shell";

export default function PatientsPage() {
  const can = useCan();
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  const load = () => { setErr(""); setRows(null); api(`/api/patients?q=${encodeURIComponent(dq)}`).then((r) => setRows(r.patients)).catch((e) => setErr(e.message)); };
  useEffect(load, [dq]);
  return (
    <Guard perm="patients.view">
      <PageHeader title="Patients" subtitle="Search and manage patient records"
        actions={can("patients.write") && <Link href="/patients/new" className="btn-primary"><Icon name="add" size={18} />Register patient</Link>} />
      <div className="card">
        <div className="border-b p-4"><SearchBox value={q} onChange={setQ} placeholder="Search name, UHID or phone…" /></div>
        {err ? <div className="p-4"><ErrorBox message={err} onRetry={load} /></div> : !rows ? <Loading /> : rows.length === 0 ? (
          <Empty title={q ? "No matching patients" : "No patients yet"} hint={q ? "Try a different name, UHID or phone." : "Register the first patient to get started."}
            action={can("patients.write") && !q ? <Link href="/patients/new" className="btn-primary mt-2">Register patient</Link> : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y">
              <thead className="bg-surface-container-low"><tr><th className="th">UHID</th><th className="th">Name</th><th className="th">Age / Gender</th><th className="th">Phone</th><th className="th">Registered</th><th className="th">Status</th><th className="th" /></tr></thead>
              <tbody className="divide-y">
                {rows.map((p) => (
                  <tr key={p.id} className="hover:bg-surface-container-low">
                    <td className="td font-mono text-xs">{p.uhid}</td>
                    <td className="td font-medium">{p.full_name}</td>
                    <td className="td">{p.age ?? "—"} / {p.gender}</td>
                    <td className="td">{p.phone}</td>
                    <td className="td">{fmtDate(p.created_at)}</td>
                    <td className="td">{p.is_admitted ? <span className="text-xs font-medium text-error">● Inpatient</span> : <span className="text-xs text-outline">OPD</span>}</td>
                    <td className="td text-right"><Link href={`/patients/${p.id}`} className="btn-secondary btn-sm">View</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Guard>
  );
}
