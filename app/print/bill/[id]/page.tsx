"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, fmtDate, fmtDateTime, inr } from "@/lib/client";
import { ErrorBox, Icon, Loading } from "@/components/ui";

/** Printable invoice (Stitch screen 16). Outside the app shell so it prints cleanly. */
export default function BillPrint() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<any>(null);
  const [hospital, setHospital] = useState("Mercy Care Hospital");
  const [err, setErr] = useState("");
  useEffect(() => {
    api(`/api/bills/${id}?print=true`).then(setD).catch((e) => setErr(e.message));
    api("/api/settings").then((r) => r.settings.hospital_name && setHospital(r.settings.hospital_name)).catch(() => {});
  }, [id]);

  if (err) return <div className="p-8"><ErrorBox message={err} /></div>;
  if (!d) return <Loading />;
  const b = d.bill;
  const modes = Array.from(new Set(d.payments.map((p: any) => p.mode))).join(", ");
  return (
    <div className="min-h-screen p-4 sm:p-8 print:bg-white print:p-0">
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <div className="no-print flex items-center justify-between">
          <Link href={`/billing/${id}`} className="btn-secondary"><Icon name="arrow_back" size={18} />Back to bill</Link>
          <button onClick={() => window.print()} className="btn-primary !inline-flex"><Icon name="print" size={18} />Print</button>
        </div>
        <article className="flex flex-col gap-6 rounded-md border bg-surface-container-lowest p-8 print:border-0 print:p-0">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b pb-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded bg-primary text-on-primary"><Icon name="local_hospital" size={22} /></div>
              <div>
                <h1 className="font-headline text-headline-lg">{hospital}</h1>
                <p className="font-body text-body-sm text-on-surface-variant">Demo hospital • Fictional data • Not a tax invoice</p>
              </div>
            </div>
            <div className="text-right">
              <span className="block font-label text-label-md text-on-surface-variant">{b.admission_no ? "IPD INVOICE" : "OPD INVOICE"}</span>
              <span className="font-mono text-body-md font-medium tabular-nums">#{b.bill_no}</span>
              <span className="block font-body text-body-sm text-on-surface-variant">{fmtDate(b.created_at)}</span>
            </div>
          </header>

          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="block font-label text-label-md text-on-surface-variant">Patient</span>
              <span className="block font-title text-title-md">{b.patient_name}</span>
              <span className="font-mono text-body-sm text-on-surface-variant">UHID: {b.uhid}</span>
              {b.phone && <span className="block font-body text-body-sm text-on-surface-variant">{b.phone}</span>}
            </div>
            {b.admission_no && (
              <div>
                <span className="block font-label text-label-md text-on-surface-variant">Admission</span>
                <span className="block font-body text-body-md">{b.admission_no} • Bed {b.bed_number} ({b.ward_name})</span>
                <span className="font-body text-body-sm text-on-surface-variant">Admitted {fmtDateTime(b.admitted_at)}{b.discharged_at ? ` • Discharged ${fmtDateTime(b.discharged_at)}` : ""}</span>
              </div>
            )}
          </section>

          <table className="w-full border-collapse border-y text-left">
            <thead className="border-b bg-surface-container-low">
              <tr>
                <th className="px-3 py-2 font-label text-label-md">Category</th>
                <th className="px-3 py-2 font-label text-label-md">Description</th>
                <th className="px-3 py-2 text-right font-label text-label-md">Qty × Rate</th>
                <th className="px-3 py-2 text-right font-label text-label-md">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y font-body text-body-md">
              {d.items.length === 0 ? <tr><td colSpan={4} className="px-3 py-6 text-center text-on-surface-variant">No charges</td></tr> :
                d.items.map((it: any) => (
                  <tr key={it.id}>
                    <td className="px-3 py-2.5">{it.category}</td>
                    <td className="px-3 py-2.5">{it.description}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{Number(it.quantity)} × {inr(it.unit_price)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{inr(it.amount)}</td>
                  </tr>
                ))}
            </tbody>
          </table>

          <footer className="flex flex-col items-end justify-between gap-4 pt-2 sm:flex-row">
            <div className="font-body text-body-sm text-on-surface-variant">
              {d.payments.length > 0 && <p className="mb-6">Payments: {d.payments.map((p: any) => `${p.mode} ${inr(p.amount)}${p.reference ? ` (${p.reference})` : ""}`).join("; ")}</p>}
              <span className="block w-48 border-t pt-1">Authorised signatory • Billing desk</span>
            </div>
            <div className="flex w-full flex-col gap-1 font-mono text-body-md tabular-nums sm:w-72">
              <div className="flex justify-between"><span className="font-body text-on-surface-variant">Subtotal</span><span>{inr(b.subtotal)}</span></div>
              {Number(b.discount_amount) > 0 && <div className="flex justify-between"><span className="font-body text-on-surface-variant">Discount ({b.discount_percent}%)</span><span>− {inr(b.discount_amount)}</span></div>}
              <div className="flex justify-between"><span className="font-body text-on-surface-variant">Tax ({b.tax_percent}%)</span><span>{inr(b.tax_amount)}</span></div>
              <div className="flex justify-between border-t pt-1 font-medium"><span className="font-body">Grand total</span><span>{inr(b.total)}</span></div>
              <div className="flex justify-between"><span className="font-body text-on-surface-variant">Paid{modes ? ` (${modes})` : ""}</span><span>{inr(b.paid)}</span></div>
              <div className="flex justify-between border-t pt-2 font-title text-title-md"><span>Balance due</span><span>{inr(b.balance)}</span></div>
            </div>
          </footer>
        </article>
      </div>
    </div>
  );
}
