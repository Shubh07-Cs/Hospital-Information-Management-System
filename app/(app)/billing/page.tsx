"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, fmtDate, inr } from "@/lib/client";
import { Badge, Empty, ErrorBox, Loading, PageHeader, SearchBox, useDebounced } from "@/components/ui";
import { Guard, useCan } from "@/components/shell";

function Inner() {
  const can = useCan();
  const hasAmounts = can("billing.amounts");
  const sp = useSearchParams();
  const [status, setStatus] = useState(sp.get("status") === "pending" ? "pending" : "");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  const load = () => {
    setErr(""); setRows(null);
    api(`/api/bills?status=${hasAmounts ? (status === "pending" ? "" : status) : ""}&q=${encodeURIComponent(dq)}`)
      .then((r) => setRows(hasAmounts && status === "pending" ? r.bills.filter((b: any) => b.balance > 0) : r.bills)).catch((e) => setErr(e.message));
  };
  useEffect(load, [status, dq]);
  const totalDue = rows?.reduce((s, b) => s + Number(b.balance), 0) || 0;
  return (
    <Guard perm="billing.view">
      <PageHeader title="Billing" subtitle={hasAmounts ? "Itemised OPD and IPD bills, payments and dues" : "Laboratory charge entry"} />
      <div className="card">
        <div className="flex flex-col gap-2 border-b p-4 sm:flex-row sm:items-center">
          <SearchBox value={q} onChange={setQ} placeholder="Bill no, patient, UHID…" />
          {hasAmounts && <select className="input sm:w-48" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Payment status">
            <option value="">All bills</option><option value="pending">With pending dues</option><option>Unpaid</option><option>Partially Paid</option><option>Paid</option>
          </select>}
          {rows && <span className="text-sm text-on-surface-variant sm:ml-auto">{rows.length} bill(s){hasAmounts && <> · Outstanding <b className="text-error">{inr(totalDue)}</b></>}</span>}
        </div>
        {err ? <div className="p-4"><ErrorBox message={err} onRetry={load} /></div> : !rows ? <Loading /> : rows.length === 0 ? <Empty title="No bills found" /> : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y">
              <thead className="bg-surface-container-low"><tr><th className="th">Bill</th><th className="th">Patient</th><th className="th">Type</th><th className="th">Date</th>{hasAmounts && <><th className="th text-right">Total</th><th className="th text-right">Paid</th><th className="th text-right">Balance</th><th className="th">Status</th></>}<th className="th" /></tr></thead>
              <tbody className="divide-y">
                {rows.map((b) => (
                  <tr key={b.id} className="hover:bg-surface-container-low">
                    <td className="td font-mono text-xs">{b.bill_no}</td>
                    <td className="td"><span className="font-medium">{b.patient_name}</span><div className="text-xs text-on-surface-variant">{b.uhid}</div></td>
                    <td className="td">{b.admission_no ? <span>IPD <span className="text-xs text-on-surface-variant">{b.admission_no}</span></span> : "OPD"}</td>
                    <td className="td">{fmtDate(b.created_at)}</td>
                    {hasAmounts && <><td className="td text-right">{inr(b.total)}</td>
                    <td className="td text-right">{inr(b.paid)}</td>
                    <td className={`td text-right font-semibold ${b.balance > 0 ? "text-error" : "text-success"}`}>{inr(b.balance)}</td>
                    <td className="td"><Badge value={b.payment_status} /></td></>}
                    <td className="td text-right"><Link href={`/billing/${b.id}`} className="btn-secondary btn-sm">Open</Link></td>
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
export default function Page() { return <Suspense><Inner /></Suspense>; }
